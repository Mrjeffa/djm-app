#!/usr/bin/env python3
"""
Inkoop-radar — haalt dagelijks nieuw geplaatste (particuliere) motoradvertenties
op van 2dehands.be / 2ememain.be, ontdubbelt ze en schrijft ze als inkoop-leads
in Supabase. Bij nieuwe particuliere leads gaat er een digest-mail via Resend.

De API (https://www.2dehands.be/lrp/api/search) is de interne Adevinta zoek-API
die 2dehands én 2ememain bedienen. Ze is ongedocumenteerd; de parameters,
headers en veld-mapping hieronder zijn overgenomen uit de MIT-referentie
PonClick/marktplaats-mcp (identieke backend als Marktplaats). Alles is defensief
geschreven: verandert het schema, dan zetten we een waarschuwing in Supabase die
de app bovenaan de inkoop-pagina toont.

Env (GitHub Actions repo-secrets / vars):
  SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   (verplicht — schrijven omzeilt RLS)
  RESEND_API_KEY, DIGEST_FROM, DIGEST_TO    (verplicht voor de mail)
  RADAR_KEYWORD      (default "")           — extra zoekterm binnen categorie Motoren
  RADAR_PRICE_MIN    (default "0")
  RADAR_PRICE_MAX    (default "8000")
  RADAR_MAX_ITEMS    (default "150")
  RADAR_SEARCH_URL   (default 2dehands.be)
  RADAR_L1_CATEGORY  (default "678" = Motoren)
  RADAR_BRON         (default "2dehands")
  RADAR_BEWAAR_DAGEN (default "5")            — fallback; de admin stelt dit in
                                               via instellingen.inkoop_bewaar_dagen
"""
import json
import os
import re
import sys
import time
from datetime import datetime, timedelta, timezone

import requests

import motoroccasion as mo
from prijzen import bepaal_lokprijs, bepaal_verkoopdoel

# ── Config ───────────────────────────────────────────────────────────────────
SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")
DIGEST_FROM = os.environ.get("DIGEST_FROM", "")
DIGEST_TO = [a.strip() for a in os.environ.get("DIGEST_TO", "").split(",") if a.strip()]

KEYWORD = os.environ.get("RADAR_KEYWORD", "").strip()
PRICE_MIN = int(os.environ.get("RADAR_PRICE_MIN", "0"))
PRICE_MAX = int(os.environ.get("RADAR_PRICE_MAX", "8000"))
MAX_ITEMS = int(os.environ.get("RADAR_MAX_ITEMS", "150"))
SEARCH_URL = os.environ.get("RADAR_SEARCH_URL", "https://www.2dehands.be/lrp/api/search")
L1_CATEGORY = os.environ.get("RADAR_L1_CATEGORY", "678")  # 678 = Motoren
BRON = os.environ.get("RADAR_BRON", "2dehands")
BEWAAR_DAGEN = int(os.environ.get("RADAR_BEWAAR_DAGEN", "5"))
MO_MAX_VERZOEKEN = int(os.environ.get("RADAR_MO_MAX", "40"))   # zoekverzoeken per run
MO_VERVERS_DAGEN = 3   # verkoopdoel daarna opnieuw bepalen (markt verschuift)
SITE_BASE = "https://www.2dehands.be"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                  "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "application/json",
}

# Traits die op een zakelijke verkoper wijzen (uit de referentie-repo).
BUSINESS_TRAITS = {
    "ADMARKT_CONSOLE", "CUSTOMER_SUPPORT_BUSINESS_LINE", "SELLER_PROFILE_URL",
    "VERIFIED_SELLER", "UNIQUE_SELLING_POINTS", "SHOPPING_CART",
}
# Naam-patronen die op een handelaar wijzen.
BUSINESS_NAME_PATTERNS = [
    r"\.nl$", r"\.be$", r"\.com$", r"b\.?v\.?$", r"bvba", r"webshop", r"shop\b",
    r"store\b", r"handel", r"garage", r"motors?\b", r"bikes?\b", r"moto\b", r"outlet",
]
# Extra vangnet: deze woorden in de beschrijving markeren als dealer (aanpasbaar).
DEALER_SIGNALS = [
    "garantie", "btw", "financiering", "keuring inbegrepen", "professionele verkoper",
    "showroom", "bedrijfsgarantie", "12 maanden garantie", "leasing", "gekeurd voor verkoop",
]
# Titels met deze woorden zijn onderdelen/accessoires, geen voertuig → overslaan.
PART_SIGNALS = [
    "onderdeel", "onderdelen", "uitlaat", "demper", "spatbord", "kuip", "koplamp",
    "spiegel", "spiegels", "stuur", "tankdop", "zadel", "remklauw", "remschijf",
    "ketting", "tandwiel", "kettingkast", "velg", "velgen", "band", "banden",
    "accu", "batterij", "windscherm", "koffer", "kofferset", "helm", "jas", "pak",
    "handschoen", "handschoenen", "kleding", "laars", "laarzen", "sticker", "stickers",
    "pack", "onderdelenpakket", "krukas", "cilinder", "carburateur", "bougie",
    "startmotor", "dynamo", "kabelboom", "brommer onderdelen",
]


def log(msg):
    print(f"[inkoop-radar] {msg}", flush=True)


def fail(msg, code=1):
    log(f"FOUT: {msg}")
    sys.exit(code)


# ── Advertentievelden ────────────────────────────────────────────────────────
def attr_waarde(item, sleutel):
    """Waarde van een 2dehands-attribuut (bv. constructionYear, mileage,
    advertiser) uit attributes of extendedAttributes, of None."""
    for lijst in (item.get("attributes") or [], item.get("extendedAttributes") or []):
        for a in lijst:
            if a.get("key") == sleutel:
                return a.get("value")
    return None


def naar_int(s):
    cijfers = re.sub(r"[^\d]", "", str(s or ""))
    return int(cijfers) if cijfers else None


KM_PATROON = re.compile(
    r"(?:kilometerstand|km-stand|kmstand)\s*:?\s*(\d{1,3}(?:[.\s]\d{3})+|\d{1,6})"
    r"|(\d{1,3}(?:[.\s]\d{3})+|\d{1,6})\s?(?:km|kilometer)\b(?!\s*/)",
    re.I,
)


BOUWJAAR_PATROON = re.compile(
    r"\b(?:bouwjaar|bj|van|uit|de|année|annee|year|modèle|modele)\s*[:.]?\s*((?:19|20)\d\d)\b", re.I)


def bouwjaar_en_km(item, titel, beschrijving):
    """Bouwjaar en km-stand. Eerst de gestructureerde 2dehands-velden; anders een
    voorzichtige fallback uit de tekst (alleen als er precies één kandidaat is,
    zodat bv. 'onderhoud bij 30.000 km' naast '42.000 km' niets oplevert)."""
    nu = datetime.now(timezone.utc).year
    jaar = naar_int(attr_waarde(item, "constructionYear")) if item else None
    km = naar_int(attr_waarde(item, "mileage")) if item else None
    if jaar is not None and not (1950 <= jaar <= nu + 1):
        jaar = None
    if jaar is None:  # jaartal uit de titel
        jaren = {int(j) for j in re.findall(r"\b(19[5-9]\d|20\d\d)\b", titel or "")}
        jaren = {j for j in jaren if j <= nu + 1}
        if len(jaren) == 1:
            jaar = jaren.pop()
    if jaar is None:  # omschrijving: alleen met een signaalwoord ervoor ('nieuwe banden 2023' telt niet)
        jaren = {int(j) for j in BOUWJAAR_PATROON.findall(beschrijving or "")}
        jaren = {j for j in jaren if 1950 <= j <= nu + 1}
        if len(jaren) == 1:
            jaar = jaren.pop()
    if km is None:
        kandidaten = set()
        for m in KM_PATROON.finditer(f"{titel or ''} {beschrijving or ''}"):
            waarde = naar_int(m.group(1) or m.group(2))
            if waarde is not None and waarde < 400000:
                kandidaten.add(waarde)
        if len(kandidaten) == 1:
            km = kandidaten.pop()
    return jaar, km


# ── Verkopertype ─────────────────────────────────────────────────────────────
def is_particulier(traits, seller_name, description, advertiser=None):
    # 2dehands geeft zelf aan of de adverteerder een bedrijf is.
    if (advertiser or "").strip().lower() == "bedrijf":
        return False
    if set(traits or []) & BUSINESS_TRAITS:
        return False
    naam = (seller_name or "").lower()
    for p in BUSINESS_NAME_PATTERNS:
        if re.search(p, naam):
            return False
    oms = (description or "").lower()
    if any(sig in oms for sig in DEALER_SIGNALS):
        return False
    return True


def is_voertuig(titel, url):
    """Echte motoren staan op 2dehands onder de subcategorie 'motoren-<merk>'
    (bv. /motoren/motoren-suzuki/). Onderdelen/accessoires/kleding/tuning/
    handleidingen hebben een andere slug en vallen zo weg. Zonder categorie-slug
    (fallback-link) vallen we terug op het trefwoordfilter."""
    m = re.search(r"/motoren/([a-z0-9-]+)/", (url or "").lower())
    if m:
        return m.group(1).startswith("motoren-")
    t = (titel or "").lower()
    return not any(sig in t for sig in PART_SIGNALS)


# ── Mapping ──────────────────────────────────────────────────────────────────
def map_listing(item):
    """Zet één API-listing om naar een lead-rij. Geeft None bij te weinig velden."""
    ad_id = item.get("itemId") or item.get("id")
    titel = (item.get("title") or "").strip()
    if not ad_id or not titel:
        return None  # zonder id/titel is de mapping mislukt

    # Elk bedrag dat 2dehands meegeeft is de prijs van de verkoper: vaste prijs
    # (FIXED/RESERVED) én "bieden vanaf" (MIN_BID, ~40% van de advertenties).
    # Alleen "bieden" zonder bedrag (FAST_BID, 0 cent) blijft n.o.t.k.
    price_info = item.get("priceInfo", {}) or {}
    cents = price_info.get("priceCents", 0) or 0
    prijs = cents // 100 if cents > 0 else None

    loc = item.get("location", {}) or {}
    seller = item.get("sellerInformation", {}) or {}
    beschrijving = item.get("description", "") or ""
    traits = item.get("traits", []) or []

    pics = item.get("pictures", []) or []
    foto = ""
    if pics:
        foto = pics[0].get("largeUrl") or pics[0].get("mediumUrl") or pics[0].get("extraSmallUrl") or ""
        if foto and foto.startswith("//"):
            foto = "https:" + foto

    vip = item.get("vipUrl") or ""
    url = (SITE_BASE + vip) if vip.startswith("/") else (vip or f"https://link.2dehands.be/{ad_id}")
    bouwjaar, km = bouwjaar_en_km(item, titel, beschrijving)

    return {
        "ad_id": str(ad_id),
        "titel": titel,
        "beschrijving": beschrijving[:2000],
        "prijs": prijs,
        "plaats": loc.get("cityName"),
        "land": loc.get("countryName") or loc.get("countryAbbreviation"),
        "verkoper_id": str(seller.get("sellerId")) if seller.get("sellerId") is not None else None,
        "verkoper_naam": seller.get("sellerName"),
        "is_particulier": is_particulier(traits, seller.get("sellerName"), beschrijving,
                                         attr_waarde(item, "advertiser")),
        "bouwjaar": bouwjaar,
        "km": km,
        "url": url,
        "foto_url": foto or None,
        "bron": BRON,
        "advertentie_datum": parse_datum(item.get("date")),
        "status": "nieuw",
        "velden_ververst": datetime.now(timezone.utc).isoformat(),
    }


def parse_datum(val):
    """Alleen een echte ISO-datum bewaren; relatieve teksten ('Vandaag') negeren."""
    if not val or not isinstance(val, str):
        return None
    try:
        return datetime.fromisoformat(val.replace("Z", "+00:00")).astimezone(timezone.utc).isoformat()
    except ValueError:
        return None


# ── API ophalen ──────────────────────────────────────────────────────────────
def haal_listings():
    limit = min(100, MAX_ITEMS)
    verzameld = []
    offset = 0
    facets_gelogd = False
    while len(verzameld) < MAX_ITEMS:
        params = {
            "l1CategoryId": L1_CATEGORY,
            "limit": str(limit),
            "offset": str(offset),
            "searchInTitleAndDescription": "true",
            "viewOptions": "list-view",
            "sortBy": "SORT_INDEX",       # op datum
            "sortOrder": "DECREASING",    # nieuwste eerst
            "attributeRanges[]": [f"PriceCents:{PRICE_MIN * 100}:{PRICE_MAX * 100}"],
        }
        if KEYWORD:
            params["query"] = KEYWORD
        log(f"GET offset={offset} limit={limit} …")
        resp = requests.get(SEARCH_URL, params=params, headers=HEADERS, timeout=30)
        resp.raise_for_status()
        data = resp.json()
        listings = data.get("listings")
        if listings is None:
            log("WAARSCHUWING: geen 'listings'-veld in respons — schema mogelijk gewijzigd.")
            return verzameld, False
        if not facets_gelogd:
            # Subcategorie-refinements loggen zodat we onderdelen later gericht kunnen uitsluiten.
            for key in ("facets", "refinements", "categoriesById", "searchCategoryOptions"):
                if key in data:
                    log(f"refinement '{key}': {json.dumps(data[key])[:1500]}")
            facets_gelogd = True
        if not listings:
            break
        verzameld.extend(listings)
        if len(listings) < limit:
            break
        offset += limit
        time.sleep(1.0)  # niet hameren
    return verzameld[:MAX_ITEMS], True


# ── Supabase REST ────────────────────────────────────────────────────────────
def sb_headers(extra=None):
    h = {
        "apikey": SERVICE_KEY,
        "Authorization": f"Bearer {SERVICE_KEY}",
        "Content-Type": "application/json",
    }
    if extra:
        h.update(extra)
    return h


def bestaande_ad_ids(ad_ids):
    """Welke van deze ad_ids staan al in de tabel? (voor dedup + nieuw-detectie)"""
    bestaand = set()
    for i in range(0, len(ad_ids), 100):
        brok = ad_ids[i:i + 100]
        lijst = ",".join(f'"{a}"' for a in brok)
        r = requests.get(
            f"{SUPABASE_URL}/rest/v1/inkoop_leads",
            params={"select": "ad_id", "ad_id": f"in.({lijst})"},
            headers=sb_headers(), timeout=30,
        )
        r.raise_for_status()
        bestaand.update(row["ad_id"] for row in r.json())
    return bestaand


def insert_leads(leads):
    if not leads:
        return
    # ignore-duplicates maakt het idempotent bij gelijktijdige/herhaalde runs.
    r = requests.post(
        f"{SUPABASE_URL}/rest/v1/inkoop_leads?on_conflict=ad_id",
        headers=sb_headers({"Prefer": "resolution=ignore-duplicates,return=minimal"}),
        data=json.dumps(leads), timeout=60,
    )
    if r.status_code >= 300:
        fail(f"Insert mislukt ({r.status_code}): {r.text[:500]}")


def haal_bewaar_dagen():
    """Leest het aantal bewaar-dagen uit de instellingen-tabel (door de admin
    in te stellen: 's winters minder kijken dan in het voorjaar). Valt terug op
    de env-default RADAR_BEWAAR_DAGEN als de kolom/rij ontbreekt."""
    try:
        r = requests.get(
            f"{SUPABASE_URL}/rest/v1/instellingen",
            params={"select": "inkoop_bewaar_dagen", "id": "eq.1"},
            headers=sb_headers(), timeout=30,
        )
        if r.status_code < 300:
            rijen = r.json()
            if rijen and rijen[0].get("inkoop_bewaar_dagen") is not None:
                return int(rijen[0]["inkoop_bewaar_dagen"])
    except (requests.RequestException, ValueError, KeyError) as e:
        log(f"WAARSCHUWING: bewaar-dagen lezen mislukt, val terug op default: {e}")
    return BEWAAR_DAGEN


def ruim_oude_leads_op():
    """Verwijdert leads die langer dan de ingestelde bewaar-dagen geleden zijn
    gevonden, zodat de inkoop-tab alleen verse advertenties toont en niet de
    hele maand volloopt. Leads die de gebruiker naar de inkoop heeft gezet
    ('naar_inkoop') blijven altijd bewaard. Geeft het aantal verwijderde rijen terug."""
    dagen = haal_bewaar_dagen()
    if dagen <= 0:
        return 0
    grens = (datetime.now(timezone.utc) - timedelta(days=dagen)).isoformat()
    try:
        r = requests.delete(
            f"{SUPABASE_URL}/rest/v1/inkoop_leads",
            params={"gevonden_op": f"lt.{grens}", "status": "neq.naar_inkoop"},
            headers=sb_headers({"Prefer": "return=representation"}),
            timeout=60,
        )
        if r.status_code >= 300:
            log(f"WAARSCHUWING: opruimen mislukt ({r.status_code}): {r.text[:300]}")
            return 0
        aantal = len(r.json()) if r.text.strip().startswith("[") else 0
        log(f"{aantal} lead(s) ouder dan {dagen} dagen opgeruimd.")
        return aantal
    except requests.RequestException as e:
        log(f"WAARSCHUWING: opruimen mislukt: {e}")
        return 0


# ── Bestaande leads verversen (eenmalig) ─────────────────────────────────────
VERVERS_MAX = int(os.environ.get("RADAR_VERVERS_MAX", "100"))  # opzoekingen per run


def venster_filter():
    """PostgREST-filter: binnen de bewaartermijn, of naar de inkoop gezet (= wat de app toont)."""
    grens = (datetime.now(timezone.utc) - timedelta(days=max(1, haal_bewaar_dagen()))).strftime("%Y-%m-%dT%H:%M:%SZ")
    return f'(gevonden_op.gte."{grens}",status.eq.naar_inkoop)'


def zoek_advertentie(lead):
    """Zoekt één bestaande advertentie terug via de zoek-API (op titel)."""
    r = requests.get(SEARCH_URL, headers=HEADERS, timeout=30, params={
        "l1CategoryId": L1_CATEGORY, "query": lead["titel"], "limit": "100", "offset": "0",
        "searchInTitleAndDescription": "true", "viewOptions": "list-view",
        "sortBy": "SORT_INDEX", "sortOrder": "DECREASING"})
    r.raise_for_status()
    return next((x for x in r.json().get("listings") or [] if str(x.get("itemId")) == lead["ad_id"]), None)


def ververs_oude_leads(schrijf=True, uitvoer=log):
    """Leads die zijn opgeslagen vóór de prijs-fix missen vaak de prijs ("bieden
    vanaf") en bouwjaar/km. Die zoeken we één keer opnieuw op — populaire leads
    eerst. Geeft {ad_id: bijgewerkte velden} terug (handig voor een droogtest)."""
    r = requests.get(f"{SUPABASE_URL}/rest/v1/inkoop_leads", headers=sb_headers(), timeout=30, params={
        "select": "ad_id,titel,beschrijving,prijs,bouwjaar,km",
        "velden_ververst": "is.null", "status": "neq.genegeerd", "or": venster_filter(),
        "order": "gevonden_op.desc", "limit": "1000"})
    r.raise_for_status()
    populair = haal_populair()

    def is_pop(lead):
        return populaire_term(lead, populair) is not None

    nodig = [l for l in r.json()
             if l.get("prijs") is None or (is_pop(l) and (l.get("bouwjaar") is None or l.get("km") is None))]
    nodig.sort(key=lambda l: not is_pop(l))  # populair eerst

    updates = {}
    for i, lead in enumerate(nodig[:VERVERS_MAX]):
        if i:
            time.sleep(1.0)  # niet hameren
        try:
            hit = zoek_advertentie(lead)
        except (requests.RequestException, ValueError) as e:
            uitvoer(f"  {lead['titel'][:50]!r}: opzoeken mislukt ({e}) — volgende run opnieuw")
            continue
        velden = {"velden_ververst": datetime.now(timezone.utc).isoformat()}
        m = map_listing(hit) if hit else None
        if m:
            for k in ("prijs", "bouwjaar", "km"):
                if m[k] is not None:
                    velden[k] = m[k]
            velden["is_particulier"] = m["is_particulier"]
            if is_pop(lead):
                velden["mo_bijgewerkt"] = None  # opnieuw prijzen met de aangevulde gegevens
        uitvoer(f"  {lead['titel'][:50]!r}: " + (
            f"prijs={velden.get('prijs')} bouwjaar={velden.get('bouwjaar')} km={velden.get('km')}"
            if m else "niet meer gevonden (verkocht/verwijderd?)"))
        if schrijf:
            p = requests.patch(f"{SUPABASE_URL}/rest/v1/inkoop_leads", params={"ad_id": f"eq.{lead['ad_id']}"},
                               headers=sb_headers({"Prefer": "return=minimal"}), data=json.dumps(velden), timeout=30)
            if p.status_code >= 300:
                uitvoer(f"WAARSCHUWING: verversen opslaan mislukt ({p.status_code}): {p.text[:200]}")
                continue
        updates[lead["ad_id"]] = velden
    if nodig:
        uitvoer(f"Verversen: {len(updates)} van {len(nodig)} oude lead(s) bijgewerkt"
                f"{' (rest volgende run)' if len(nodig) > VERVERS_MAX else ''}.")
    return updates


# ── Inkoopprijzen (Motoroccasion) ────────────────────────────────────────────
def haal_populair():
    r = requests.get(f"{SUPABASE_URL}/rest/v1/inkoop_populair",
                     params={"select": "term,rang", "order": "rang.asc"}, headers=sb_headers(), timeout=30)
    r.raise_for_status()
    return [p for p in r.json() if (p.get("term") or "").strip()]


def populaire_term(lead, populair):
    """Zelfde match als de app (term in titel/omschrijving); bij meerdere de
    meest specifieke (langste) term, zodat 'Z900 RS' wint van 'Z900'."""
    hooi = f"{lead.get('titel') or ''} {lead.get('beschrijving') or ''}".lower()
    hits = [p for p in populair if p["term"].strip().lower() in hooi]
    if not hits:
        return None
    return max(hits, key=lambda p: (len(p["term"].strip()), -p["rang"]))["term"].strip()


def moet_prijzen(lead):
    if not lead.get("mo_bijgewerkt") or lead.get("mo_status") == "fout":
        return True
    if lead.get("mo_status") == "ok" and lead.get("mo_lok_aantal") is None:
        return True  # geprijsd vóór de lokprijs bestond
    try:
        gedaan = datetime.fromisoformat(lead["mo_bijgewerkt"].replace("Z", "+00:00"))
    except ValueError:
        return True
    return datetime.now(timezone.utc) - gedaan > timedelta(days=MO_VERVERS_DAGEN)


def merk_label(term, merk):
    eerste = (term.split() or [""])[0]
    return eerste if mo.norm(eerste) == mo.norm(merk) else merk.replace("-", " ").title()


def prijs_lead(lead, term, cache):
    """Bepaalt de mo_*-velden voor één lead. cache deelt zoekresultaten tussen
    leads van hetzelfde model + bouwjaar (één verzoek per combinatie)."""
    nu = datetime.now(timezone.utc).isoformat()
    velden = {"mo_bijgewerkt": nu, "mo_model": term, "mo_verkoopdoel": None, "mo_aantal": 0,
              "mo_lokprijs": None, "mo_lok_aantal": 0,
              "mo_vergelijkers": None, "mo_url": None, "mo_toelichting": None}

    # Oudere leads (van vóór de bouwjaar/km-velden): proberen uit de tekst.
    jaar, km = lead.get("bouwjaar"), lead.get("km")
    if jaar is None or km is None:
        j2, k2 = bouwjaar_en_km({}, lead.get("titel"), lead.get("beschrijving"))
        if jaar is None and j2:
            jaar = velden["bouwjaar"] = j2
        if km is None and k2 is not None:
            km = velden["km"] = k2

    merk = mo.merk_uit_lead(lead.get("url"), term)
    model = mo.model_uit_term(term, merk) if merk else ""
    if not merk or not model:
        return {**velden, "mo_status": "fout", "mo_toelichting": "merk/model niet te bepalen uit de zoekterm"}
    if not jaar or km is None:
        return {**velden, "mo_status": "te_weinig_data",
                "mo_toelichting": "bouwjaar of km-stand onbekend in de advertentie"}

    # Meest specifieke Motoroccasion-type uit de titel (Z900RS ≠ Z900).
    types = mo.types_voor_merk(merk)
    gekozen = mo.kies_type(lead.get("titel"), model, types)
    if not gekozen and types:
        # Typelijst bekend maar niets passends (bv. "V-Strom" zonder cc): niet gokken
        # en geen overbodig zoekverzoek doen.
        return {**velden, "mo_status": "te_weinig_data",
                "mo_toelichting": "model niet eenduidig uit de titel te halen (bv. cilinderinhoud ontbreekt)"}
    type_key, type_naam = gekozen if gekozen else (mo.slug(model), model)
    if mo.norm(type_naam) != mo.norm(model):
        velden["mo_model"] = f"{merk_label(term, merk)} {mo.mooi(type_naam)}"

    sleutel = (merk, type_key, jaar)
    if sleutel not in cache:
        if cache.get("_verzoeken", 0) >= MO_MAX_VERZOEKEN:
            return None  # limiet bereikt: volgende run verder
        cache["_verzoeken"] = cache.get("_verzoeken", 0) + 1
        try:
            aanbod, url = mo.zoek_aanbod(merk, type_key, jaar)
            cache[sleutel] = {"aanbod": aanbod, "url": url}
        except mo.MoFout as e:
            cache[sleutel] = {"fout": str(e), "systemisch": e.systemisch}
        except requests.RequestException as e:
            cache[sleutel] = {"fout": f"Motoroccasion niet bereikbaar: {e}", "systemisch": True}
    res = cache[sleutel]
    if "fout" in res:
        return {**velden, "mo_status": "fout", "mo_toelichting": res["fout"][:300]}

    # Marktprijs (hoge kant) en lokprijs (lage kant, waar we op inzetten).
    doel, vgl, toelichting = bepaal_verkoopdoel(res["aanbod"], jaar, km)
    lok, lokgroep, band = bepaal_lokprijs(res["aanbod"], jaar, km, marktprijs=doel)
    if lok is None and doel:
        toelichting = "geen motoren met 15–40.000 km meer gevonden — verkoopdoel is de marktprijs"
    elif band and band != (20_000, 30_000):
        toelichting = "lokprijs op basis van 15–40.000 km meer (20–30.000 niet gevonden)"
    veld = ("prijs", "bouwjaar", "km", "url", "titel", "dealer")
    vergelijkers = ([{**{k: a.get(k) for k in veld}, "groep": "markt"} for a in vgl]
                    + [{**{k: a.get(k) for k in veld}, "groep": "lok"} for a in lokgroep[:6]])
    return {**velden,
            "mo_status": "ok" if (doel or lok) else "te_weinig_data",
            "mo_verkoopdoel": doel,
            "mo_aantal": len(vgl),
            "mo_lokprijs": lok,
            "mo_lok_aantal": len(lokgroep),
            "mo_vergelijkers": vergelijkers or None,
            "mo_url": res["url"],
            "mo_toelichting": toelichting}


def bereken_inkoopprijzen(schrijf=True, uitvoer=log, overrides=None):
    """Verkoopdoel voor particuliere leads van een populair model. Geeft een
    waarschuwing (str) terug als Motoroccasion structureel niet werkt.
    overrides: {ad_id: velden} die (nog) niet in de database staan (droogtest)."""
    populair = haal_populair()
    if not populair:
        uitvoer("Geen populaire modellen ingesteld — prijsvergelijking overgeslagen.")
        return None
    # Alleen wat de app toont: binnen de bewaartermijn, of naar de inkoop gezet.
    r = requests.get(f"{SUPABASE_URL}/rest/v1/inkoop_leads", headers=sb_headers(), timeout=30, params={
        "select": "ad_id,titel,beschrijving,url,prijs,bouwjaar,km,status,mo_status,mo_bijgewerkt,mo_lok_aantal",
        "is_particulier": "eq.true", "status": "neq.genegeerd", "or": venster_filter(),
        "order": "gevonden_op.desc", "limit": "500"})
    r.raise_for_status()

    cache, bijgewerkt, systeemfouten = {}, 0, set()
    for lead in r.json():
        lead.update((overrides or {}).get(lead["ad_id"], {}))
        if lead.get("is_particulier") is False:
            continue
        term = populaire_term(lead, populair)
        if not term or not moet_prijzen(lead):
            continue
        velden = prijs_lead(lead, term, cache)
        if velden is None:
            uitvoer(f"Limiet van {MO_MAX_VERZOEKEN} Motoroccasion-verzoeken bereikt; rest volgt bij de volgende run.")
            break
        if velden["mo_status"] == "ok":
            lok, markt = velden["mo_lokprijs"], velden["mo_verkoopdoel"]
            doel = " – ".join(f"{naam} € {w}" for naam, w in (("lok", lok), ("markt", markt)) if w is not None)
        else:
            doel = velden["mo_status"]
        uitvoer(f"  {lead['titel'][:50]!r} → {velden['mo_model']} {lead.get('bouwjaar') or velden.get('bouwjaar')}"
                f"/{lead.get('km') if lead.get('km') is not None else velden.get('km')} km: {doel}"
                f" ({velden['mo_aantal']} vgl){' — ' + velden['mo_toelichting'] if velden['mo_toelichting'] else ''}")
        if schrijf:
            p = requests.patch(f"{SUPABASE_URL}/rest/v1/inkoop_leads", params={"ad_id": f"eq.{lead['ad_id']}"},
                               headers=sb_headers({"Prefer": "return=minimal"}), data=json.dumps(velden), timeout=30)
            if p.status_code >= 300:
                uitvoer(f"WAARSCHUWING: prijs opslaan mislukt ({p.status_code}): {p.text[:200]}")
                continue
        bijgewerkt += 1

    for res in cache.values():
        if isinstance(res, dict) and res.get("systemisch"):
            systeemfouten.add(res["fout"])
    uitvoer(f"Prijsvergelijking: {bijgewerkt} lead(s) bijgewerkt, "
            f"{cache.get('_verzoeken', 0)} Motoroccasion-zoekverzoek(en).")
    if systeemfouten:
        return "Motoroccasion-prijsvergelijking: " + "; ".join(sorted(systeemfouten))[:400]
    return None


def update_status(http_ok, gevonden, gemapt, nieuw, waarschuwing):
    body = {
        "id": 1,
        "laatste_run": datetime.now(timezone.utc).isoformat(),
        "http_ok": http_ok,
        "gevonden": gevonden,
        "gemapt": gemapt,
        "nieuw": nieuw,
        "waarschuwing": waarschuwing,
    }
    r = requests.post(
        f"{SUPABASE_URL}/rest/v1/inkoop_radar_status?on_conflict=id",
        headers=sb_headers({"Prefer": "resolution=merge-duplicates,return=minimal"}),
        data=json.dumps(body), timeout=30,
    )
    if r.status_code >= 300:
        log(f"WAARSCHUWING: status bijwerken mislukt ({r.status_code}): {r.text[:300]}")


# ── Digest-mail ──────────────────────────────────────────────────────────────
def stuur_digest(nieuwe_particulier):
    if not nieuwe_particulier:
        log("Geen nieuwe particuliere leads — geen mail.")
        return
    if not (RESEND_API_KEY and DIGEST_FROM and DIGEST_TO):
        log("WAARSCHUWING: Resend-config ontbreekt — mail overgeslagen.")
        return

    leads = sorted(nieuwe_particulier, key=lambda x: (x["prijs"] is None, x["prijs"] or 0))
    rijen = ""
    for l in leads:
        prijs = f"€ {l['prijs']:,}".replace(",", ".") if l["prijs"] is not None else "n.o.t.k."
        foto = (f'<img src="{l["foto_url"]}" width="90" height="68" '
                f'style="object-fit:cover;border-radius:4px;display:block">') if l.get("foto_url") else ""
        plaats = l.get("plaats") or ""
        rijen += f"""
        <tr style="border-bottom:1px solid #eee">
          <td style="padding:8px">{foto}</td>
          <td style="padding:8px;font-size:14px">
            <a href="{l['url']}" style="color:#111;text-decoration:none;font-weight:600">{escape(l['titel'])}</a>
            <div style="color:#777;font-size:12px;margin-top:2px">{escape(plaats)} · {BRON}</div>
          </td>
          <td style="padding:8px;text-align:right;font-weight:700;white-space:nowrap;color:#111">{prijs}</td>
        </tr>"""

    html = f"""
    <div style="font-family:system-ui,Arial,sans-serif;max-width:640px;margin:0 auto">
      <div style="border-top:4px solid #E31E24;padding:16px 0 8px">
        <h2 style="margin:0;font-size:18px;color:#111">Inkoop-radar — {len(leads)} nieuwe particuliere lead(s)</h2>
        <p style="color:#777;font-size:13px;margin:4px 0 12px">Gesorteerd op prijs (laag → hoog). Bron: {BRON}.</p>
      </div>
      <table style="width:100%;border-collapse:collapse;border-top:1px solid #eee">{rijen}</table>
      <p style="color:#999;font-size:11px;margin-top:16px">Automatisch gegenereerd door de inkoop-radar van GarageCockpit.</p>
    </div>"""

    r = requests.post(
        "https://api.resend.com/emails",
        headers={"Authorization": f"Bearer {RESEND_API_KEY}", "Content-Type": "application/json"},
        data=json.dumps({
            "from": DIGEST_FROM, "to": DIGEST_TO,
            "subject": f"Inkoop-radar: {len(leads)} nieuwe lead(s)", "html": html,
        }), timeout=30,
    )
    if r.status_code >= 300:
        log(f"WAARSCHUWING: mail versturen mislukt ({r.status_code}): {r.text[:300]}")
    else:
        log(f"Digest-mail verstuurd naar {', '.join(DIGEST_TO)}.")


def escape(s):
    return (s or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


# ── Main ─────────────────────────────────────────────────────────────────────
def main():
    if not (SUPABASE_URL and SERVICE_KEY):
        fail("SUPABASE_URL en SUPABASE_SERVICE_ROLE_KEY zijn verplicht.")

    http_ok, waarschuwing = True, None
    listings, ok = [], True
    try:
        listings, ok = haal_listings()
    except requests.RequestException as e:
        http_ok = False
        waarschuwing = f"API-aanroep mislukt: {e}"
        log(waarschuwing)

    log(f"{len(listings)} listings opgehaald.")

    gemapt_raw = [m for m in (map_listing(x) for x in listings) if m]  # succesvol gemapt
    voertuigen = [m for m in gemapt_raw if is_voertuig(m["titel"], m["url"])]  # alleen echte motoren
    gemapt = len(voertuigen)
    log(f"{len(gemapt_raw)} gemapt, {gemapt} echte motoren na subcategorie-filter.")

    # Defensieve schema-check: wel 200 + listings, maar niets gemapt → alarm.
    # (Bewust op de mapping vóór het voertuigfilter — een parts-heavy run is geen schemafout.)
    if http_ok and listings and len(gemapt_raw) == 0:
        waarschuwing = ("API-schema mogelijk gewijzigd: "
                        f"0 van {len(listings)} listings gemapt.")
        log("WAARSCHUWING: " + waarschuwing)
    if not ok and http_ok:
        waarschuwing = waarschuwing or "API-respons miste het 'listings'-veld (schema mogelijk gewijzigd)."

    nieuw_count = 0
    nieuwe_particulier = []
    if voertuigen:
        alle_ids = [m["ad_id"] for m in voertuigen]
        try:
            bestaand = bestaande_ad_ids(alle_ids)
        except requests.RequestException as e:
            fail(f"Kon bestaande ad_ids niet ophalen: {e}")
        nieuw = [m for m in voertuigen if m["ad_id"] not in bestaand]
        # Ontdubbelen binnen de batch zelf (zelfde ad_id twee keer).
        gezien = set()
        uniek = []
        for m in nieuw:
            if m["ad_id"] in gezien:
                continue
            gezien.add(m["ad_id"])
            uniek.append(m)
        nieuw = uniek
        nieuw_count = len(nieuw)
        log(f"{nieuw_count} nieuwe leads (na dedup tegen bestaande).")
        insert_leads(nieuw)
        nieuwe_particulier = [m for m in nieuw if m["is_particulier"]]

    # Oude leads opruimen (verse tab). Alleen als de run gezond was, zodat een
    # mislukte API-aanroep niet per ongeluk de hele lijst leegveegt.
    if http_ok and not waarschuwing:
        ruim_oude_leads_op()

    # Oude leads aanvullen + verkoopdoel via Motoroccasion voor populaire
    # particuliere leads. Na het opruimen: geen verzoeken voor leads die toch
    # verdwijnen.
    mo_waarschuwing = verrijk_en_prijs()

    update_status(http_ok, len(listings), gemapt, nieuw_count,
                  "; ".join(w for w in (waarschuwing, mo_waarschuwing) if w) or None)
    stuur_digest(nieuwe_particulier)
    log("Klaar.")


def verrijk_en_prijs():
    """Oude leads aanvullen (prijs/bouwjaar/km) en daarna verkoopdoelen bepalen.
    Een fout hier mag nooit de rest van de job (leads, digest) tegenhouden."""
    try:
        ververs_oude_leads()
    except Exception as e:  # noqa: BLE001 — bewust breed, zie docstring
        log(f"WAARSCHUWING: oude leads verversen mislukt: {e}")
    try:
        return bereken_inkoopprijzen()
    except Exception as e:  # noqa: BLE001
        melding = f"Motoroccasion-prijsvergelijking mislukt: {e}"
        log("WAARSCHUWING: " + melding)
        return melding


def alleen_prijzen():
    """Workflow-modus 'alleen-prijzen': geen nieuwe advertenties ophalen, niets
    opruimen, geen mail — alleen oude leads aanvullen en verkoopdoelen bepalen.
    Handig direct na het toevoegen van een populair model."""
    if not (SUPABASE_URL and SERVICE_KEY):
        fail("SUPABASE_URL en SUPABASE_SERVICE_ROLE_KEY zijn verplicht.")
    w = verrijk_en_prijs()
    if w:
        log("WAARSCHUWING: " + w)
    log("Klaar (alleen prijzen).")


if __name__ == "__main__":
    alleen_prijzen() if "--alleen-prijzen" in sys.argv else main()
