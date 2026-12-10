import { useState, useEffect, useRef, Suspense, createContext, useContext } from "react";
import { openOnderdelen, larssonZoekFallback, preloadLarsson, veiligeUrl } from "../lib/larsson.js";
import { openAutoScout } from "../lib/autoscout.js";
// Zelfde beoordeling als de wekelijkse prijscheck-mail (gedeeld met de edge function)
import { beoordeel, MIN_MARGE } from "../../supabase/functions/voorraad-prijscheck/logica.ts";
import { naarBedrag } from "../lib/getal.js";
import { verkleinFotos, uploadFoto } from "../lib/foto.js";
import { naarKm, vanKm, kmTekst } from "../lib/kmstand.js";
import PushInstellingen from "./PushInstellingen.jsx";
import AppVersie from "./AppVersie.jsx";
import { appOrigin } from "../lib/appAdres.js";
import { bedrijf, merk, useBedrijf, zetBedrijf } from "../lib/bedrijf.js";
import { SITE_URL } from "../lib/website.js";
import * as WS from "../lib/winterstalling.js";
import { STANDAARD_SJABLOON, STATUSSEN, geldigSjabloon, bouwLijst, voortgangTekst, samenvatting, isIngevuld, soortenVan, leesReservekopie, schrijfReservekopie, wisReservekopie } from "../lib/onderhoudslijst.js";
import { MAX_REGELS, BETAALWIJZEN, naarPrijs, euro as euroCent, leesPrijslijst, prijslijstRijen, VOORBEELD_PRIJSLIJST, zoekInPrijslijst, factuurRegels, regelTotaal, totaalExBtw, bestandsnaam, maakFactuur } from "../lib/factuur.js";
import { laadMetHerstel } from "../lib/laden.js";
// Website-beheer apart geladen: alleen nodig als de beheerder het opent
const WebsiteBeheer = laadMetHerstel(() => import("./WebsiteBeheer.jsx"));

// Detecteer mobiel — wordt door alle componenten gebruikt
const useIsMobile = () => {
  const [mob, setMob] = useState(() => window.innerWidth < 768);
  useEffect(() => {
    const h = () => setMob(window.innerWidth < 768);
    window.addEventListener("resize", h);
    return () => window.removeEventListener("resize", h);
  }, []);
  return mob;
};

const T_LIGHT = {
  bg: "#F8F8F8", surf: "#FFFFFF", surf2: "#F2F2F2",
  border: "#E0E0E0", accent: "#E31E24", text: "#1A1A1A", muted: "#767676",
  green: "#16A34A", yellow: "#D97706", red: "#DC2626",
};
const T_DARK = {
  bg: "#111111", surf: "#1C1C1E", surf2: "#2C2C2E",
  border: "#38383A", accent: "#E31E24", text: "#F2F2F7", muted: "#8E8E93",
  green: "#30D158", yellow: "#FFD60A", red: "#FF453A",
};
let T = {...T_LIGHT};

const s = {
  get app() { return { display:"flex", height:"100dvh", background:T.bg, fontFamily:"Barlow, sans-serif", color:T.text, overflow:"hidden" }; },
  get sidebar() { return { width:220, background:T.surf, borderRight:`1px solid ${T.border}`, display:"flex", flexDirection:"column", flexShrink:0 }; },
  get logo() { return { padding:"24px 20px 20px", borderBottom:`1px solid ${T.border}` }; },
  get logoTop() { return { fontFamily:"Barlow Condensed, sans-serif", fontWeight:900, fontSize:22, letterSpacing:2, color:T.text }; },
  logoSub: { fontFamily:"Barlow Condensed, sans-serif", fontWeight:600, fontSize:13, letterSpacing:4, color:"#E31E24", marginTop:2 },
  navItem: (a) => ({ display:"flex", alignItems:"center", gap:10, padding:"12px 20px", cursor:"pointer", fontSize:14, fontWeight: a?600:400, color: a?T.accent:T.muted, background: a?`${T.accent}15`:"transparent", borderLeft: a?`3px solid ${T.accent}`:"3px solid transparent", transition:"all 0.15s" }),
  main: { flex:1, display:"flex", flexDirection:"column", overflow:"hidden" },
  get header() { return { padding:"18px 28px", borderBottom:`1px solid ${T.border}`, display:"flex", justifyContent:"space-between", alignItems:"center", flexShrink:0 }; },
  headerTitle: { fontFamily:"Barlow Condensed, sans-serif", fontWeight:800, fontSize:26, letterSpacing:1 },
  content: { flex:1, overflowY:"auto", padding:"22px 28px" },
  get card() { return { background:T.surf, border:`1px solid ${T.border}`, borderRadius:6, padding:20 }; },
  get statCard() { return { background:T.surf, border:`1px solid ${T.border}`, borderRadius:6, padding:20, flex:1 }; },
  statNum: { fontFamily:"Barlow Condensed, sans-serif", fontWeight:800, fontSize:42, color:"#E31E24", lineHeight:1 },
  get statLabel() { return { fontSize:11, color:T.muted, marginTop:5, letterSpacing:1, textTransform:"uppercase" }; },
  btn: { padding:"9px 16px", background:"#E31E24", color:"#fff", border:"none", borderRadius:4, fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"Barlow, sans-serif", whiteSpace:"nowrap" },
  get btnGhost() { return { padding:"9px 16px", background:"transparent", color:T.muted, border:`1px solid ${T.border}`, borderRadius:4, fontSize:13, cursor:"pointer", fontFamily:"Barlow, sans-serif", whiteSpace:"nowrap" }; },
  btnOutline: { padding:"9px 16px", background:"transparent", color:"#E31E24", border:`1px solid #E31E24`, borderRadius:4, fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"Barlow, sans-serif", whiteSpace:"nowrap" },
  get input() { return { background:T.surf2, border:`1px solid ${T.border}`, borderRadius:4, padding:"9px 12px", color:T.text, fontSize:14, fontFamily:"Barlow, sans-serif", outline:"none", width:"100%", boxSizing:"border-box" }; },
  get label() { return { fontSize:11, color:T.muted, marginBottom:5, letterSpacing:0.5, display:"block", textTransform:"uppercase" }; },
  overlay: { position:"fixed", inset:0, background:"rgba(0,0,0,0.85)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:100, padding:20 },
  get modal() { return { background:T.surf, border:`1px solid ${T.border}`, borderRadius:8, padding:28, width:"100%", maxWidth:520, maxHeight:"88vh", overflowY:"auto" }; },
  modalTitle: { fontFamily:"Barlow Condensed, sans-serif", fontWeight:800, fontSize:22, marginBottom:20 },
  badge: (c) => ({ display:"inline-block", padding:"2px 8px", borderRadius:3, fontSize:11, fontWeight:600, background:`${c}20`, color:c }),
  sectionLabel: { fontSize:11, color:"#E31E24", letterSpacing:2, marginBottom:14, textTransform:"uppercase" },
};

// ── Utils ───────────────────────────────────────────────────────────────────
const timeToMin = t => { const [h,m]=t.split(":").map(Number); return h*60+m; };
const minToTime = m => `${String(Math.floor(m/60)).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`;
const WSTART = 540; const WEND = 1020; // 09:00 - 17:00
const MIDI_MIN = 780; // 13:00 — middag begint na lunch (12-13)
// Lokale datum (niet toISOString — dat is UTC en verschuift 's nachts een dag)
const lokaleDatum = (d=new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
let TODAY = lokaleDatum(); // bijgewerkt als de app over middernacht open blijft (zie AdminApp)
const DAYS_NL = ["Ma","Di","Wo","Do","Vr","Za"];
const TYPE_LABEL = {schade:"Schademelding",consignatie:"Consignatie",aankoopkeuring:"Aankoopkeuring",zoekopdracht:"Zoekopdracht",winterstalling:"Winterstalling",seizoenscheck:"Seizoenscheck",service:"Service",proefrit:"Proefrit"};
const fmtDate = d => { const [,mm,dd]=d.split("-"); return `${dd}/${mm}`; };

const ADMIN_PAGINAS = ["dashboard","agenda","klanten","voorraad","stalling","inkoop","instellingen","website"];

// Afspraken met klantnaam, motor en de interne opmerking. Die opmerking staat in
// een aparte tabel (afspraken_intern) die alleen de beheerder kan lezen; klanten
// kunnen hun eigen afspraken wel lezen, maar niet wat jij erbij noteert.
const AFSPRAAK_VELDEN = "*, klanten(naam), motoren(merk, model, kenteken), afspraken_intern(opmerking)";
// Naam die de agenda bij een afspraak toont
const klantLabel = (x) => x.type==="proefrit" ? (x.naam||"Proefrit") : x.type==="intern" ? (x.naam||"Intern") : (x.klanten?.naam||x.naam||"Onbekend");
const internVan = (a) => { const i = Array.isArray(a?.afspraken_intern) ? a.afspraken_intern[0] : a?.afspraken_intern; return i?.opmerking ?? null; };

// ── Cloudinary ── (verkleinen/uploaden: src/lib/foto.js)
const clImg = (url, w=800) => url ? url.replace("/upload/", `/upload/c_scale,w_${w},q_auto:eco,f_auto/`) : url;

// Supabase geeft maximaal 1000 rijen per verzoek (API-instelling "Max rows").
// Tabellen die met het aantal klanten meegroeien halen we daarom per pagina op.
// maakQuery moet een vaste volgorde hebben (eindig met .order("id")).
const PAGINA = 1000;
const alleRijen = async (maakQuery) => {
  const rijen = [];
  for (let van = 0; ; van += PAGINA) {
    const { data, error } = await maakQuery().range(van, van + PAGINA - 1);
    if (error) return { data: rijen.length ? rijen : null, error };
    rijen.push(...(data || []));
    if (!data || data.length < PAGINA) return { data: rijen, error: null };
  }
};
const groepeer = (rijen, sleutel) => {
  const m = new Map();
  for (const r of rijen) { const k = r[sleutel]; if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return m;
};

// ── Onderdelen-bestellen link ────────────────────────────────────────────────
// De juiste Larsson-deeplink (merk+model+bouwjaar) wordt opgezocht in larsson.js.
// onderdelenZoekLink is de placeholder/fallback voor de invoervelden.
const onderdelenZoekLink = larssonZoekFallback;

// ── Afspraak-kleur: categorie wint, anders het standaard type-kleurenschema ──
const getAfspraakKleur = (a, categorieen) => {
  if(a.categorie){
    const c = (categorieen||[]).find(c=>c.naam===a.categorie);
    if(c) return c.kleur;
  }
  return a.type==="proefrit"?T.green:a.type==="intern"?"#6366F1":T.accent;
};

function OnderdelenBestellenKnop({merk, model, bouwjaar, link, style}){
  return(
    <button onClick={e=>{e.stopPropagation();openOnderdelen({merk,model,bouwjaar,handmatig:link});}}
      style={{...s.btnOutline,textDecoration:"none",display:"inline-flex",alignItems:"center",justifyContent:"center",gap:6,cursor:"pointer",...style}}>
      🔧 Onderdelen bestellen
    </button>
  );
}

// ── Band-utils ──────────────────────────────────────────────────────────────
const getWeekNr = (d) => {
  const start = new Date(d.getFullYear(), 0, 1);
  return Math.ceil(((d - start) / 86400000 + start.getDay() + 1) / 7);
};

const bandLeeftijd = (datumStr) => {
  if(!datumStr) return null;
  const [w, y] = datumStr.split("/").map(Number);
  if(!w || !y || w < 1 || w > 53 || y < 1990) return null;
  const now = new Date();
  return (now.getFullYear() - y) + (getWeekNr(now) - w) / 52;
};

const bandStatus = (jaren) => {
  if(jaren === null) return null;
  if(jaren >= 10) return { kleur: T.red,    icon: "✕", label: "vervangen!" };
  if(jaren >= 8)  return { kleur: T.red,    icon: "⚠", label: `${jaren.toFixed(1)} jr` };
  if(jaren >= 5)  return { kleur: T.yellow,  icon: "⚠", label: `${jaren.toFixed(1)} jr` };
  return               { kleur: T.green,   icon: "✓", label: `${jaren.toFixed(1)} jr` };
};

// "JJJJ-MM-DD" als lokale datum (new Date("JJJJ-MM-DD") is UTC-middernacht: rond de
// overgang zomer-/wintertijd schoof een week of periode dan een dag op)
const lokaleDag = str => { const [y,m,d]=String(str).split("-").map(Number); return new Date(y,(m||1)-1,d||1); };
const plusDagen = (str, n) => { const d=lokaleDag(str); d.setDate(d.getDate()+n); return lokaleDatum(d); };

const getWeekDates = base => {
  const d = lokaleDag(base); const day = d.getDay();
  const mon = new Date(d); mon.setDate(d.getDate()-(day===0?6:day-1));
  return Array.from({length:6},(_,i)=>{ const x=new Date(mon); x.setDate(mon.getDate()+i); return lokaleDatum(x); });
};

const LUNCH_SLOTS = new Set([720, 750, 780]); // 12:00, 12:30, 13:00 — lunchpauze

const getSlots = (afspraken, datum, duurUur) => {
  const dur = duurUur*60;
  const busy = afspraken.filter(a=>a.datum===datum && a.tijd && a.status!=="geannuleerd")
    .map(a=>({s:timeToMin(a.tijd),e:timeToMin(a.tijd)+(parseInt(a.duur)||1)*60}))
    .sort((a,b)=>a.s-b.s);
  const slots=[]; let cur=WSTART;
  for(const b of busy){ let t=cur; while(t+dur<=b.s){if(!LUNCH_SLOTS.has(t))slots.push(minToTime(t));t+=30;} cur=Math.max(cur,b.e); }
  let t=cur; while(t+dur<=WEND){if(!LUNCH_SLOTS.has(t))slots.push(minToTime(t));t+=30;}
  return slots;
};

const getProefritSlots = (afspraken, datum) => {
  const pr = afspraken.filter(a => a.datum===datum && a.type==="proefrit" && a.tijd);
  const oBezet = pr.some(a => timeToMin(a.tijd) < MIDI_MIN);
  const mBezet = pr.some(a => timeToMin(a.tijd) >= MIDI_MIN);
  const slots = [];
  if(!oBezet) for(let t=WSTART; t<660; t+=30) slots.push(minToTime(t));       // 09:00–10:30
  if(!mBezet) for(let t=MIDI_MIN; t+60<=WEND-60; t+=30) slots.push(minToTime(t)); // 13:00–15:00
  return slots;
};

// ── Shared UI ────────────────────────────────────────────────────────────────
function Modal({title,onClose,children}){
  const mob=useIsMobile();
  const overlayStyle=mob
    ?{position:"fixed",inset:0,background:"rgba(0,0,0,0.92)",display:"flex",flexDirection:"column",zIndex:100}
    :s.overlay;
  const modalStyle=mob
    ?{flex:1,background:T.surf,padding:"16px 16px 80px",overflowY:"auto",width:"100%"}
    :s.modal;
  return(
    <div style={overlayStyle} onClick={e=>!mob&&e.target===e.currentTarget&&onClose()}>
      <div style={modalStyle}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
          <div style={s.modalTitle}>{title}</div>
          <button onClick={onClose} style={{background:"none",border:"none",color:T.muted,fontSize:22,cursor:"pointer",lineHeight:1,padding:"0 4px"}}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({label,children}){
  return <div style={{marginBottom:14}}><label style={s.label}>{label}</label>{children}</div>;
}

function Grid2({children}){
  const mob=useIsMobile();
  return <div style={{display:"grid",gridTemplateColumns:mob?"1fr":"1fr 1fr",gap:10}}>{children}</div>;
}

// Kilometerstand met keuze km/mijl. Staat de teller in mijl (zeldzaam), dan vul
// je hier gewoon het getal van de teller in; opgeslagen wordt altijd in km.
function KmVeld({f,setF}){
  const eenheid=f.km_eenheid==="mijl"?"mijl":"km";
  const getal=naarBedrag(f.km);
  return(
    <Field label={eenheid==="mijl"?"Tellerstand (in mijl)":"Kilometerstand"}>
      <div style={{display:"flex",gap:6}}>
        <input style={{...s.input,flex:1,minWidth:0}} inputMode="numeric" value={f.km}
          onChange={e=>setF(p=>({...p,km:e.target.value}))} placeholder={eenheid==="mijl"?"12000":"15000"}/>
        <div style={{display:"flex",flexShrink:0}}>
          {["km","mijl"].map((e,i)=>{
            const actief=eenheid===e;
            return(
              <button key={e} type="button" onClick={()=>setF(p=>({...p,km_eenheid:e}))}
                style={{padding:"0 12px",marginLeft:i?-1:0,position:"relative",zIndex:actief?1:0,
                  border:`1px solid ${actief?T.accent:T.border}`,borderRadius:i===0?"4px 0 0 4px":"0 4px 4px 0",
                  background:actief?`${T.accent}20`:T.surf2,color:actief?T.accent:T.muted,
                  fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>{e}</button>
            );
          })}
        </div>
      </div>
      {eenheid==="mijl"&&getal>0&&<div style={{fontSize:11,color:T.muted,marginTop:4}}>= {naarKm(getal,"mijl").toLocaleString("nl-NL")} km</div>}
    </Field>
  );
}

// Interne opmerking: alleen zichtbaar voor admins (aparte tabel voorraad_intern)
function InterneOpmerkingVeld({value,onChange}){
  return(
    <Field label="Interne opmerking — alleen voor jou">
      <textarea style={{...s.input,height:64,resize:"vertical"}} value={value} onChange={onChange} maxLength={2000}
        placeholder="Bijv. ABS werkt niet, kras op tank links"/>
    </Field>
  );
}

function ModalFooter({onClose,label="Opslaan",onClick,onSave,danger=false,disabled=false}){
  const handler = onSave || onClick;
  const btnStyle = danger
    ? {padding:"9px 16px",background:T.red,color:"#fff",border:"none",borderRadius:4,fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"Barlow, sans-serif",opacity:disabled?0.5:1}
    : {...s.btn,opacity:disabled?0.5:1};
  return(
    <div style={{display:"flex",gap:10,justifyContent:"flex-end",marginTop:20,paddingTop:16,borderTop:`1px solid ${T.border}`}}>
      <button style={s.btnGhost} onClick={onClose}>Annuleer</button>
      <button style={btnStyle} onClick={handler} disabled={disabled}>{label}</button>
    </div>
  );
}

// ── Modals ───────────────────────────────────────────────────────────────────

function UitnodigingModal({klant, onClose}){
  const [stap, setStap] = useState("keuze");
  const [gekopieerd, setGekopieerd] = useState(false);
  const [bezig, setBezig] = useState(false);
  const inviteLink = appOrigin();
  const whatsappTekst = `Hallo ${(klant.naam||"").split(' ')[0]||"motorrijder"}! 👋\n\nBij ${bedrijf().naam} kunt u uw motorgegevens en servicehistorie inzien via onze app.\n\n📱 Ga naar: ${appOrigin()}\n\nMaak een account aan met uw e-mailadres: ${klant.email}\n\nTot ziens!`;

  const stuurEmail = async () => {
    setBezig(true);
    try {
      const { stuurUitnodiging } = await import("../lib/supabase.js");
      const { error } = await stuurUitnodiging(klant.email);
      if (error) throw error;
      setStap("email_verzonden");
    } catch(e) {
      alert("Fout bij versturen: " + e.message);
    }
    setBezig(false);
  };

  const kopieer = () => {
    navigator.clipboard.writeText(inviteLink).then(()=>{
      setGekopieerd(true);
      setTimeout(()=>setGekopieerd(false), 2500);
    });
  };

  return(
    <Modal title="KLANT UITNODIGEN" onClose={onClose}>
      {stap==="keuze"&&(
        <>
          <div style={{padding:"14px 16px",background:T.surf2,borderRadius:5,marginBottom:20}}>
            <div style={{fontSize:14,fontWeight:500}}>{klant.naam}</div>
            <div style={{fontSize:12,color:T.muted,marginTop:3}}>{klant.email||klant.telefoon||"Geen e-mailadres bekend"}</div>
          </div>
          <div style={{fontSize:13,color:T.muted,marginBottom:16}}>{klant.email?"Hoe wil je de uitnodiging versturen?":"Er is geen e-mailadres bekend, dus uitnodigen kan via WhatsApp."}</div>
          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            {klant.email&&<button style={{...s.btn,width:"100%",padding:"12px 16px",textAlign:"left",display:"flex",alignItems:"center",gap:10}}
              onClick={stuurEmail} disabled={bezig}>
              <span style={{fontSize:16}}>✉</span>
              <div>
                <div>{bezig ? "Versturen..." : "Stuur via e-mail"}</div>
                <div style={{fontSize:11,opacity:0.7,fontWeight:400,marginTop:1}}>Klant ontvangt een inloglink op {klant.email}</div>
              </div>
            </button>}
            <button style={{...s.btnOutline,width:"100%",padding:"12px 16px",textAlign:"left",display:"flex",alignItems:"center",gap:10}}
              onClick={()=>setStap("link")}>
              <span style={{fontSize:16}}>🔗</span>
              <div>
                <div>WhatsApp bericht</div>
                <div style={{fontSize:11,opacity:0.7,fontWeight:400,marginTop:1}}>Klaar om te versturen via WhatsApp</div>
              </div>
            </button>
          </div>
          <div style={{marginTop:16,textAlign:"center"}}>
            <button style={{background:"none",border:"none",color:T.muted,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif"}} onClick={onClose}>
              Niet nu
            </button>
          </div>
        </>
      )}
      {stap==="email_verzonden"&&(
        <div style={{textAlign:"center",padding:"16px 0"}}>
          <div style={{fontSize:36,marginBottom:12}}>✅</div>
          <div style={{fontSize:16,fontWeight:600,marginBottom:8}}>E-mail verstuurd!</div>
          <div style={{fontSize:13,color:T.muted,lineHeight:1.6}}>
            {klant.naam} krijgt een e-mail op<br/>
            <span style={{color:T.text}}>{klant.email}</span><br/>
            met een directe inloglink.
          </div>
          <button style={{...s.btn,marginTop:20}} onClick={onClose}>Sluiten</button>
        </div>
      )}
      {stap==="link"&&(
        <div>
          <div style={{fontSize:13,color:T.muted,marginBottom:12}}>Dit bericht wordt verstuurd via WhatsApp:</div>
          <div style={{background:T.surf2,border:`1px solid ${T.border}`,borderRadius:4,padding:"12px 14px",fontSize:13,lineHeight:1.8,marginBottom:14,whiteSpace:"pre-wrap",color:T.text}}>
            {whatsappTekst}
          </div>
          <a href={`https://wa.me/?text=${encodeURIComponent(whatsappTekst)}`} target="_blank" rel="noopener noreferrer"
            style={{display:"block",padding:13,background:"#25D366",color:"#fff",borderRadius:8,fontSize:15,fontWeight:600,textAlign:"center",textDecoration:"none",fontFamily:"Barlow, sans-serif"}}>
            📱 Openen in WhatsApp
          </a>
          <div style={{marginTop:12,textAlign:"center"}}>
            <button style={{background:"none",border:"none",color:T.muted,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif"}} onClick={onClose}>
              Sluiten
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

// Klant toevoegen. Kies je een motor uit de voorraad, dan wordt eerst de klant opgeslagen en
// loopt daarna het gewone verkoopproces (VerkoopProces: extra's, verkopen, klaarmaken,
// afhalen) met deze klant al gekozen. Daarna volgt de uitnodiging voor het klantportaal.
// verkoopProps: alles wat VerkoopProces nodig heeft (klanten, onVerkoop, afspraken, …).
function KlantModal({onSave, onClose, voorraad=[], verkoopProps={}}){
  const [f,setF]=useState({naam:"",email:"",telefoon:"",adres:"",postcode:"",woonplaats:""});
  const [opgeslagen,setOpgeslagen]=useState(null);
  const [verkoop,setVerkoop]=useState(null); // { motor, klantId, klantNaam } zolang het verkoopproces loopt
  const [fout,setFout]=useState("");
  const [bezig,setBezig]=useState(false);
  const [motorKeuze,setMotorKeuze]=useState(null); // null | "voorraad" | "nieuw"
  const [geselecteerdeVoorraad,setGeselecteerdeVoorraad]=useState(null);
  // eigen motor velden
  const [kenteken,setKenteken]=useState("");
  const [motorF,setMotorF]=useState({merk:"",model:"",bouwjaar:"",km:"",aankoopdatum:TODAY});
  const [rdwStatus,setRdwStatus]=useState(null);
  const setM=k=>e=>setMotorF(p=>({...p,[k]:e.target.value}));
  const normK=k=>k.replace(/-/g,"").toUpperCase();
  const set=k=>e=>setF(p=>({...p,[k]:e.target.value}));

  if(verkoop) return <VerkoopProces {...verkoopProps} motor={verkoop.motor} klantId={verkoop.klantId} klantNaam={verkoop.klantNaam} klantNotitie="net toegevoegd" onKlaar={()=>setVerkoop(null)}/>;
  if(opgeslagen) return <UitnodigingModal klant={opgeslagen} onClose={onClose}/>;

  const haalRDWOp = async () => {
    const ken = normK(kenteken);
    if(!ken) return;
    setRdwStatus("laden");
    try {
      const res = await fetch(`https://opendata.rdw.nl/resource/m9d7-ebf2.json?kenteken=${ken}`);
      const data = await res.json();
      if(!data||data.length===0){ setRdwStatus("niet_gevonden"); return; }
      const v = data[0];
      setMotorF(p=>({
        ...p,
        merk: v.merk ? v.merk.charAt(0)+v.merk.slice(1).toLowerCase() : "",
        model: v.handelsbenaming || "",
        bouwjaar: v.datum_eerste_toelating ? v.datum_eerste_toelating.substring(0,4) : "",
      }));
      setRdwStatus("gevonden");
    } catch(e){ setRdwStatus("fout"); }
  };

  const verkoopMotor = motorKeuze==="voorraad" ? geselecteerdeVoorraad : null;
  const sla_op = async () => {
    if(!f.naam.trim()||(!f.email.trim()&&!f.telefoon.trim())){ setFout("Vul een naam in en een e-mailadres of telefoonnummer."); return; }
    if(bezig) return;
    // Een motor uit de voorraad wordt niet hier gekoppeld maar via het verkoopproces
    const motor = motorKeuze==="nieuw" && normK(kenteken)
      ? {...motorF, kenteken: normK(kenteken), bouwjaar:parseInt(motorF.bouwjaar)||0, km:naarBedrag(motorF.km)||0}
      : null;
    // Eerst wachten tot de klant echt is opgeslagen, pas dan verder
    setBezig(true); setFout("");
    const {fout:err, klant} = await onSave({...f, email:f.email.trim().toLowerCase()||null, motor});
    setBezig(false);
    if(err){ setFout(err); return; }
    setOpgeslagen({id:Date.now(), naam:f.naam, email:f.email.trim().toLowerCase()||null, telefoon:f.telefoon.trim()||null});
    if(verkoopMotor&&klant) setVerkoop({motor:verkoopMotor, klantId:klant.id, klantNaam:klant.naam});
  };

  return(
    <Modal title="KLANT TOEVOEGEN" onClose={onClose}>
      <div style={s.sectionLabel}>Klantgegevens</div>
      <Field label="Naam *"><input style={s.input} value={f.naam} onChange={set("naam")} placeholder="Voor- en achternaam"/></Field>
      <Grid2>
        <Field label="E-mail"><input style={s.input} value={f.email} onChange={set("email")} placeholder="email@voorbeeld.nl"/></Field>
        <Field label="Telefoon"><input style={s.input} value={f.telefoon} onChange={set("telefoon")} placeholder="06-12345678"/></Field>
        <Field label="Adres"><input style={s.input} value={f.adres} onChange={set("adres")} placeholder="Straat + nr"/></Field>
        <Field label="Postcode"><input style={s.input} value={f.postcode} onChange={set("postcode")} placeholder="1234AB"/></Field>
      </Grid2>
      <Field label="Woonplaats"><input style={s.input} value={f.woonplaats} onChange={set("woonplaats")} placeholder="Stad/dorp"/></Field>

      <div style={{borderTop:`1px solid ${T.border}`,margin:"16px 0"}}/>
      <div style={s.sectionLabel}>Motor (optioneel)</div>

      {/* Keuze knoppen */}
      <div style={{display:"flex",gap:8,marginBottom:16}}>
        <button onClick={()=>setMotorKeuze("voorraad")} style={{flex:1,padding:"10px",borderRadius:4,border:`1px solid ${motorKeuze==="voorraad"?T.accent:T.border}`,background:motorKeuze==="voorraad"?`${T.accent}20`:"transparent",color:motorKeuze==="voorraad"?T.accent:T.muted,cursor:"pointer",fontSize:13,fontFamily:"Barlow, sans-serif",fontWeight:motorKeuze==="voorraad"?600:400}}>
          📋 Uit voorraad
        </button>
        <button onClick={()=>setMotorKeuze("nieuw")} style={{flex:1,padding:"10px",borderRadius:4,border:`1px solid ${motorKeuze==="nieuw"?T.accent:T.border}`,background:motorKeuze==="nieuw"?`${T.accent}20`:"transparent",color:motorKeuze==="nieuw"?T.accent:T.muted,cursor:"pointer",fontSize:13,fontFamily:"Barlow, sans-serif",fontWeight:motorKeuze==="nieuw"?600:400}}>
          🔍 Eigen motor
        </button>
        {motorKeuze&&<button onClick={()=>{setMotorKeuze(null);setGeselecteerdeVoorraad(null);}} style={{padding:"10px 12px",borderRadius:4,border:`1px solid ${T.border}`,background:"transparent",color:T.muted,cursor:"pointer",fontSize:12,fontFamily:"Barlow, sans-serif"}}>✕</button>}
      </div>

      {/* Uit voorraad */}
      {motorKeuze==="voorraad"&&(
        <div>
          <VoorraadKeuze voorraad={voorraad} gekozen={geselecteerdeVoorraad} onKies={setGeselecteerdeVoorraad}
            uitleg={<>Na opslaan ga je verder met <strong style={{color:T.text}}>Motor verkopen</strong>: extra's kiezen en de afspraken voor klaarmaken en afhalen plannen.</>}/>
        </div>
      )}

      {/* Eigen motor met RDW */}
      {motorKeuze==="nieuw"&&(
        <div>
          <div style={{display:"flex",gap:8,marginBottom:6}}>
            <input style={{...s.input,flex:1,fontFamily:"Barlow Condensed, sans-serif",fontWeight:700,fontSize:15,letterSpacing:2,textTransform:"uppercase"}}
              value={kenteken} onChange={e=>setKenteken(e.target.value)} placeholder="AB-123-C"
              onKeyDown={e=>e.key==="Enter"&&haalRDWOp()}/>
            <button style={{...s.btn,flexShrink:0}} onClick={haalRDWOp} disabled={rdwStatus==="laden"}>
              {rdwStatus==="laden"?"Laden...":"Ophalen →"}
            </button>
          </div>
          {rdwStatus==="gevonden"&&<div style={{fontSize:12,color:T.green,marginBottom:10}}>✓ Gegevens opgehaald — controleer hieronder.</div>}
          {rdwStatus==="niet_gevonden"&&<div style={{fontSize:12,color:T.red,marginBottom:10}}>⚠ Niet gevonden — vul handmatig in.</div>}
          {rdwStatus==="fout"&&<div style={{fontSize:12,color:T.red,marginBottom:10}}>⚠ Verbinding mislukt — vul handmatig in.</div>}
          <Grid2>
            <Field label="Merk"><input style={s.input} value={motorF.merk} onChange={setM("merk")} placeholder="Honda"/></Field>
            <Field label="Model"><input style={s.input} value={motorF.model} onChange={setM("model")} placeholder="CB500F"/></Field>
            <Field label="Bouwjaar"><input style={s.input} value={motorF.bouwjaar} onChange={setM("bouwjaar")} placeholder="2022"/></Field>
            <Field label="Kilometerstand"><input style={s.input} value={motorF.km} onChange={setM("km")} placeholder="15000"/></Field>
          </Grid2>
        </div>
      )}

      {fout&&<div style={{fontSize:12,color:T.red,marginTop:12}}>⚠ {fout}</div>}
      <ModalFooter onClose={onClose} label={bezig?"Opslaan…":verkoopMotor?"Opslaan en verkopen →":"Opslaan"} disabled={bezig} onClick={sla_op}/>
    </Modal>
  );
}

// Keuzelijst van voorraadmotoren die nog te koop zijn (Klant toevoegen, + Motor bij een klant)
function VoorraadKeuze({voorraad=[], gekozen, onKies, uitleg=null}){
  const beschikbaar=voorraad.filter(m=>!m.verkocht_op);
  return(
    <>
      {beschikbaar.length===0?(
        <div style={{fontSize:13,color:T.muted,padding:"10px 0"}}>Geen motoren in voorraad</div>
      ):(
        <div style={{display:"flex",flexDirection:"column",gap:6}}>
          {beschikbaar.map(m=>(
            <div key={m.id} onClick={()=>onKies(m)} role="button" aria-pressed={gekozen?.id===m.id}
              style={{padding:"10px 12px",borderRadius:4,border:`1px solid ${gekozen?.id===m.id?T.accent:T.border}`,background:gekozen?.id===m.id?`${T.accent}20`:"transparent",cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center",gap:10}}>
              <div style={{minWidth:0}}>
                <div style={{fontSize:13,fontWeight:500}}>{m.merk} {m.model}</div>
                <div style={{fontSize:11,color:T.muted,marginTop:2}}>{m.kenteken} · {m.bouwjaar} · {kmTekst(m.km??0, m.km_eenheid)}</div>
              </div>
              <div style={{fontSize:13,color:T.accent,fontWeight:600,flexShrink:0}}>€{(m.prijs??0).toLocaleString()}</div>
            </div>
          ))}
        </div>
      )}
      {gekozen&&uitleg&&<div style={{fontSize:12,color:T.muted,marginTop:10,lineHeight:1.5}}>{uitleg}</div>}
    </>
  );
}

// + Motor bij een bestaande klant: een eigen motor (kenteken) of een motor uit de voorraad.
// Uit voorraad gaat via onUitVoorraad naar het gewone verkoopproces (VerkoopProces).
function MotorModal({onSave,onClose,voorraad=[],onUitVoorraad=null}){
  const [keuze,setKeuze]=useState("nieuw"); // "voorraad" | "nieuw"
  const [gekozen,setGekozen]=useState(null);
  const [f,setF]=useState({kenteken:"",merk:"",model:"",bouwjaar:"",km:"",aankoopdatum:TODAY});
  const set=k=>e=>setF(p=>({...p,[k]:e.target.value}));
  const keuzeKnop=(id,label)=>(
    <button type="button" onClick={()=>setKeuze(id)} aria-pressed={keuze===id}
      style={{flex:1,padding:"10px",borderRadius:4,border:`1px solid ${keuze===id?T.accent:T.border}`,background:keuze===id?`${T.accent}20`:"transparent",color:keuze===id?T.accent:T.muted,cursor:"pointer",fontSize:13,fontFamily:"Barlow, sans-serif",fontWeight:keuze===id?600:400}}>
      {label}
    </button>
  );
  return(
    <Modal title="MOTOR TOEVOEGEN" onClose={onClose}>
      {onUitVoorraad&&(
        <div style={{display:"flex",gap:8,marginBottom:16}}>
          {keuzeKnop("voorraad","📋 Uit voorraad")}
          {keuzeKnop("nieuw","🔍 Eigen motor")}
        </div>
      )}
      {keuze==="voorraad"&&onUitVoorraad?(
        <>
          <VoorraadKeuze voorraad={voorraad} gekozen={gekozen} onKies={setGekozen}
            uitleg={<>Hierna ga je verder met <strong style={{color:T.text}}>Motor verkopen</strong>: extra's kiezen en de afspraken voor klaarmaken en afhalen plannen.</>}/>
          <ModalFooter onClose={onClose} label="Verder naar verkopen →" disabled={!gekozen} onClick={()=>{if(gekozen) onUitVoorraad(gekozen);}}/>
        </>
      ):(
        <>
          <Grid2>
            <Field label="Kenteken *"><input style={s.input} value={f.kenteken} onChange={set("kenteken")} placeholder="AB-123-C"/></Field>
            <Field label="Aankoopdatum"><input style={s.input} type="date" value={f.aankoopdatum} onChange={set("aankoopdatum")}/></Field>
            <Field label="Merk *"><input style={s.input} value={f.merk} onChange={set("merk")} placeholder="Honda"/></Field>
            <Field label="Model"><input style={s.input} value={f.model} onChange={set("model")} placeholder="CB500F"/></Field>
            <Field label="Bouwjaar"><input style={s.input} value={f.bouwjaar} onChange={set("bouwjaar")} placeholder="2022"/></Field>
            <Field label="Kilometerstand"><input style={s.input} value={f.km} onChange={set("km")} placeholder="15000"/></Field>
          </Grid2>
          <ModalFooter onClose={onClose} label="Motor Toevoegen" onClick={()=>{if(f.kenteken&&f.merk){onSave(f);onClose();}}}/>
        </>
      )}
    </Modal>
  );
}

function BandInput({value, onChange}) {
  const parts = (value||"").split("/");
  const [w, setW] = useState(parts[0]||"");
  const [y, setY] = useState(parts[1]||"");
  const handleW = (v) => { setW(v); onChange(v && y ? `${v}/${y}` : ""); };
  const handleY = (v) => { setY(v); onChange(w && v ? `${w}/${v}` : ""); };
  return (
    <div style={{display:"flex",gap:6,alignItems:"center"}}>
      <input style={{...s.input,width:62,padding:"8px 6px",textAlign:"center"}} type="number"
        min="1" max="53" value={w} onChange={e=>handleW(e.target.value)} placeholder="24"/>
      <span style={{color:T.muted,fontSize:13,flexShrink:0}}>/ week</span>
      <input style={{...s.input,width:72,padding:"8px 6px",textAlign:"center"}} type="number"
        min="1990" max="2100" value={y} onChange={e=>handleY(e.target.value)} placeholder="2026"/>
    </div>
  );
}

function BandTag({datum}) {
  if(!datum) return null;
  const jaren = bandLeeftijd(datum);
  const bs = bandStatus(jaren);
  if(!bs) return <span style={{fontSize:11,color:T.muted}}>{datum}</span>;
  return <span style={{fontSize:11,color:bs.kleur,fontWeight:600}}>{bs.icon} {datum} ({bs.label})</span>;
}

function ServiceModal({onSave,onClose,initial}){
  const [f,setF]=useState({
    datum: initial?.datum||TODAY,
    omschrijving: initial?.omschrijving||"",
    km: initial?.km||"",
    voorband_datum: initial?.voorband_datum||"",
    achterband_datum: initial?.achterband_datum||"",
  });
  return(
    <Modal title={initial?"SERVICE BEWERKEN":"SERVICE TOEVOEGEN"} onClose={onClose}>
      <Grid2>
        <Field label="Datum"><input style={s.input} type="date" value={f.datum} onChange={e=>setF(p=>({...p,datum:e.target.value}))}/></Field>
        <Field label="Kilometerstand"><input style={s.input} type="number" value={f.km} onChange={e=>setF(p=>({...p,km:e.target.value}))} placeholder="bijv. 35000"/></Field>
      </Grid2>
      <Field label="Omschrijving">
        <textarea style={{...s.input,height:90,resize:"vertical"}} value={f.omschrijving} onChange={e=>setF(p=>({...p,omschrijving:e.target.value}))} placeholder="Wat is er gedaan?"/>
      </Field>
      <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0 12px"}}/>
      <div style={s.sectionLabel}>Bandendatums (optioneel)</div>
      <div style={{fontSize:11,color:T.muted,marginBottom:10,marginTop:-8}}>Weeknummer / jaar van productie (staat op de zijkant van de band)</div>
      <Grid2>
        <Field label="Voorband"><BandInput value={f.voorband_datum} onChange={v=>setF(p=>({...p,voorband_datum:v}))}/></Field>
        <Field label="Achterband"><BandInput value={f.achterband_datum} onChange={v=>setF(p=>({...p,achterband_datum:v}))}/></Field>
      </Grid2>
      <ModalFooter onClose={onClose} onClick={()=>{if(f.omschrijving){onSave(f);onClose();}}}/>
    </Modal>
  );
}

// ── AutoScout24 advertentie-opties ───────────────────────────────────────────
// Waarden waarmee het invulscript / de browserextensie de juiste keuzes op
// AutoScout kan maken. AutoScout haalt techniek (kW, cc, gewicht, brandstof)
// zelf uit de RDW; deze velden vult AutoScout niet automatisch.
const AS_CARROSSERIE = ["Naked bike","Sport Touring","Sport/Superbike","Touring","Enduro/Offroad","Chopper/Cruiser","Scooter","Bromfiets","Trial","Cross","Quad/ATV","Zijspan","Overig"];
const AS_KLEUREN = ["Zwart","Wit","Zilver","Grijs","Blauw","Rood","Groen","Geel","Oranje","Bruin","Beige","Goud","Paars","Roze"];
const AS_UITRUSTING = ["ABS","Antislipregeling","Boordcomputer","Cruise control","Verwarmde handvatten","Kuip","Windscherm","Topkoffer","Zijkoffers","Middenbok","Valbeugel","LED-verlichting","USB-aansluiting","Navigatie","Alarm","Startonderbreker","Handkappen"];

// Extra's die je bij het verkopen van een motor kunt aanbieden. De echte lijst staat in
// instellingen.verkoop_extras (aan te passen in Instellingen); dit is alleen de terugval.
const DEFAULT_VERKOOP_EXTRAS = ["Afleverpakket","Garantiepakket","Slot","Navigatiesysteem","Telefoonhouder","Verwarmde handvatten","GPS-tracker"];
// Wat de koper erbij nam, als één regel: "Slot, Telefoonhouder · Overig: topkoffer"
const verkoopExtrasTekst = (ve) => [
  (ve?.extras||[]).join(", "),
  ve?.overig ? `Overig: ${ve.overig}` : "",
].filter(Boolean).join(" · ");

// Voorraadformulier: welke extra's bied je bij verkoop aan? Opgeslagen wordt wat NIET
// wordt aangeboden (voorraad.extras_niet_aanbieden), zodat een extra die later aan de lijst
// wordt toegevoegd bij bestaande motoren gewoon wordt aangeboden.
function ExtrasAanbiedenVeld({extras=[], f, setF}){
  const niet=Array.isArray(f.extras_niet_aanbieden)?f.extras_niet_aanbieden:[];
  const toggle=(naam)=>setF(p=>{
    const cur=Array.isArray(p.extras_niet_aanbieden)?p.extras_niet_aanbieden:[];
    return {...p,extras_niet_aanbieden:cur.includes(naam)?cur.filter(x=>x!==naam):[...cur,naam]};
  });
  return(
    <>
      <div style={s.sectionLabel}>Extra's aanbieden bij verkoop</div>
      {extras.length===0?(
        <div style={{fontSize:12,color:T.muted,marginBottom:12}}>Nog geen extra's ingesteld. Voeg ze toe bij Instellingen → Extra's bij verkoop.</div>
      ):(
        <>
          <div style={{fontSize:11,color:T.muted,marginTop:-8,marginBottom:10}}>Vink uit wat deze motor al heeft (bijv. een telefoonhouder): dat wordt bij verkoop dan niet aangeboden.</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))",gap:"2px 12px",marginBottom:12}}>
            {extras.map(naam=>(
              <label key={naam} style={{display:"flex",alignItems:"center",gap:8,padding:"6px 0",cursor:"pointer",userSelect:"none",fontSize:13}}>
                <input type="checkbox" checked={!niet.includes(naam)} onChange={()=>toggle(naam)} style={{accentColor:T.accent,width:15,height:15,flexShrink:0}}/>
                <span style={{color:niet.includes(naam)?T.muted:T.text}}>{naam}</span>
              </label>
            ))}
          </div>
        </>
      )}
    </>
  );
}

// Gedeelde advertentievelden voor het toevoeg- én wijzig-formulier van een
// voorraadmotor. Werkt op { kleur, carrosserietype, uitvoering, uitrusting[], beschrijving }.
function AdvertentieVelden({f,setF}){
  const set=k=>e=>setF(p=>({...p,[k]:e.target.value}));
  const uit=Array.isArray(f.uitrusting)?f.uitrusting:[];
  const toggleUit=(item)=>setF(p=>{const cur=Array.isArray(p.uitrusting)?p.uitrusting:[];return {...p,uitrusting:cur.includes(item)?cur.filter(x=>x!==item):[...cur,item]};});
  return(
    <>
      <Grid2>
        <Field label="Kleur">
          <select style={s.input} value={f.kleur||""} onChange={set("kleur")}>
            <option value="">— Kies kleur —</option>
            {AS_KLEUREN.map(k=><option key={k} value={k}>{k}</option>)}
          </select>
        </Field>
        <Field label="Carrosserietype">
          <select style={s.input} value={f.carrosserietype||""} onChange={set("carrosserietype")}>
            <option value="">— Kies type —</option>
            {AS_CARROSSERIE.map(k=><option key={k} value={k}>{k}</option>)}
          </select>
        </Field>
      </Grid2>
      <Field label="Uitvoering (optioneel)">
        <input style={s.input} value={f.uitvoering||""} onChange={set("uitvoering")} placeholder="bijv. CBF 600 SA"/>
      </Field>
      <Field label="Uitrusting (voor de advertentie)">
        <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
          {AS_UITRUSTING.map(item=>{
            const sel=uit.includes(item);
            return(
              <button type="button" key={item} onClick={()=>toggleUit(item)}
                style={{padding:"5px 11px",borderRadius:20,border:`1px solid ${sel?T.accent:T.border}`,background:sel?`${T.accent}20`:"transparent",color:sel?T.accent:T.muted,cursor:"pointer",fontSize:12,fontFamily:"Barlow, sans-serif",fontWeight:sel?600:400}}>
                {item}
              </button>
            );
          })}
        </div>
      </Field>
      <Field label="Verkoopbeschrijving">
        <textarea style={{...s.input,height:90,resize:"vertical",fontFamily:"Barlow, sans-serif"}} value={f.beschrijving||""} onChange={set("beschrijving")}
          placeholder="Korte wervende tekst: staat, bijzonderheden, accessoires, onderhoud…"/>
      </Field>
    </>
  );
}

function VoorraadModal({onSave,onClose,verkoopExtras=[]}){
  const [kenteken,setKenteken]=useState("");
  const [f,setF]=useState({merk:"",model:"",bouwjaar:"",km:"",km_eenheid:"km",prijs:"",inkoopprijs:"",datum_in:TODAY,chassis_nummer:"",interne_opmerking:"",voorband_datum:"",achterband_datum:"",voorband_maat:"",achterband_maat:"",op_website:true,onderdelen_link:"",kleur:"",carrosserietype:"",uitvoering:"",uitrusting:[],beschrijving:"",extras_niet_aanbieden:[]});
  const [rdwStatus,setRdwStatus]=useState(null);
  const [fotoItems,setFotoItems]=useState([]); // [{preview,file}]
  const [dragFotoIdx,setDragFotoIdx]=useState(null);
  const [uploadStatus,setUploadStatus]=useState(null);
  const set=k=>e=>setF(p=>({...p,[k]:e.target.value}));
  // Blob-URL's opruimen bij sluiten van de modal (memory leak) — via ref, anders stale closure
  const fotoItemsRef=useRef(fotoItems); fotoItemsRef.current=fotoItems;
  useEffect(()=>()=>{fotoItemsRef.current.forEach(it=>it.preview&&URL.revokeObjectURL(it.preview));},[]);

  const normKenteken = k => k.replace(/-/g,"").toUpperCase();

  const haalRDWOp = async () => {
    const ken = normKenteken(kenteken);
    if(!ken) return;
    setRdwStatus("laden");
    try {
      const res = await fetch(`https://opendata.rdw.nl/resource/m9d7-ebf2.json?kenteken=${ken}`);
      const data = await res.json();
      if(!data||data.length===0){ setRdwStatus("niet_gevonden"); return; }
      const v = data[0];
      setF(p=>({...p,
        merk: v.merk ? v.merk.charAt(0)+v.merk.slice(1).toLowerCase() : "",
        model: v.handelsbenaming || "",
        bouwjaar: v.datum_eerste_toelating ? v.datum_eerste_toelating.substring(0,4) : "",
      }));
      setRdwStatus("gevonden");
    } catch{ setRdwStatus("fout"); }
  };

  // Direct bij het kiezen verkleinen (zie lib/foto.js): opslaan uploadt alleen nog
  const voegFotosToe = async (e) => {
    const files = Array.from(e.target.files||[]);
    e.target.value = "";
    if(!files.length) return;
    setUploadStatus("verwerken");
    const {klaar, fouten} = await verkleinFotos(files);
    setFotoItems(p=>[...p,...klaar.map(file=>({preview:URL.createObjectURL(file),file}))]);
    setUploadStatus(fouten.length ? "fout: "+fouten.join(" · ") : null);
  };

  const verwijderFoto = (i) => {
    URL.revokeObjectURL(fotoItems[i].preview);
    setFotoItems(p=>p.filter((_,j)=>j!==i));
  };

  const dropFoto = (toIdx) => {
    if(dragFotoIdx===null||dragFotoIdx===toIdx) return;
    setFotoItems(p=>{const a=[...p];const [it]=a.splice(dragFotoIdx,1);a.splice(toIdx,0,it);return a;});
    setDragFotoIdx(null);
  };

  const opslaan = async () => {
    const ken = normKenteken(kenteken);
    if(!ken||!f.merk||uploadStatus==="verwerken"||uploadStatus==="laden") return;
    setUploadStatus("laden");
    try {
      const urls = await Promise.all(fotoItems.map(it=>uploadFoto(it.file)));
      onSave({...f, kenteken:ken, fotos:urls});
      onClose();
    } catch(e){
      setUploadStatus("fout: "+e.message);
    }
  };

  const kentekenGeformateerd = normKenteken(kenteken);

  return(
    <Modal title="MOTOR TOEVOEGEN — VOORRAAD" onClose={onClose}>
      {/* Stap 1 */}
      <div style={s.sectionLabel}>Stap 1 — Kenteken opzoeken via RDW</div>
      <div style={{display:"flex",gap:8,marginBottom:6}}>
        <input style={{...s.input,flex:1,fontFamily:"Barlow Condensed, sans-serif",fontWeight:700,fontSize:16,letterSpacing:2,textTransform:"uppercase"}}
          value={kenteken} onChange={e=>setKenteken(e.target.value)}
          placeholder="AB-123-C" onKeyDown={e=>e.key==="Enter"&&haalRDWOp()}/>
        <button style={{...s.btn,flexShrink:0}} onClick={haalRDWOp} disabled={rdwStatus==="laden"}>
          {rdwStatus==="laden"?"Laden...":"Ophalen →"}
        </button>
      </div>
      {rdwStatus==="niet_gevonden"&&<div style={{fontSize:12,color:T.red,marginBottom:10}}>⚠ Kenteken niet gevonden — vul handmatig in.</div>}
      {rdwStatus==="fout"&&<div style={{fontSize:12,color:T.red,marginBottom:10}}>⚠ Verbinding mislukt — vul handmatig in.</div>}
      {rdwStatus==="gevonden"&&<div style={{fontSize:12,color:T.green,marginBottom:10}}>✓ Gegevens opgehaald uit RDW.</div>}

      {/* Stap 2 */}
      <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0"}}/>
      <div style={s.sectionLabel}>Stap 2 — Gegevens controleren / aanvullen</div>
      <Grid2>
        <Field label="Merk"><input style={s.input} value={f.merk} onChange={set("merk")} placeholder="Honda"/></Field>
        <Field label="Model"><input style={s.input} value={f.model} onChange={set("model")} placeholder="CB500F"/></Field>
        <Field label="Bouwjaar"><input style={s.input} value={f.bouwjaar} onChange={set("bouwjaar")} placeholder="2022"/></Field>
        <KmVeld f={f} setF={setF}/>
        <Field label="Vraagprijs (€)"><input style={s.input} value={f.prijs} onChange={set("prijs")} placeholder="8500"/></Field>
        <Field label="Inkoopprijs (€) — alleen voor jou"><input style={s.input} value={f.inkoopprijs} onChange={set("inkoopprijs")} placeholder="6500"/></Field>
        <Field label="Datum binnenkomst"><input style={s.input} type="date" value={f.datum_in} onChange={set("datum_in")}/></Field>
      </Grid2>
      <Field label="Chassisnummer (optioneel)"><input style={{...s.input,fontFamily:"Barlow Condensed, sans-serif",letterSpacing:1}} value={f.chassis_nummer} onChange={set("chassis_nummer")} placeholder="WB10309C4ZP123456"/></Field>
      <InterneOpmerkingVeld value={f.interne_opmerking} onChange={set("interne_opmerking")}/>
      <label style={{display:"flex",alignItems:"center",gap:10,padding:"10px 0",cursor:"pointer",userSelect:"none"}}>
        <input type="checkbox" checked={f.op_website} onChange={e=>setF(p=>({...p,op_website:e.target.checked}))} style={{accentColor:T.accent,width:15,height:15,flexShrink:0}}/>
        <span style={{fontSize:13,fontWeight:500}}>Ook op website plaatsen</span>
        {!f.op_website&&<span style={{fontSize:11,background:"#f59e0b20",color:"#b45309",border:"1px solid #f59e0b40",padding:"2px 8px",borderRadius:10}}>Verborgen voor klanten</span>}
      </label>

      {/* Stap 2b: advertentiegegevens (AutoScout / website) */}
      <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0"}}/>
      <div style={s.sectionLabel}>Advertentiegegevens (voor AutoScout / website)</div>
      <AdvertentieVelden f={f} setF={setF}/>

      <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0"}}/>
      <ExtrasAanbiedenVeld extras={verkoopExtras} f={f} setF={setF}/>

      {/* Stap 3: bandendatums */}
      <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0"}}/>
      <div style={s.sectionLabel}>Stap 3 — Bandendatums (optioneel)</div>
      <div style={{fontSize:11,color:T.muted,marginBottom:12,marginTop:-8}}>Productieweek / jaar (staat op de zijkant van de band)</div>
      <Grid2>
        <Field label="Voorband"><BandInput value={f.voorband_datum} onChange={v=>setF(p=>({...p,voorband_datum:v}))}/></Field>
        <Field label="Achterband"><BandInput value={f.achterband_datum} onChange={v=>setF(p=>({...p,achterband_datum:v}))}/></Field>
      </Grid2>
      <Grid2>
        <Field label="Maat voorband"><input style={s.input} value={f.voorband_maat} onChange={set("voorband_maat")} placeholder="120/70 ZR17"/></Field>
        <Field label="Maat achterband"><input style={s.input} value={f.achterband_maat} onChange={set("achterband_maat")} placeholder="180/55 ZR17"/></Field>
      </Grid2>
      <Field label="Onderdelen bestellen — directe link (optioneel)">
        <input style={s.input} value={f.onderdelen_link} onChange={set("onderdelen_link")} placeholder={f.merk?onderdelenZoekLink(f.merk,f.model):"https://mike2.larsson.nl/..."}/>
      </Field>

      {/* Stap 4: foto's */}
      <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0"}}/>
      <div style={s.sectionLabel}>Stap 4 — Foto's (optioneel)</div>
      <label style={{display:"flex",alignItems:"center",gap:10,padding:"10px 14px",border:`1px dashed ${T.border}`,borderRadius:4,cursor:"pointer",marginBottom:12}}>
        <span style={{fontSize:22}}>📷</span>
        <div>
          <div style={{fontSize:13,color:T.text,fontWeight:500}}>Foto's toevoegen</div>
          <div style={{fontSize:11,color:T.muted}}>Meerdere tegelijk mogelijk · worden automatisch verkleind</div>
        </div>
        <input type="file" accept="image/*" multiple style={{display:"none"}} onChange={voegFotosToe}/>
      </label>
      {fotoItems.length>0&&(
        <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:12}}>
          {fotoItems.map((it,i)=>(
            <div key={i} draggable
              onDragStart={()=>setDragFotoIdx(i)}
              onDragOver={e=>e.preventDefault()}
              onDrop={()=>dropFoto(i)}
              onDragEnd={()=>setDragFotoIdx(null)}
              style={{position:"relative",flexShrink:0,opacity:dragFotoIdx===i?0.4:1,cursor:"grab"}}>
              <img src={it.preview} alt="" style={{width:80,height:80,objectFit:"cover",borderRadius:4,border:`1px solid ${dragFotoIdx===i?T.accent:T.border}`}}/>
              <button onClick={()=>verwijderFoto(i)} style={{position:"absolute",top:-6,right:-6,width:18,height:18,borderRadius:"50%",background:T.red,color:"#fff",border:"none",cursor:"pointer",fontSize:10,display:"flex",alignItems:"center",justifyContent:"center",padding:0}}>✕</button>
            </div>
          ))}
        </div>
      )}
      {uploadStatus==="verwerken"&&<div style={{fontSize:12,color:T.accent,marginBottom:10}}>⏳ Foto's verkleinen…</div>}
      {uploadStatus==="laden"&&<div style={{fontSize:12,color:T.accent,marginBottom:10}}>⬆ Foto's uploaden…</div>}
      {uploadStatus&&uploadStatus.startsWith("fout")&&<div style={{fontSize:12,color:T.red,marginBottom:10}}>⚠ {uploadStatus}</div>}

      <ModalFooter onClose={onClose} label={uploadStatus==="laden"||uploadStatus==="verwerken"?"Bezig…":"Toevoegen aan voorraad"}
        onClick={opslaan}/>
    </Modal>
  );
}

function VoorraadEditModal({motor, onSave, onClose, verkoopExtras=[]}){
  const [f,setF]=useState({
    merk:motor.merk||"", model:motor.model||"", bouwjaar:motor.bouwjaar||"",
    km:motor.km?vanKm(motor.km,motor.km_eenheid):"", km_eenheid:motor.km_eenheid==="mijl"?"mijl":"km",
    prijs:motor.prijs||"", inkoopprijs:motor.inkoopprijs??"", datum_in:motor.datum_in||TODAY,
    chassis_nummer:motor.chassis_nummer||"", interne_opmerking:motor.interne_opmerking||"",
    voorband_datum:motor.voorband_datum||"", achterband_datum:motor.achterband_datum||"",
    voorband_maat:motor.voorband_maat||"", achterband_maat:motor.achterband_maat||"",
    onderdelen_link:motor.onderdelen_link||"",
    kleur:motor.kleur||"", carrosserietype:motor.carrosserietype||"", uitvoering:motor.uitvoering||"",
    uitrusting:Array.isArray(motor.uitrusting)?motor.uitrusting:[], beschrijving:motor.beschrijving||"",
    extras_niet_aanbieden:Array.isArray(motor.extras_niet_aanbieden)?motor.extras_niet_aanbieden:[],
  });
  const set=k=>e=>setF(p=>({...p,[k]:e.target.value}));
  // Unified foto list: {type:"bestaand",url} | {type:"nieuw",preview,file}
  const [allFotos,setAllFotos]=useState(
    (Array.isArray(motor.fotos)?motor.fotos:[]).map(url=>({type:"bestaand",url}))
  );
  const [dragFotoIdx,setDragFotoIdx]=useState(null);
  const [uploadStatus,setUploadStatus]=useState(null);
  // Blob-URL's opruimen bij sluiten (memory leak) — via ref, anders stale closure
  const allFotosRef=useRef(allFotos); allFotosRef.current=allFotos;
  useEffect(()=>()=>{allFotosRef.current.forEach(it=>it.type==="nieuw"&&it.preview&&URL.revokeObjectURL(it.preview));},[]);

  const voegFotosToe=async(e)=>{
    const files=Array.from(e.target.files||[]);
    e.target.value="";
    if(!files.length) return;
    setUploadStatus("verwerken");
    const {klaar, fouten}=await verkleinFotos(files);
    setAllFotos(p=>[...p,...klaar.map(fi=>({type:"nieuw",preview:URL.createObjectURL(fi),file:fi}))]);
    setUploadStatus(fouten.length?"fout: "+fouten.join(" · "):null);
  };
  const verwijderFoto=(i)=>{
    const it=allFotos[i];
    if(it.type==="nieuw") URL.revokeObjectURL(it.preview);
    setAllFotos(p=>p.filter((_,j)=>j!==i));
  };
  const dropFoto=(toIdx)=>{
    if(dragFotoIdx===null||dragFotoIdx===toIdx) return;
    setAllFotos(p=>{const a=[...p];const [it]=a.splice(dragFotoIdx,1);a.splice(toIdx,0,it);return a;});
    setDragFotoIdx(null);
  };
  const opslaan=async()=>{
    if(!f.merk||uploadStatus==="verwerken"||uploadStatus==="laden") return;
    setUploadStatus("laden");
    try{
      const uploadedUrls=await Promise.all(
        allFotos.map(it=>it.type==="bestaand"?Promise.resolve(it.url):uploadFoto(it.file))
      );
      const verwijderdeUrls=(motor.fotos||[]).filter(u=>!allFotos.some(it=>it.type==="bestaand"&&it.url===u));
      onSave(motor.id, f, uploadedUrls, [], verwijderdeUrls);
      onClose();
    }catch(e){ setUploadStatus("fout: "+e.message); }
  };

  return(
    <Modal title="MOTOR WIJZIGEN" onClose={onClose}>
      <Grid2>
        <Field label="Merk *"><input style={s.input} value={f.merk} onChange={set("merk")} placeholder="Honda"/></Field>
        <Field label="Model"><input style={s.input} value={f.model} onChange={set("model")} placeholder="CB500F"/></Field>
        <Field label="Bouwjaar"><input style={s.input} value={f.bouwjaar} onChange={set("bouwjaar")} placeholder="2022"/></Field>
        <KmVeld f={f} setF={setF}/>
        <Field label="Vraagprijs (€)"><input style={s.input} value={f.prijs} onChange={set("prijs")} placeholder="8500"/></Field>
        <Field label="Inkoopprijs (€) — alleen voor jou"><input style={s.input} value={f.inkoopprijs} onChange={set("inkoopprijs")} placeholder="6500"/></Field>
        <Field label="Datum binnenkomst"><input style={s.input} type="date" value={f.datum_in} onChange={set("datum_in")}/></Field>
      </Grid2>
      <Field label="Chassisnummer">
        <input style={{...s.input,fontFamily:"Barlow Condensed, sans-serif",letterSpacing:1}} value={f.chassis_nummer} onChange={set("chassis_nummer")} placeholder="WB10309C4ZP123456"/>
      </Field>
      <InterneOpmerkingVeld value={f.interne_opmerking} onChange={set("interne_opmerking")}/>
      <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0 12px"}}/>
      <div style={s.sectionLabel}>Advertentiegegevens (voor AutoScout / website)</div>
      <AdvertentieVelden f={f} setF={setF}/>
      <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0 12px"}}/>
      <ExtrasAanbiedenVeld extras={verkoopExtras} f={f} setF={setF}/>
      <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0 12px"}}/>
      <div style={s.sectionLabel}>Bandendatums</div>
      <Grid2>
        <Field label="Voorband"><BandInput value={f.voorband_datum} onChange={v=>setF(p=>({...p,voorband_datum:v}))}/></Field>
        <Field label="Achterband"><BandInput value={f.achterband_datum} onChange={v=>setF(p=>({...p,achterband_datum:v}))}/></Field>
      </Grid2>
      <Grid2>
        <Field label="Maat voorband"><input style={s.input} value={f.voorband_maat} onChange={set("voorband_maat")} placeholder="120/70 ZR17"/></Field>
        <Field label="Maat achterband"><input style={s.input} value={f.achterband_maat} onChange={set("achterband_maat")} placeholder="180/55 ZR17"/></Field>
      </Grid2>
      <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0 12px"}}/>
      <div style={s.sectionLabel}>Onderdelen bestellen</div>
      <Field label="Directe link naar leverancier (optioneel)">
        <input style={s.input} value={f.onderdelen_link} onChange={set("onderdelen_link")} placeholder={onderdelenZoekLink(f.merk,f.model)}/>
      </Field>
      <div style={{fontSize:11,color:T.muted,marginTop:-8,marginBottom:12}}>Zonder link wordt automatisch gezocht op merk en model.</div>
      <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0 12px"}}/>
      <div style={s.sectionLabel}>Foto's</div>
      {allFotos.length>0&&(
        <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:12}}>
          {allFotos.map((it,i)=>{
            const src=it.type==="bestaand"?clImg(it.url,200):it.preview;
            return(
              <div key={i} draggable
                onDragStart={()=>setDragFotoIdx(i)}
                onDragOver={e=>e.preventDefault()}
                onDrop={()=>dropFoto(i)}
                onDragEnd={()=>setDragFotoIdx(null)}
                style={{position:"relative",flexShrink:0,opacity:dragFotoIdx===i?0.4:1,cursor:"grab"}}>
                <img src={src} alt="" style={{width:80,height:80,objectFit:"cover",borderRadius:4,border:`1px ${it.type==="nieuw"?"dashed":"solid"} ${dragFotoIdx===i?T.accent:it.type==="nieuw"?T.accent:T.border}`}}/>
                <button onClick={()=>verwijderFoto(i)}
                  style={{position:"absolute",top:-6,right:-6,width:18,height:18,borderRadius:"50%",background:T.red,color:"#fff",border:"none",cursor:"pointer",fontSize:10,display:"flex",alignItems:"center",justifyContent:"center",padding:0}}>✕</button>
              </div>
            );
          })}
        </div>
      )}
      {allFotos.length>0&&<div style={{fontSize:11,color:T.muted,marginBottom:8}}>Sleep foto's om de volgorde te wijzigen</div>}
      <label style={{display:"flex",alignItems:"center",gap:10,padding:"10px 14px",border:`1px dashed ${T.border}`,borderRadius:4,cursor:"pointer",marginBottom:12}}>
        <span style={{fontSize:20}}>📷</span>
        <div style={{fontSize:13,color:T.muted}}>Foto's toevoegen</div>
        <input type="file" accept="image/*" multiple style={{display:"none"}} onChange={voegFotosToe}/>
      </label>
      {uploadStatus==="verwerken"&&<div style={{fontSize:12,color:T.accent,marginBottom:10}}>⏳ Foto's verkleinen…</div>}
      {uploadStatus==="laden"&&<div style={{fontSize:12,color:T.accent,marginBottom:10}}>⬆ Uploaden…</div>}
      {uploadStatus&&uploadStatus.startsWith("fout")&&<div style={{fontSize:12,color:T.red,marginBottom:10}}>⚠ {uploadStatus}</div>}
      <ModalFooter onClose={onClose} label={uploadStatus==="laden"||uploadStatus==="verwerken"?"Bezig…":"Opslaan"} onClick={opslaan}/>
    </Modal>
  );
}

const SOORT_DUUR = {
  "Kleine beurt":2,"Grote beurt":3,"Jaarlijkse inspectie":1,"Olie- en filterwissel":1,"Cardan olie verversen":1,"Winterklaar maken":1,
  "Voorband vervangen":1,"Achterband vervangen":1,"Beide banden vervangen":2,"Ketting en tandwielen vervangen":2,"Vering aanpassen of vervangen":2,
  "Remmen vervangen/controleren":1,"Remvloeistof vervangen":1,
  "Diagnose bij storingen":1,"Elektrische problemen oplossen":2,"Accu vervangen":1,
  "Schade inspectie":1,"Schade rapport":2,"Schadeherstel":3,"Verzekeringsschade opnemen":1,"Aankoopkeuring":1,"Rijklaar maken":2,"Taxatie of technische inspectie":1,
  "Accessoires monteren":1,"Motor afstellen of synchroniseren":2,"Anders":1,
};
const SOORT_GROEPEN = [
  {label:"Onderhoud",items:["Kleine beurt","Grote beurt","Jaarlijkse inspectie","Olie- en filterwissel","Cardan olie verversen","Winterklaar maken"]},
  {label:"Banden & Aandrijving",items:["Voorband vervangen","Achterband vervangen","Beide banden vervangen","Ketting en tandwielen vervangen","Vering aanpassen of vervangen"]},
  {label:"Remmen & Hydraulica",items:["Remmen vervangen/controleren","Remvloeistof vervangen"]},
  {label:"Elektrisch & Diagnose",items:["Diagnose bij storingen","Elektrische problemen oplossen","Accu vervangen"]},
  {label:"Schade & Keuring",items:["Schade inspectie","Schade rapport","Schadeherstel","Verzekeringsschade opnemen","Aankoopkeuring","Rijklaar maken","Taxatie of technische inspectie"]},
  {label:"Overig",items:["Accessoires monteren","Motor afstellen of synchroniseren","Anders"]},
];
const DEFAULT_AFSPRAAK_SOORTEN = [
  {label:"Onderhoud",items:[{naam:"Kleine beurt",duur:2},{naam:"Grote beurt",duur:3},{naam:"Jaarlijkse inspectie",duur:1},{naam:"Olie- en filterwissel",duur:1},{naam:"Cardan olie verversen",duur:1},{naam:"Winterklaar maken",duur:1}]},
  {label:"Banden & Aandrijving",items:[{naam:"Voorband vervangen",duur:1},{naam:"Achterband vervangen",duur:1},{naam:"Beide banden vervangen",duur:2},{naam:"Ketting en tandwielen vervangen",duur:2},{naam:"Vering aanpassen of vervangen",duur:2}]},
  {label:"Remmen & Hydraulica",items:[{naam:"Remmen vervangen/controleren",duur:1},{naam:"Remvloeistof vervangen",duur:1}]},
  {label:"Elektrisch & Diagnose",items:[{naam:"Diagnose bij storingen",duur:1},{naam:"Elektrische problemen oplossen",duur:2},{naam:"Accu vervangen",duur:1}]},
  {label:"Schade & Keuring",items:[{naam:"Schade inspectie",duur:1},{naam:"Schade rapport",duur:2},{naam:"Schadeherstel",duur:3},{naam:"Verzekeringsschade opnemen",duur:1},{naam:"Aankoopkeuring",duur:1},{naam:"Rijklaar maken",duur:2},{naam:"Taxatie of technische inspectie",duur:1}]},
  {label:"Overig",items:[{naam:"Accessoires monteren",duur:1},{naam:"Motor afstellen of synchroniseren",duur:2},{naam:"Anders",duur:1}]},
  {label:"Intern",intern:true,items:[{naam:"Administratie",duur:1},{naam:"Schoonmaken / dweilen",duur:1},{naam:"Vergadering",duur:1},{naam:"Overig intern",duur:1}]},
];
const makeDuurMap = (groepen) => Object.fromEntries((groepen||[]).flatMap(g=>(g.items||[]).map(i=>[i.naam,i.duur||1])));

function AfspraakModal({afspraken,klanten,voorraad=[],onSave,onClose,geslotenDagen=[],openingstijden=null,afspraakSoorten=[],klussen=[],medewerkers=[],afspraakCategorieen=[],onAddKlus=async()=>null,initialModus="bestaand",initialInternMotorId="",initialInternMotorType="voorraad",initialInternKlantId="",initialInternKlantNaam="",initialSelKlantId="",initialMotorId="",initialDatum=TODAY,initialKlusId="",initialFaseNaam="",initialOmschrijving="",initialOpmerking="",initialMeerdaagse=false,initialCategorie="",initialDuur="",initialVrijeTijd=false,titel="AFSPRAAK INPLANNEN",infoBanner=null,klantVergrendeld=false}){
  // initialVrijeTijd: vrije tijdstip-keuze (06:00–23:00, ook tussen volle dagdelen
  // door) — bedoeld voor korte afhaal/aflever-afspraken die "even tussendoor" kunnen.
  const vrijeTijd=initialVrijeTijd;
  const DAGMAP_AM=["zo","ma","di","wo","do","vr","za"];
  const isDatumGesloten=(datum)=>{
    if(!datum) return false;
    if(geslotenDagen.includes(datum)) return true;
    if(openingstijden){const dow=new Date(datum).getDay();return openingstijden[DAGMAP_AM[dow]]?.gesloten===true;}
    return false;
  };

  const [modus,setModus]=useState(initialModus); // "bestaand" | "nieuw" | "intern"
  // Bestaande klant
  const [zoek,setZoek]=useState(()=>(initialSelKlantId&&(klanten||[]).find(k=>k.id===initialSelKlantId)?.naam)||"");
  const [selKlantId,setSelKlantId]=useState(initialSelKlantId||null);
  // Interne afspraak
  const [internBeschrijving,setInternBeschrijving]=useState(initialOmschrijving);
  const [internKlusId]=useState(initialKlusId);
  const [internFaseNaam]=useState(initialFaseNaam);
  const [internMotorId,setInternMotorId]=useState(initialInternMotorId);
  const [internMotorType]=useState(initialInternMotorType); // "voorraad" | "klant"
  const [internKlantId]=useState(initialInternKlantId);
  const [internKlantNaam]=useState(initialInternKlantNaam);
  const [gekozenFaseKey,setGekozenFaseKey]=useState("");
  // Meerdaagse afspraak (nieuwe klus starten vanuit dit formulier)
  const [meerdaagse,setMeerdaagse]=useState(initialMeerdaagse);
  const [klusTitel,setKlusTitel]=useState("");
  const [klusGeschatteUren,setKlusGeschatteUren]=useState("");
  const [klusFases,setKlusFases]=useState([""]);
  const [klusFaseData,setKlusFaseData]=useState({}); // {faseIndex: {datum,duur,tijd}}
  const [klusBezig,setKlusBezig]=useState(false);
  const allDaySlots=Array.from({length:35},(_,i)=>minToTime(360+i*30)); // 06:00–23:00
  // Medewerkers, categorie, herhalen
  const [gekozenMedewerkers,setGekozenMedewerkers]=useState(new Set());
  const toggleMedewerker=(naam)=>setGekozenMedewerkers(prev=>{const n=new Set(prev);n.has(naam)?n.delete(naam):n.add(naam);return n;});
  const [gekozenCategorie,setGekozenCategorie]=useState(initialCategorie||"");
  const [herhalen,setHerhalen]=useState(false);
  const [herhaalAantal,setHerhaalAantal]=useState(4);
  // Nieuwe klant
  const [nw,setNw]=useState({naam:"",telefoon:"",email:""});
  const [toevoegenAanBestand,setToevoegenAanBestand]=useState(false);
  const [adres,setAdres]=useState({adres:"",postcode:"",woonplaats:""});
  // Gemeenschappelijk
  const [soorten,setSoorten]=useState(new Set());
  const [openGroepen,setOpenGroepen]=useState(new Set());
  const toggleGroep=(label)=>setOpenGroepen(prev=>{const n=new Set(prev);n.has(label)?n.delete(label):n.add(label);return n;});
  const groepen=afspraakSoorten.length?afspraakSoorten:DEFAULT_AFSPRAAK_SOORTEN;
  const duurMap=makeDuurMap(groepen);
  const toggleSoort=(opt)=>{
    setSoorten(prev=>{
      const next=new Set(prev);
      if(next.has(opt))next.delete(opt);else next.add(opt);
      const totaal=Math.min(Math.max([...next].reduce((s,o)=>s+(duurMap[o]||1),0),1),8);
      setF(p=>{
        if(modus==="intern"||vrijeTijd) return {...p,duur:String(totaal)};
        const nieuweSlots=getSlots(afspraken.filter(a=>a.type!=="proefrit"),p.datum,totaal);
        return {...p,duur:String(totaal),tijd:nieuweSlots.includes(p.tijd)?p.tijd:""};
      });
      return next;
    });
  };
  const [f,setF]=useState({motor:initialMotorId||"",datum:initialDatum,duur:initialDuur||"1",omschrijving:initialOpmerking,tijd:""});
  const set=k=>e=>setF(p=>({...p,[k]:e.target.value,...(k==="datum"?{tijd:""}:{})}));

  const selectedKlant=selKlantId?klanten.find(k=>k.id===selKlantId):null;
  const datumGesloten=isDatumGesloten(f.datum);
  const serviceSlots=f.datum&&f.duur&&!datumGesloten?getSlots(afspraken.filter(a=>a.type!=="proefrit"),f.datum,parseInt(f.duur)):[];
  const gefilterd=zoek.trim().length>0?klanten.filter(k=>(k.naam||"").toLowerCase().includes(zoek.toLowerCase())):[];

  // Actieve motor: intern-modus gebruikt internMotorId/Type, bestaand-modus de geselecteerde klantmotor
  const actieveMotorId=modus==="intern"?internMotorId:modus==="bestaand"?(f.motor||null):null;
  const actieveMotorType=modus==="intern"?internMotorType:"klant";
  const openFasesVoorMotor=!internKlusId&&actieveMotorId
    ? (klussen||[]).filter(k=>k.status==="open"&&(actieveMotorType==="voorraad"?k.voorraad_motor_id===actieveMotorId:k.motor_id===actieveMotorId)).flatMap(k=>(k.fases||[]).filter(f=>f.status==="bezig").map(f=>({klus:k,fase:f})))
    : [];
  const meerdaagseActief=(modus==="intern"||modus==="bestaand")&&meerdaagse&&!internKlusId&&openFasesVoorMotor.length===0&&!!actieveMotorId;
  const klusVeldenOk=!meerdaagseActief||(klusTitel.trim()&&klusFases.some(fa=>fa.trim()));
  const modusOk=modus==="intern"?klusVeldenOk:modus==="bestaand"?(!!selKlantId&&klusVeldenOk):!!(nw.naam&&nw.telefoon);
  const kanOpslaan=f.tijd&&(modus==="intern"||!datumGesloten)&&modusOk;

  const slaOp=async()=>{
    if(!kanOpslaan||klusBezig) return;
    const [gekozenKlusId,gekozenFase]=gekozenFaseKey?gekozenFaseKey.split("|"):[null,null];
    let effKlusId=internKlusId||gekozenKlusId||null;
    let effFaseNaam=internFaseNaam||gekozenFase||null;
    let nieuweKlus=null;
    if(meerdaagseActief){
      setKlusBezig(true);
      const motorRef=modus==="intern"
        ?(internMotorType==="voorraad"?{voorraad_motor_id:internMotorId}:{motor_id:internMotorId})
        :{motor_id:actieveMotorId};
      // Lege fase-regels wegfilteren mét hun geplande datum, zodat fase↔datum gekoppeld blijft
      const gevuldeFases=klusFases.map((naam,idx)=>({naam:naam.trim(),data:klusFaseData[idx]})).filter(fa=>fa.naam);
      nieuweKlus=await onAddKlus(motorRef,klusTitel.trim(),klusGeschatteUren,gevuldeFases.map(fa=>fa.naam));
      setKlusBezig(false);
      if(nieuweKlus){
        nieuweKlus._faseData=gevuldeFases.map(fa=>fa.data);
        effKlusId=nieuweKlus.id;
        effFaseNaam=(nieuweKlus.fases||[])[0]?.naam||null;
      }
    }
    const extra={
      medewerker_namen:[...gekozenMedewerkers],
      categorie:gekozenCategorie||null,
      herhalen,
      herhaalAantal:herhalen?(parseInt(herhaalAantal)||1):1,
    };
    if(modus==="intern"){
      onSave({...extra,type:"intern",klant:internKlantNaam||internBeschrijving||"Intern",naam:internBeschrijving||"Intern",datum:f.datum,duur:parseInt(f.duur),tijd:f.tijd,soort:[...soorten].join(", ")||null,omschrijving:f.omschrijving,motor:internMotorType==="voorraad"?(internMotorId||""):"",motor_id:internMotorType==="klant"?(internMotorId||null):null,klant_id:internMotorType==="klant"?(internKlantId||null):null,klus_id:effKlusId,fase_naam:effFaseNaam});
    } else if(modus==="bestaand"){
      onSave({...extra,type:"service",klant:selectedKlant.naam,klant_id:selKlantId,motor:f.motor,datum:f.datum,duur:parseInt(f.duur),tijd:f.tijd,soort:[...soorten].join(", "),omschrijving:f.omschrijving,klus_id:effKlusId,fase_naam:effFaseNaam});
    } else {
      const nieuweKlantData=toevoegenAanBestand?{naam:nw.naam,email:nw.email,telefoon:nw.telefoon,...adres}:null;
      onSave({...extra,type:"service",klant:nw.naam,telefoon:nw.telefoon,email:nw.email,datum:f.datum,duur:parseInt(f.duur),tijd:f.tijd,soort:[...soorten].join(", "),omschrijving:f.omschrijving,nieuweKlant:nieuweKlantData});
    }
    // Vervolgfases waar meteen al een datum voor gekozen is
    if(nieuweKlus){
      (nieuweKlus.fases||[]).forEach((fase,i)=>{
        if(i===0) return;
        const data=(nieuweKlus._faseData||[])[i];
        if(!data?.datum||!data?.tijd) return;
        const basis={medewerker_namen:[...gekozenMedewerkers],categorie:gekozenCategorie||null,klus_id:nieuweKlus.id,fase_naam:fase.naam,datum:data.datum,duur:parseInt(data.duur)||1,tijd:data.tijd};
        if(modus==="intern"){
          onSave({...basis,type:"intern",klant:internKlantNaam||internBeschrijving||"Intern",naam:internBeschrijving||"Intern",motor:internMotorType==="voorraad"?(internMotorId||""):"",motor_id:internMotorType==="klant"?(internMotorId||null):null,klant_id:internMotorType==="klant"?(internKlantId||null):null});
        } else {
          onSave({...basis,type:"service",klant:selectedKlant.naam,klant_id:selKlantId,motor:f.motor});
        }
      });
    }
    onClose();
  };

  return(
    <Modal title={titel} onClose={onClose}>
      {infoBanner&&(
        <div style={{background:`${T.accent}12`,border:`1px solid ${T.accent}35`,borderRadius:5,padding:"9px 12px",marginBottom:14,fontSize:13,color:T.text,lineHeight:1.5}}>
          {infoBanner}
        </div>
      )}
      {/* Klant modus toggle */}
      {!internKlusId&&!klantVergrendeld&&(
        <div style={{display:"flex",marginBottom:16,background:T.surf2,borderRadius:6,padding:3}}>
          {[["bestaand","Bestaande klant"],["nieuw","Nieuwe klant"],["intern","🔒 Intern"]].map(([id,lbl])=>(
            <button key={id} onClick={()=>{setModus(id);setSelKlantId(null);setZoek("");}}
              style={{flex:1,padding:"8px",background:modus===id?(id==="intern"?T.muted:T.accent):"transparent",color:modus===id?"#fff":T.muted,border:"none",borderRadius:4,fontSize:id==="intern"?11:13,fontWeight:modus===id?600:400,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>
              {lbl}
            </button>
          ))}
        </div>
      )}

      {modus==="bestaand"&&(
        <>
          {!klantVergrendeld&&(
          <Field label="Zoek klant op naam">
            <input style={s.input} value={zoek}
              onChange={e=>{setZoek(e.target.value);if(selKlantId)setSelKlantId(null);}}
              placeholder="Typ naam..."/>
          </Field>
          )}
          {!klantVergrendeld&&zoek.trim().length>0&&(
            <div style={{border:`1px solid ${T.border}`,borderRadius:4,maxHeight:160,overflowY:"auto",marginBottom:14,marginTop:-10}}>
              {gefilterd.length===0?(
                <div style={{padding:"10px 12px",fontSize:13,color:T.muted}}>Geen klant gevonden</div>
              ):gefilterd.map(k=>(
                <div key={k.id} onClick={()=>{setSelKlantId(k.id);setZoek(k.naam);}}
                  style={{padding:"9px 12px",cursor:"pointer",background:selKlantId===k.id?`${T.accent}15`:"transparent",borderBottom:`1px solid ${T.border}`,fontSize:13}}>
                  <div style={{fontWeight:selKlantId===k.id?600:400}}>{k.naam}</div>
                  {k.telefoon&&<div style={{fontSize:11,color:T.muted,marginTop:1}}>{k.telefoon}</div>}
                </div>
              ))}
            </div>
          )}
          {selectedKlant&&(
            <div style={{padding:"9px 12px",background:T.surf2,borderRadius:4,marginBottom:14,fontSize:12,display:"flex",gap:16,flexWrap:"wrap"}}>
              {selectedKlant.email&&<span style={{color:T.muted}}>{selectedKlant.email}</span>}
              {selectedKlant.telefoon&&<a href={`tel:${selectedKlant.telefoon}`} style={{color:T.accent,textDecoration:"none",fontWeight:500}}>{selectedKlant.telefoon}</a>}
            </div>
          )}
          {selectedKlant&&selectedKlant.motoren.length>0&&(
            <Field label="Motor">
              <select style={s.input} value={f.motor} onChange={e=>{setF(p=>({...p,motor:e.target.value}));setGekozenFaseKey("");setMeerdaagse(false);}}>
                <option value="">— Selecteer motor —</option>
                {selectedKlant.motoren.map(m=><option key={m.id} value={m.id}>{m.kenteken} — {m.merk} {m.model}</option>)}
              </select>
            </Field>
          )}
        </>
      )}
      {modus==="nieuw"&&(
        <>
          <Grid2>
            <Field label="Naam *">
              <input style={s.input} value={nw.naam} onChange={e=>setNw(p=>({...p,naam:e.target.value}))} placeholder="Voor- en achternaam"/>
            </Field>
            <Field label="Telefoonnummer *">
              <input style={s.input} type="tel" value={nw.telefoon} onChange={e=>setNw(p=>({...p,telefoon:e.target.value}))} placeholder="06-12345678"/>
            </Field>
          </Grid2>
          <Field label="E-mailadres (optioneel)">
            <input style={s.input} type="email" value={nw.email} onChange={e=>setNw(p=>({...p,email:e.target.value}))} placeholder="naam@email.nl"/>
          </Field>
          <div style={{marginBottom:14}}>
            <label style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer",padding:"10px 12px",background:T.surf2,borderRadius:4}}>
              <input type="checkbox" checked={toevoegenAanBestand} onChange={e=>setToevoegenAanBestand(e.target.checked)} style={{accentColor:T.accent,width:16,height:16,flexShrink:0}}/>
              <div>
                <div style={{fontSize:13,fontWeight:500,color:T.text}}>Toevoegen aan klantenbestand</div>
                <div style={{fontSize:11,color:T.muted}}>Klant wordt opgeslagen voor toekomstige afspraken</div>
              </div>
            </label>
          </div>
          {toevoegenAanBestand&&(
            <div style={{padding:"12px 14px",border:`1px solid ${T.border}`,borderRadius:4,marginBottom:14}}>
              <div style={{fontSize:11,color:T.muted,marginBottom:10,letterSpacing:0.5,textTransform:"uppercase"}}>Adresgegevens (optioneel)</div>
              <Field label="Straat + huisnummer">
                <input style={s.input} value={adres.adres} onChange={e=>setAdres(p=>({...p,adres:e.target.value}))} placeholder="Straat 123"/>
              </Field>
              <Grid2>
                <Field label="Postcode">
                  <input style={s.input} value={adres.postcode} onChange={e=>setAdres(p=>({...p,postcode:e.target.value}))} placeholder="1234AB"/>
                </Field>
                <Field label="Woonplaats">
                  <input style={s.input} value={adres.woonplaats} onChange={e=>setAdres(p=>({...p,woonplaats:e.target.value}))} placeholder="Stad/dorp"/>
                </Field>
              </Grid2>
            </div>
          )}
        </>
      )}

      {modus==="intern"&&(
        <>
          {internKlusId&&(
            <div style={{background:`${T.accent}15`,border:`1px solid ${T.accent}40`,borderRadius:5,padding:"8px 12px",marginBottom:14,fontSize:13,color:T.accent,display:"flex",alignItems:"center",gap:6}}>
              🛠 Sessie voor klus "{internBeschrijving}"
            </div>
          )}
          <Field label="Omschrijving (intern)">
            <input style={s.input} value={internBeschrijving} onChange={e=>setInternBeschrijving(e.target.value)} placeholder="bijv. Vergadering, schoonmaak, administratie..."/>
          </Field>
          {internMotorType==="voorraad"&&!internKlusId&&voorraad.filter(m=>!m.verkocht_op).length>0&&(
            <Field label="Motor koppelen (optioneel)">
              <select style={s.input} value={internMotorId} onChange={e=>{setInternMotorId(e.target.value);setGekozenFaseKey("");setMeerdaagse(false);}}>
                <option value="">— Geen motor —</option>
                {voorraad.filter(m=>!m.verkocht_op).map(m=><option key={m.id} value={m.id}>{m.merk} {m.model} — {m.kenteken}</option>)}
              </select>
            </Field>
          )}
        </>
      )}

      {(modus==="intern"||modus==="bestaand")&&!internKlusId&&openFasesVoorMotor.length>0&&(
        <Field label="Koppelen aan klus-fase (optioneel)">
          <select style={s.input} value={gekozenFaseKey} onChange={e=>setGekozenFaseKey(e.target.value)}>
            <option value="">— Geen klus —</option>
            {openFasesVoorMotor.map(({klus,fase})=>(
              <option key={`${klus.id}|${fase.naam}`} value={`${klus.id}|${fase.naam}`}>{klus.titel} — {fase.naam}</option>
            ))}
          </select>
        </Field>
      )}
      {(modus==="intern"||modus==="bestaand")&&!internKlusId&&openFasesVoorMotor.length===0&&actieveMotorId&&(
        <div style={{marginBottom:14}}>
          <label style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer",userSelect:"none"}}>
            <input type="checkbox" checked={meerdaagse} onChange={e=>setMeerdaagse(e.target.checked)} style={{accentColor:T.accent,width:15,height:15,flexShrink:0}}/>
            <span style={{fontSize:13,fontWeight:500}}>🛠 Meerdaagse klus (in fases, met klant-akkoord per fase)</span>
          </label>
          {meerdaagse&&(
            <div style={{marginTop:12,padding:"12px 14px",border:`1px solid ${T.border}`,borderRadius:6}}>
              <div style={{fontSize:12,color:T.muted,marginBottom:12}}>
                Werk dat in fases wordt uitgevoerd. Hieronder plan je meteen de eerste sessie in, en optioneel ook alvast de volgende.
              </div>
              <Field label="Titel van de klus"><input style={s.input} value={klusTitel} onChange={e=>setKlusTitel(e.target.value)} placeholder="bijv. Reviseren na lange stilstand"/></Field>
              <Field label="Geschatte totale uren (optioneel)"><input style={s.input} type="number" value={klusGeschatteUren} onChange={e=>setKlusGeschatteUren(e.target.value)} placeholder="8"/></Field>
              <div style={s.label}>Fases</div>
              {klusFases.map((fa,i)=>(
                <div key={i} style={{marginBottom:10}}>
                  <div style={{display:"flex",gap:6}}>
                    <input style={{...s.input,flex:1}} value={fa} placeholder={i===0?"Fase 1 — datum/tijd hieronder in het formulier":`bijv. Fase ${i+1}`}
                      onChange={e=>setKlusFases(p=>p.map((x,j)=>j===i?e.target.value:x))}/>
                    {klusFases.length>1&&(
                      <button onClick={()=>{setKlusFases(p=>p.filter((_,j)=>j!==i));setKlusFaseData(p=>{const n={...p};delete n[i];return n;});}} style={{background:"none",border:"none",color:T.red,fontSize:16,cursor:"pointer",padding:"0 8px"}}>✕</button>
                    )}
                  </div>
                  {i>0&&fa.trim()&&(
                    <FaseDatumMiniPicker waarde={klusFaseData[i]} onChange={v=>setKlusFaseData(p=>({...p,[i]:v}))}
                      geslotenDagen={geslotenDagen} openingstijden={openingstijden} afspraken={afspraken}/>
                  )}
                </div>
              ))}
              <button onClick={()=>setKlusFases(p=>[...p,""])} style={{background:"none",border:"none",color:T.accent,fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif",padding:0}}>+ Fase toevoegen</button>
            </div>
          )}
        </div>
      )}

      <Grid2>
        <Field label="Datum"><input style={s.input} type="date" value={f.datum} onChange={set("datum")}/></Field>
        <Field label="Duur (uur)">
          <select style={s.input} value={f.duur} onChange={e=>setF(p=>({...p,duur:e.target.value,tijd:""}))}>
            {[1,2,3,4,5,6,7,8].map(h=><option key={h}>{h}</option>)}
          </select>
        </Field>
      </Grid2>
      {f.datum&&(datumGesloten&&modus!=="intern"?(
        <div style={{padding:"10px 12px",background:`${T.red}15`,border:`1px solid ${T.red}40`,borderRadius:4,color:T.red,fontSize:13,marginBottom:14}}>
          ⚠ Gesloten op {fmtDate(f.datum)} — kies een andere dag
        </div>
      ):(
        <Field label={(modus==="intern"||vrijeTijd)?`Tijdstip — ${fmtDate(f.datum)} (ook tussendoor mogelijk)`:`Beschikbare tijden — ${fmtDate(f.datum)} — ${f.duur}u blok`}>
          {modus!=="intern"&&!vrijeTijd&&serviceSlots.length===0?(
            <div style={{padding:"10px 12px",background:T.surf2,borderRadius:4,color:T.red,fontSize:13}}>
              ⚠ Geen vrij blok beschikbaar op deze dag
            </div>
          ):(
            <div style={{display:"flex",flexWrap:"wrap",gap:7}}>
              {((modus==="intern"||vrijeTijd)?allDaySlots:serviceSlots).map(t=>(
                <button key={t} onClick={()=>setF(p=>({...p,tijd:t}))}
                  style={{padding:"7px 13px",borderRadius:4,border:`1px solid ${f.tijd===t?(modus==="intern"?T.muted:T.accent):T.border}`,background:f.tijd===t?(modus==="intern"?`${T.muted}25`:`${T.accent}25`):"transparent",color:f.tijd===t?(modus==="intern"?T.text:T.accent):T.muted,cursor:"pointer",fontSize:13,fontFamily:"Barlow, sans-serif"}}>
                  {t}
                </button>
              ))}
            </div>
          )}
        </Field>
      ))}
      <Field label="Soort afspraak (meerdere mogelijk)">
        <div style={{fontSize:11,color:T.muted,marginBottom:8,fontStyle:"italic"}}>Tijden zijn schattingen en kunnen in werkelijkheid afwijken.</div>
        <div style={{display:"flex",flexDirection:"column",gap:5}}>
          {groepen.map(g=>{
            const open=openGroepen.has(g.label);
            const geselecteerd=(g.items||[]).filter(item=>soorten.has(item.naam));
            const heeftSel=geselecteerd.length>0;
            return(
              <div key={g.label} style={{border:`1px solid ${heeftSel?T.accent:T.border}`,borderRadius:6,overflow:"hidden"}}>
                <button onClick={()=>toggleGroep(g.label)}
                  style={{width:"100%",display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 12px",background:heeftSel?`${T.accent}10`:T.surf2,border:"none",cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>
                  <div style={{display:"flex",alignItems:"center",gap:8}}>
                    <span style={{fontSize:13,fontWeight:heeftSel?600:400,color:heeftSel?T.accent:T.text}}>{g.label}</span>
                    {g.intern&&<span style={{...s.badge(T.muted),fontSize:9,marginLeft:2}}>Intern</span>}
                    {heeftSel&&<span style={{...s.badge(T.accent),fontSize:10}}>{geselecteerd.length} geselecteerd</span>}
                  </div>
                  <span style={{fontSize:11,color:T.muted,display:"inline-block",transform:open?"rotate(180deg)":"none",transition:"transform 0.15s"}}>{open?"▲":"▼"}</span>
                </button>
                {open&&(
                  <div style={{padding:"10px 12px",display:"flex",flexWrap:"wrap",gap:5,borderTop:`1px solid ${T.border}`,background:T.surf}}>
                    {(g.items||[]).map(item=>{
                      const sel=soorten.has(item.naam);
                      return(
                        <button key={item.naam} onClick={()=>toggleSoort(item.naam)}
                          style={{padding:"6px 12px",borderRadius:4,border:`1px solid ${sel?T.accent:T.border}`,background:sel?`${T.accent}20`:"transparent",color:sel?T.accent:T.text,cursor:"pointer",fontSize:12,fontFamily:"Barlow, sans-serif",fontWeight:sel?600:400,transition:"all 0.1s"}}>
                          {item.naam}{item.duur>1?` · ${item.duur}u`:" · 1u"}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {soorten.size>0&&(
          <div style={{marginTop:10,fontSize:12,color:T.accent,fontWeight:600,padding:"8px 10px",background:`${T.accent}10`,borderRadius:4}}>
            Geschatte totale duur: {Math.min([...soorten].reduce((s,o)=>s+(duurMap[o]||1),0),8)}u
            <span style={{fontWeight:400,color:T.muted}}> (max. 8u per dag)</span>
          </div>
        )}
      </Field>
      <Field label="Opmerkingen">
        <textarea style={{...s.input,height:70,resize:"vertical"}} value={f.omschrijving} onChange={e=>setF(p=>({...p,omschrijving:e.target.value}))} placeholder="Aanvullende opmerkingen..."/>
      </Field>
      {medewerkers.length>0&&(
        <Field label="Medewerker(s) (optioneel)">
          <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
            {medewerkers.map(naam=>{
              const sel=gekozenMedewerkers.has(naam);
              return(
                <button key={naam} type="button" onClick={()=>toggleMedewerker(naam)}
                  style={{padding:"6px 12px",borderRadius:4,border:`1px solid ${sel?T.accent:T.border}`,background:sel?`${T.accent}20`:"transparent",color:sel?T.accent:T.text,cursor:"pointer",fontSize:12,fontFamily:"Barlow, sans-serif",fontWeight:sel?600:400}}>
                  {naam}
                </button>
              );
            })}
          </div>
        </Field>
      )}
      {afspraakCategorieen.length>0&&(
        <Field label="Kleurcategorie (optioneel)">
          <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
            <button type="button" onClick={()=>setGekozenCategorie("")}
              style={{padding:"6px 12px",borderRadius:20,border:`1px solid ${!gekozenCategorie?T.accent:T.border}`,background:!gekozenCategorie?`${T.accent}20`:"transparent",color:!gekozenCategorie?T.accent:T.muted,cursor:"pointer",fontSize:12,fontFamily:"Barlow, sans-serif"}}>
              Geen
            </button>
            {afspraakCategorieen.map(c=>{
              const sel=gekozenCategorie===c.naam;
              return(
                <button key={c.naam} type="button" onClick={()=>setGekozenCategorie(c.naam)}
                  style={{display:"flex",alignItems:"center",gap:6,padding:"6px 12px",borderRadius:20,border:`1px solid ${sel?c.kleur:T.border}`,background:sel?`${c.kleur}25`:"transparent",color:sel?c.kleur:T.text,cursor:"pointer",fontSize:12,fontFamily:"Barlow, sans-serif",fontWeight:sel?600:400}}>
                  <span style={{width:9,height:9,borderRadius:"50%",background:c.kleur,flexShrink:0}}/>
                  {c.naam}
                </button>
              );
            })}
          </div>
        </Field>
      )}
      {!internKlusId&&(
        <Field label="Herhalen">
          <label style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer",userSelect:"none",marginBottom:herhalen?8:0}}>
            <input type="checkbox" checked={herhalen} onChange={e=>setHerhalen(e.target.checked)} style={{accentColor:T.accent,width:15,height:15,flexShrink:0}}/>
            <span style={{fontSize:13}}>Elke week herhalen</span>
          </label>
          {herhalen&&(
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:12,color:T.muted}}>Aantal weken (incl. deze):</span>
              <input type="number" min="2" max="52" style={{...s.input,width:70,padding:"6px 8px",fontSize:12}} value={herhaalAantal} onChange={e=>setHerhaalAantal(e.target.value)}/>
            </div>
          )}
        </Field>
      )}
      {!f.tijd&&<div style={{fontSize:12,color:T.muted,textAlign:"center",marginTop:4}}>Selecteer eerst een tijdstip hierboven</div>}
      <ModalFooter onClose={onClose} label={klusBezig?"Bezig…":"Inplannen"} onClick={slaOp} disabled={!kanOpslaan||klusBezig}/>
    </Modal>
  );
}

function FaseDatumMiniPicker({waarde, onChange, geslotenDagen=[], openingstijden=null, afspraken=[]}){
  const [open,setOpen]=useState(!!waarde);
  const DAGMAP_FM=["zo","ma","di","wo","do","vr","za"];
  const isGesloten=(d)=>{
    if(!d) return false;
    if(geslotenDagen.includes(d)) return true;
    if(openingstijden){const dow=new Date(d).getDay();return openingstijden[DAGMAP_FM[dow]]?.gesloten===true;}
    return false;
  };
  const datum=waarde?.datum||"";
  const duur=waarde?.duur||"1";
  const gesloten=isGesloten(datum);
  const slots=datum&&!gesloten?getSlots(afspraken.filter(a=>a.type!=="proefrit"),datum,parseInt(duur)):[];

  if(!open){
    return <button onClick={()=>setOpen(true)} style={{background:"none",border:"none",color:T.accent,fontSize:11,cursor:"pointer",fontFamily:"Barlow, sans-serif",padding:0,marginTop:4}}>+ Datum vast inplannen (optioneel)</button>;
  }
  return(
    <div style={{marginTop:6,padding:"8px 10px",background:T.surf2,borderRadius:4}}>
      <div style={{display:"flex",gap:6,marginBottom:6}}>
        <input type="date" style={{...s.input,flex:1,padding:"5px 8px",fontSize:12}} value={datum}
          onChange={e=>onChange({datum:e.target.value,duur,tijd:""})}/>
        <select style={{...s.input,width:56,padding:"5px 6px",fontSize:12}} value={duur} onChange={e=>onChange({datum,duur:e.target.value,tijd:""})}>
          {[1,2,3,4,5,6,7,8].map(h=><option key={h}>{h}</option>)}
        </select>
        <button onClick={()=>{onChange(null);setOpen(false);}} style={{background:"none",border:"none",color:T.red,fontSize:14,cursor:"pointer",padding:"0 6px"}}>✕</button>
      </div>
      {datum&&gesloten&&(
        <div style={{fontSize:11,color:T.red}}>⚠ Gesloten op deze dag — kies een andere datum</div>
      )}
      {datum&&!gesloten&&slots.length===0&&(
        <div style={{fontSize:11,color:T.red}}>⚠ Geen vrij blok beschikbaar op deze dag</div>
      )}
      {datum&&!gesloten&&slots.length>0&&(
        <div style={{display:"flex",flexWrap:"wrap",gap:5}}>
          {slots.map(t=>(
            <button key={t} onClick={()=>onChange({datum,duur,tijd:t})}
              style={{padding:"4px 9px",borderRadius:4,border:`1px solid ${waarde?.tijd===t?T.accent:T.border}`,background:waarde?.tijd===t?`${T.accent}25`:"transparent",color:waarde?.tijd===t?T.accent:T.muted,cursor:"pointer",fontSize:11,fontFamily:"Barlow, sans-serif"}}>
              {t}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function KlusFaseRij({klus, fase, afspraken, onSessieToevoegen, onRondFaseAf, onHeropenFase, onHernoemFase, onVerwijderFase}){
  const [hernoemen,setHernoemen]=useState(false);
  const [naam,setNaam]=useState(fase.naam);
  const [afronden,setAfronden]=useState(false);
  const [notitie,setNotitie]=useState("");
  const sessies=(afspraken||[]).filter(a=>a.klus_id===klus.id&&a.fase_naam===fase.naam).sort((a,b)=>(a.datum||"").localeCompare(b.datum||"")||(a.tijd||"").localeCompare(b.tijd||""));
  const afgewerkt=sessies.filter(a=>a.status==="afgewerkt").reduce((s,a)=>s+(parseInt(a.duur)||0),0);
  const gepland=sessies.filter(a=>a.status!=="afgewerkt"&&a.status!=="geannuleerd").reduce((s,a)=>s+(parseInt(a.duur)||0),0);
  const kanVerwijderen=sessies.length===0;

  return(
    <div style={{borderTop:`1px solid ${T.border}`,padding:"12px 0"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,marginBottom:6}}>
        {hernoemen?(
          <div style={{display:"flex",gap:6,flex:1}}>
            <input autoFocus style={{...s.input,padding:"5px 8px",fontSize:13,flex:1}} value={naam} onChange={e=>setNaam(e.target.value)}
              onKeyDown={e=>{if(e.key==="Enter"&&naam.trim()){onHernoemFase(fase.naam,naam.trim());setHernoemen(false);}}}/>
            <button style={{...s.btn,padding:"5px 10px",fontSize:12}} onClick={()=>{if(naam.trim()){onHernoemFase(fase.naam,naam.trim());setHernoemen(false);}}}>OK</button>
            <button style={{...s.btnGhost,padding:"5px 10px",fontSize:12}} onClick={()=>{setNaam(fase.naam);setHernoemen(false);}}>Annuleer</button>
          </div>
        ):(
          <div style={{display:"flex",alignItems:"center",gap:8,flex:1,minWidth:0}}>
            <span style={{fontWeight:600,fontSize:13}}>{fase.naam}</span>
            {fase.status==="klaar"?<span style={{...s.badge(T.green),fontSize:9}}>✓ Klaar</span>:<span style={{...s.badge(T.accent),fontSize:9}}>Bezig</span>}
            <button onClick={()=>setHernoemen(true)} style={{background:"none",border:"none",color:T.muted,fontSize:11,cursor:"pointer",fontFamily:"Barlow, sans-serif",textDecoration:"underline",padding:0}}>hernoemen</button>
          </div>
        )}
      </div>
      <div style={{fontSize:11,color:T.muted,marginBottom:8}}>
        {afgewerkt}u afgewerkt{gepland>0?`, ${gepland}u gepland`:""}
      </div>
      {sessies.length>0&&(
        <div style={{marginBottom:8}}>
          {sessies.map(a=>(
            <div key={a.id} style={{display:"flex",gap:8,alignItems:"center",padding:"4px 0",fontSize:11}}>
              <span style={{...s.badge(a.status==="afgewerkt"?T.green:a.status==="geannuleerd"?T.red:T.muted),fontSize:9,flexShrink:0}}>
                {a.status==="afgewerkt"?"✓":a.status==="geannuleerd"?"geannuleerd":"gepland"}
              </span>
              <span style={{color:T.text}}>{a.datum}{a.tijd?` · ${a.tijd}`:""}</span>
              <span style={{color:T.muted}}>· {a.duur}u</span>
            </div>
          ))}
        </div>
      )}
      {fase.status==="klaar"?(
        <div style={{fontSize:11,color:T.muted,display:"flex",flexDirection:"column",gap:2}}>
          <span>✓ Klant akkoord op {fase.klant_akkoord_op}{fase.notitie?` — ${fase.notitie}`:""}</span>
          <button onClick={()=>onHeropenFase(fase.naam)} style={{background:"none",border:"none",color:T.accent,fontSize:11,cursor:"pointer",fontFamily:"Barlow, sans-serif",textDecoration:"underline",padding:0,alignSelf:"flex-start"}}>heropenen</button>
        </div>
      ):afronden?(
        <div style={{display:"flex",flexDirection:"column",gap:6}}>
          <input style={{...s.input,padding:"6px 9px",fontSize:12}} value={notitie} onChange={e=>setNotitie(e.target.value)} placeholder="Notitie (bijv. klant gebeld, akkoord voor volgende fase)"/>
          <div style={{display:"flex",gap:8}}>
            <button style={{...s.btn,padding:"6px 12px",fontSize:12}} onClick={()=>{onRondFaseAf(fase.naam,notitie);setAfronden(false);setNotitie("");}}>Bevestig — klant akkoord</button>
            <button style={{...s.btnGhost,padding:"6px 12px",fontSize:12}} onClick={()=>setAfronden(false)}>Annuleer</button>
          </div>
        </div>
      ):(
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          <button style={{...s.btn,padding:"6px 12px",fontSize:12}} onClick={()=>onSessieToevoegen(fase.naam)}>+ Sessie inplannen</button>
          <button style={{...s.btnGhost,padding:"6px 12px",fontSize:12}} onClick={()=>setAfronden(true)}>✓ Fase afronden</button>
          {kanVerwijderen&&<button onClick={()=>onVerwijderFase(fase.naam)} style={{background:"none",border:"none",color:T.red,fontSize:11,cursor:"pointer",fontFamily:"Barlow, sans-serif",padding:"6px 4px"}}>Verwijderen</button>}
        </div>
      )}
    </div>
  );
}

function KlusOverzicht({klus, afspraken, confirmDelete, onSessieToevoegen, onRondAf, onHeropen, onDeleteKlus, onVraagVerwijderen, onAnnuleerVerwijderen, onVoegFaseToe, onHernoemFase, onVerwijderFase, onRondFaseAf, onHeropenFase}){
  const [nieuweFase,setNieuweFase]=useState("");
  const fases=klus.fases||[];
  const totAfgewerkt=(afspraken||[]).filter(a=>a.klus_id===klus.id&&a.status==="afgewerkt").reduce((s,a)=>s+(parseInt(a.duur)||0),0);
  const totGepland=(afspraken||[]).filter(a=>a.klus_id===klus.id&&a.status!=="afgewerkt"&&a.status!=="geannuleerd").reduce((s,a)=>s+(parseInt(a.duur)||0),0);

  const voegFaseToe=()=>{
    if(!nieuweFase.trim()) return;
    onVoegFaseToe(nieuweFase.trim());
    setNieuweFase("");
  };

  return(
    <div style={{border:`1px solid ${T.border}`,borderRadius:6,padding:14,marginBottom:14}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10,marginBottom:6}}>
        <div style={{fontWeight:700,fontSize:15}}>{klus.titel}</div>
        {klus.status==="afgerond"?<span style={{...s.badge(T.green),fontSize:10}}>Afgerond</span>:<span style={{...s.badge(T.accent),fontSize:10}}>Bezig</span>}
      </div>
      <div style={{fontSize:12,color:T.muted,marginBottom:4}}>
        Totaal: {totAfgewerkt}u afgewerkt{totGepland>0?`, ${totGepland}u gepland`:""}{klus.geschatte_uren?` van geschat ${klus.geschatte_uren}u`:""}
      </div>
      {fases.map(f=>(
        <KlusFaseRij key={f.naam} klus={klus} fase={f} afspraken={afspraken}
          onSessieToevoegen={faseNaam=>onSessieToevoegen(klus,faseNaam)}
          onRondFaseAf={(faseNaam,notitie)=>onRondFaseAf(klus.id,faseNaam,notitie)}
          onHeropenFase={faseNaam=>onHeropenFase(klus.id,faseNaam)}
          onHernoemFase={(oudeNaam,nieuweNaam)=>onHernoemFase(klus.id,oudeNaam,nieuweNaam)}
          onVerwijderFase={faseNaam=>onVerwijderFase(klus.id,faseNaam)}/>
      ))}
      {klus.status==="open"&&(
        <div style={{display:"flex",gap:6,padding:"12px 0 4px",borderTop:fases.length?`1px solid ${T.border}`:"none",marginTop:fases.length?4:0}}>
          <input style={{...s.input,flex:1,padding:"6px 9px",fontSize:12}} value={nieuweFase} onChange={e=>setNieuweFase(e.target.value)}
            onKeyDown={e=>e.key==="Enter"&&voegFaseToe()} placeholder="Nieuwe fase toevoegen (bijv. Remmen)"/>
          <button style={{...s.btn,padding:"6px 12px",fontSize:12}} onClick={voegFaseToe}>+ Fase</button>
        </div>
      )}
      <div style={{borderTop:`1px solid ${T.border}`,margin:"12px 0 10px"}}/>
      {confirmDelete?(
        <div style={{display:"flex",alignItems:"center",gap:8,padding:"9px 11px",background:`${T.red}12`,border:`1px solid ${T.red}40`,borderRadius:4,flexWrap:"wrap"}}>
          <span style={{fontSize:12,flex:1,color:T.text}}>Klus verwijderen? Sessies blijven bestaan als losse interne afspraken.</span>
          <button onClick={()=>onDeleteKlus(klus.id)} style={{background:T.red,color:"#fff",border:"none",borderRadius:3,padding:"5px 12px",fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif",fontWeight:600,whiteSpace:"nowrap"}}>Ja, verwijder</button>
          <button onClick={onAnnuleerVerwijderen} style={{background:"none",border:`1px solid ${T.border}`,color:T.muted,borderRadius:3,padding:"5px 10px",fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif",whiteSpace:"nowrap"}}>Annuleer</button>
        </div>
      ):(
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          {klus.status==="open"&&(
            <button style={{...s.btnGhost,padding:"7px 12px",fontSize:12}} onClick={()=>onRondAf(klus.id)}>✓ Klus volledig afronden</button>
          )}
          {klus.status==="afgerond"&&(
            <button style={{...s.btnGhost,padding:"7px 12px",fontSize:12}} onClick={()=>onHeropen(klus.id)}>Heropenen</button>
          )}
          <button onClick={onVraagVerwijderen} style={{background:"none",border:"none",color:T.red,fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif",padding:"7px 4px"}}>Verwijderen</button>
        </div>
      )}
    </div>
  );
}

function ProefritModal({motor, afspraken, klanten=[], onSave, onClose, geslotenDagen=[], openingstijden=null}){
  const DAGMAP_PM=["zo","ma","di","wo","do","vr","za"];
  const isDatumGesloten=(datum)=>{
    if(!datum) return false;
    if(geslotenDagen.includes(datum)) return true;
    if(openingstijden){const dow=new Date(datum).getDay();return openingstijden[DAGMAP_PM[dow]]?.gesloten===true;}
    return false;
  };
  const [modus,setModus]=useState("nieuw"); // default: nieuw
  const [zoek,setZoek]=useState("");
  const [selKlantId,setSelKlantId]=useState(null);
  const [f,setF]=useState({naam:"",telefoon:"",email:"",datum:TODAY,tijd:"",omschrijving:""});
  const datumGesloten=isDatumGesloten(f.datum);
  const slots=f.datum&&!datumGesloten?getProefritSlots(afspraken,f.datum):[];
  const gefilterd=zoek.trim().length>0?klanten.filter(k=>(k.naam||"").toLowerCase().includes(zoek.toLowerCase())):[];
  const selectedKlant=selKlantId?klanten.find(k=>k.id===selKlantId):null;

  const kiesKlant=(k)=>{
    setSelKlantId(k.id);
    setZoek(k.naam);
    setF(p=>({...p,naam:k.naam,telefoon:k.telefoon||"",email:k.email||""}));
  };

  return(
    <Modal title="PROEFRIT INBOEKEN" onClose={onClose}>
      <div style={{background:`${T.green}15`,border:`1px solid ${T.green}40`,borderRadius:5,padding:"8px 12px",marginBottom:14,fontSize:13,color:T.green}}>
        🏍 {motor.merk} {motor.model} — {motor.kenteken}
      </div>

      {/* Modus toggle */}
      <div style={{display:"flex",marginBottom:14,background:T.surf2,borderRadius:6,padding:3}}>
        {[["nieuw","Nieuwe klant"],["bestaand","Bestaande klant"]].map(([id,lbl])=>(
          <button key={id} onClick={()=>{setModus(id);setSelKlantId(null);setZoek("");if(id==="nieuw")setF(p=>({...p,naam:"",telefoon:"",email:""}));}}
            style={{flex:1,padding:"7px",background:modus===id?T.green:"transparent",color:modus===id?"#fff":T.muted,border:"none",borderRadius:4,fontSize:13,fontWeight:modus===id?600:400,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>
            {lbl}
          </button>
        ))}
      </div>

      {modus==="bestaand"?(
        <>
          <Field label="Zoek klant op naam">
            <input style={s.input} value={zoek} onChange={e=>{setZoek(e.target.value);setSelKlantId(null);}} placeholder="Typ naam..."/>
          </Field>
          {zoek.trim().length>0&&(
            <div style={{border:`1px solid ${T.border}`,borderRadius:4,maxHeight:150,overflowY:"auto",marginBottom:14,marginTop:-10}}>
              {gefilterd.length===0?(
                <div style={{padding:"10px 12px",fontSize:13,color:T.muted}}>Geen klant gevonden</div>
              ):gefilterd.map(k=>(
                <div key={k.id} onClick={()=>kiesKlant(k)}
                  style={{padding:"9px 12px",cursor:"pointer",background:selKlantId===k.id?`${T.green}15`:"transparent",borderBottom:`1px solid ${T.border}`,fontSize:13}}>
                  <div style={{fontWeight:selKlantId===k.id?600:400}}>{k.naam}</div>
                  {k.telefoon&&<div style={{fontSize:11,color:T.muted,marginTop:1}}>{k.telefoon}</div>}
                </div>
              ))}
            </div>
          )}
          {selectedKlant&&(
            <>
              <Grid2>
                <Field label="Telefoonnummer">
                  <input style={{...s.input,background:T.surf}} value={f.telefoon} onChange={e=>setF(p=>({...p,telefoon:e.target.value}))} placeholder="06-12345678" type="tel"/>
                </Field>
                <Field label="E-mailadres">
                  <input style={{...s.input,background:T.surf}} value={f.email} onChange={e=>setF(p=>({...p,email:e.target.value}))} placeholder="naam@email.nl" type="email"/>
                </Field>
              </Grid2>
            </>
          )}
        </>
      ):(
        <>
          <Field label="Naam proefrijder *">
            <input style={s.input} value={f.naam} onChange={e=>setF(p=>({...p,naam:e.target.value}))} placeholder="Voornaam Achternaam"/>
          </Field>
          <Grid2>
            <Field label="Telefoonnummer *">
              <input style={s.input} type="tel" value={f.telefoon} onChange={e=>setF(p=>({...p,telefoon:e.target.value}))} placeholder="06-12345678"/>
            </Field>
            <Field label="E-mailadres (optioneel)">
              <input style={s.input} type="email" value={f.email} onChange={e=>setF(p=>({...p,email:e.target.value}))} placeholder="naam@email.nl"/>
            </Field>
          </Grid2>
        </>
      )}

      <Field label="Datum">
        <input style={s.input} type="date" value={f.datum} onChange={e=>setF(p=>({...p,datum:e.target.value,tijd:""}))}/>
      </Field>
      {f.datum&&(datumGesloten?(
        <div style={{padding:"10px 12px",background:`${T.red}15`,border:`1px solid ${T.red}40`,borderRadius:4,color:T.red,fontSize:13,marginBottom:14}}>
          ⚠ Gesloten op {fmtDate(f.datum)} — kies een andere dag
        </div>
      ):(
        <Field label={`Beschikbare tijden — ${fmtDate(f.datum)}`}>
          {slots.length===0?(
            <div style={{padding:"10px 12px",background:T.surf2,borderRadius:4,color:T.red,fontSize:13}}>⚠ Beide dagdelen zijn al volgeboekt op deze dag</div>
          ):(
            <div style={{display:"flex",flexWrap:"wrap",gap:7}}>
              {slots.map(t=>(
                <button key={t} onClick={()=>setF(p=>({...p,tijd:t}))}
                  style={{padding:"7px 13px",borderRadius:4,border:`1px solid ${f.tijd===t?T.green:T.border}`,background:f.tijd===t?`${T.green}25`:"transparent",color:f.tijd===t?T.green:T.muted,cursor:"pointer",fontSize:13,fontFamily:"Barlow, sans-serif"}}>
                  {t}
                </button>
              ))}
            </div>
          )}
        </Field>
      ))}
      <Field label="Opmerkingen">
        <textarea style={{...s.input,height:70,resize:"vertical"}} value={f.omschrijving} onChange={e=>setF(p=>({...p,omschrijving:e.target.value}))} placeholder="Eventuele opmerkingen"/>
      </Field>
      <ModalFooter onClose={onClose} label="Inplannen"
        onClick={()=>{if(f.naam&&f.telefoon&&f.tijd&&!datumGesloten){onSave({type:"proefrit",naam:f.naam,telefoon:f.telefoon,email:f.email,datum:f.datum,tijd:f.tijd,omschrijving:f.omschrijving,duur:1,voorraad_motor_id:motor.id});onClose();}}}/>
    </Modal>
  );
}

// ── Pages ────────────────────────────────────────────────────────────────────
function Dashboard({klanten,showroom,afspraken,onNav,onEditAfspraak,onDeleteAfspraak,onDeleteAfspraakReeks=()=>{},onAfwerkAfspraak,klussen=[],afspraakCategorieen=[],afspraakSoorten=[],medewerkers=[],onRondKlusAf=()=>{},onHeropenKlus=()=>{},onDeleteKlus=()=>{},onVoegFaseToe=()=>{},onHernoemFase=()=>{},onVerwijderFase=()=>{},onRondFaseAf=()=>{},onHeropenFase=()=>{}}){
  const isMobile=useIsMobile();
  const totalMotoren=klanten.reduce((a,k)=>a+(k.motoren||[]).length,0);
  const aanvragen=afspraken.filter(a=>a.status==="aangevraagd");
  const gepland=afspraken.filter(a=>a.status!=="aangevraagd");
  const vandaag=gepland.filter(a=>a.datum===TODAY);
  const komend=gepland.filter(a=>a.datum>=TODAY).sort((a,b)=>a.datum.localeCompare(b.datum)||(a.tijd||"").localeCompare(b.tijd||"")).slice(0,6);
  const klantAanmeldingen=klanten.filter(k=>k.status==="in_afwachting").length;
  const klantMeldingen=klanten.reduce((a,k)=>a+(k.motoren||[]).reduce((b,m)=>b+(m.service||[]).filter(sv=>sv.klant_invoer&&!sv.gezien_admin).length,0),0);
  const [editAfspraakItem,setEditAfspraakItem]=useState(null);
  const [detailAfspraakId,setDetailAfspraakId]=useState(null);
  const detailAfspraak = detailAfspraakId ? (afspraken||[]).find(a=>a.id===detailAfspraakId)||null : null;
  const [afwerkAfspraakItem,setAfwerkAfspraakItem]=useState(null);

  const getMotorInfo = (motorId) => {
    const motor = klanten.flatMap(k=>k.motoren||[]).find(m=>m.id===motorId);
    if(!motor) return {label:null,km:null,kenteken:null};
    const lastKm = (motor.kmHistory||[]).slice().sort((x,y)=>x.datum.localeCompare(y.datum)).pop()?.km||null;
    return {label:[motor.merk,motor.model].filter(Boolean).join(" ")||null, km:lastKm, kenteken:motor.kenteken||null};
  };

  return(
    <div>
      <div style={{display:"grid",gridTemplateColumns:isMobile?"1fr 1fr":"repeat(4,1fr)",gap:14,marginBottom:22}}>
        {[
          {num:klanten.length,lbl:"Klanten",subs:[
            klantAanmeldingen>0&&{text:`+ ${klantAanmeldingen} aanmelding${klantAanmeldingen>1?"en":""}`,color:T.yellow},
            klantMeldingen>0&&{text:`+ ${klantMeldingen} melding${klantMeldingen>1?"en":""}`,color:T.accent},
          ].filter(Boolean)},
          {num:totalMotoren,lbl:"Motoren",subs:[]},
          {num:showroom.length,lbl:"Voorraad",subs:[]},
          {num:vandaag.length,lbl:"Afspraken vandaag",subs:[aanvragen.length>0&&{text:`+ ${aanvragen.length} aanvra${aanvragen.length>1?"gen":"ag"}`,color:T.yellow}].filter(Boolean)},
        ].map((x,i)=>(
          <div key={i} style={s.statCard}>
            <div style={s.statNum}>{x.num}</div>
            <div style={s.statLabel}>{x.lbl}</div>
            {(x.subs||[]).map((sub,j)=>(
              <div key={j} style={{fontSize:11,color:sub.color,marginTop:4,fontWeight:600}}>{sub.text}</div>
            ))}
          </div>
        ))}
      </div>
      <div style={{display:"grid",gridTemplateColumns:isMobile?"1fr":"1fr 1fr",gap:14}}>
        <div style={s.card}>
          <div style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:700,fontSize:15,letterSpacing:1,marginBottom:14,textTransform:"uppercase",color:T.text}}>
            Vandaag · {fmtDate(TODAY)}
          </div>
          {vandaag.length===0?<div style={{color:T.muted,fontSize:13}}>Geen afspraken vandaag</div>:vandaag.map(a=>{
            const {label,km}=getMotorInfo(a.motor_id);
            return(
              <div key={a.id} onClick={()=>setDetailAfspraakId(a.id)} style={{padding:"10px 0",borderBottom:`1px solid ${T.border}`,display:"flex",gap:12,alignItems:"flex-start",cursor:"pointer"}}>
                <div style={{background:T.accent,color:"#fff",padding:"3px 8px",borderRadius:3,fontSize:12,fontWeight:700,whiteSpace:"nowrap",flexShrink:0}}>{a.tijd}</div>
                <div style={{flex:1}}>
                  <div style={{fontSize:14,fontWeight:500}}>{a.klant}</div>
                  {label&&<div style={{fontSize:12,color:T.accent,marginTop:1}}>{label}{km?` · ${km.toLocaleString("nl-NL")} km`:""}</div>}
                  {a.soort&&<div style={{fontSize:12,color:T.text,fontWeight:500,marginTop:2}}>{a.soort}</div>}
                  <div style={{fontSize:12,color:T.muted,marginTop:1}}>{a.duur}u{(a.opmerking||a.omschrijving)?` · ${a.opmerking||a.omschrijving}`:""}</div>
                </div>
              </div>
            );
          })}
        </div>
        <div style={s.card}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
            <div style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:700,fontSize:15,letterSpacing:1,textTransform:"uppercase"}}>Komende Afspraken</div>
            <button style={s.btn} onClick={()=>onNav("agenda")}>+ Nieuw</button>
          </div>
          {komend.map(a=>{
            const {label,km}=getMotorInfo(a.motor_id);
            return(
              <div key={a.id} onClick={()=>setDetailAfspraakId(a.id)} style={{padding:"10px 0",borderBottom:`1px solid ${T.border}`,cursor:"pointer"}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                  <div style={{flex:1}}>
                    <div style={{fontSize:14,fontWeight:500}}>{a.klant}</div>
                    {label&&<div style={{fontSize:12,color:T.accent,marginTop:1}}>{label}{km?` · ${km.toLocaleString("nl-NL")} km`:""}</div>}
                    {a.soort&&<div style={{fontSize:12,color:T.text,fontWeight:500,marginTop:2}}>{a.soort}</div>}
                    {(a.opmerking||a.omschrijving)&&<div style={{fontSize:12,color:T.muted,marginTop:1}}>{a.opmerking||a.omschrijving}</div>}
                  </div>
                  <div style={{textAlign:"right",flexShrink:0,marginLeft:12}}>
                    <div style={{fontSize:12,color:T.accent}}>{fmtDate(a.datum)}</div>
                    <div style={{fontSize:12,color:T.muted}}>{a.tijd} · {a.duur}u</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {detailAfspraak&&(
        <AfspraakDetailModal
          afspraak={detailAfspraak}
          klanten={klanten}
          voorraad={showroom}
          klussen={klussen}
          afspraken={afspraken}
          afspraakCategorieen={afspraakCategorieen}
          onClose={()=>setDetailAfspraakId(null)}
          onEdit={()=>{setEditAfspraakItem(detailAfspraak);setDetailAfspraakId(null);}}
          onDelete={id=>{onDeleteAfspraak(id);setDetailAfspraakId(null);}}
          onDeleteReeks={a=>{onDeleteAfspraakReeks(a);setDetailAfspraakId(null);}}
          onAfwerken={()=>{setAfwerkAfspraakItem(detailAfspraak);setDetailAfspraakId(null);}}
          onSessieToevoegen={()=>{setDetailAfspraakId(null);onNav("agenda");}}
          onRondKlusAf={onRondKlusAf} onHeropenKlus={onHeropenKlus} onDeleteKlus={onDeleteKlus}
          onVoegFaseToe={onVoegFaseToe} onHernoemFase={onHernoemFase} onVerwijderFase={onVerwijderFase} onRondFaseAf={onRondFaseAf} onHeropenFase={onHeropenFase}/>
      )}
      {editAfspraakItem&&(
        <AfspraakEditModal
          afspraak={editAfspraakItem}
          klanten={klanten}
          voorraad={showroom}
          afspraakSoorten={afspraakSoorten}
          medewerkers={medewerkers}
          afspraakCategorieen={afspraakCategorieen}
          onSave={a=>{onEditAfspraak(a);setEditAfspraakItem(null);}}
          onDelete={id=>{onDeleteAfspraak(id);setEditAfspraakItem(null);}}
          onClose={()=>setEditAfspraakItem(null)}
          onAfwerken={()=>{setAfwerkAfspraakItem(editAfspraakItem);setEditAfspraakItem(null);}}/>
      )}
      {afwerkAfspraakItem&&(
        <AfwerkModal
          afspraak={afwerkAfspraakItem}
          klanten={klanten}
          voorraad={showroom}
          onSave={onAfwerkAfspraak}
          onClose={()=>setAfwerkAfspraakItem(null)}/>
      )}
    </div>
  );
}

function MotorEditModal({motor, onSave, onClose, verkoopExtras=[]}){
  const [f,setF]=useState({
    merk:motor.merk||"", model:motor.model||"", kenteken:motor.kenteken||"",
    bouwjaar:motor.bouwjaar||"", aankoopdatum:motor.aankoopdatum||"",
    voorband_maat:motor.voorband_maat||"", achterband_maat:motor.achterband_maat||"",
    voorband_datum:motor.voorband_datum||"", achterband_datum:motor.achterband_datum||"",
    bijzonderheden:motor.bijzonderheden||"", onderdelen_link:motor.onderdelen_link||"",
    chassis_nummer:motor.chassis_nummer||"",
  });
  const set=k=>e=>setF(p=>({...p,[k]:e.target.value}));
  // Extra's bij aankoop: de lijst uit de instellingen plus wat er eerder is gekozen maar
  // inmiddels niet meer in die lijst staat (dat blijft dan zichtbaar en uit te vinken)
  const [extras,setExtras]=useState(motor.verkoop_extras?.extras||[]);
  const [overig,setOverig]=useState(motor.verkoop_extras?.overig||"");
  const extrasOpties=[...verkoopExtras,...extras.filter(x=>!verkoopExtras.includes(x))];
  const toggleExtra=(naam)=>setExtras(p=>p.includes(naam)?p.filter(x=>x!==naam):[...p,naam]);
  return(
    <Modal title="MOTOR WIJZIGEN" onClose={onClose}>
      <div style={s.sectionLabel}>Algemeen</div>
      <Grid2>
        <Field label="Merk"><input style={s.input} value={f.merk} onChange={set("merk")} placeholder="Honda"/></Field>
        <Field label="Model"><input style={s.input} value={f.model} onChange={set("model")} placeholder="CB500F"/></Field>
        <Field label="Kenteken"><input style={{...s.input,fontFamily:"Barlow Condensed, sans-serif",fontWeight:700,letterSpacing:1,textTransform:"uppercase"}} value={f.kenteken} onChange={set("kenteken")} placeholder="AB-123-C"/></Field>
        <Field label="Bouwjaar"><input style={s.input} value={f.bouwjaar} onChange={set("bouwjaar")} placeholder="2022"/></Field>
      </Grid2>
      <Field label="Aankoopdatum"><input style={s.input} type="date" value={f.aankoopdatum} onChange={set("aankoopdatum")}/></Field>
      <Field label="Chassisnummer (optioneel)"><input style={{...s.input,fontFamily:"Barlow Condensed, sans-serif",letterSpacing:1}} value={f.chassis_nummer} onChange={set("chassis_nummer")} placeholder="WB10309C4ZP123456"/></Field>
      <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0"}}/>
      <div style={s.sectionLabel}>Banden</div>
      <Grid2>
        <Field label="Maat voorband"><input style={s.input} value={f.voorband_maat} onChange={set("voorband_maat")} placeholder="120/70 ZR17"/></Field>
        <Field label="Maat achterband"><input style={s.input} value={f.achterband_maat} onChange={set("achterband_maat")} placeholder="180/55 ZR17"/></Field>
        <Field label="Datum voorband"><BandInput value={f.voorband_datum} onChange={v=>setF(p=>({...p,voorband_datum:v}))}/></Field>
        <Field label="Datum achterband"><BandInput value={f.achterband_datum} onChange={v=>setF(p=>({...p,achterband_datum:v}))}/></Field>
      </Grid2>
      <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0"}}/>
      <div style={s.sectionLabel}>Bijzonderheden</div>
      <textarea style={{...s.input,height:80,resize:"none"}} value={f.bijzonderheden} onChange={set("bijzonderheden")} placeholder="Bijv. originele onderdelen, bekende problemen, modificaties..."/>
      <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0"}}/>
      <div style={s.sectionLabel}>Onderdelen bestellen</div>
      <Field label="Directe link naar leverancier (optioneel)">
        <input style={s.input} value={f.onderdelen_link} onChange={set("onderdelen_link")} placeholder={onderdelenZoekLink(f.merk,f.model)}/>
      </Field>
      <div style={{fontSize:11,color:T.muted,marginTop:-8,marginBottom:12}}>Zonder link wordt automatisch gezocht op merk en model.</div>
      <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0"}}/>
      <div style={s.sectionLabel}>Extra's bij aankoop</div>
      <div style={{fontSize:11,color:T.muted,marginTop:-8,marginBottom:10}}>Alleen zichtbaar voor jou, niet voor de klant.</div>
      {extrasOpties.length>0&&(
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))",gap:"2px 12px",marginBottom:8}}>
          {extrasOpties.map(naam=>(
            <label key={naam} style={{display:"flex",alignItems:"center",gap:8,padding:"6px 0",cursor:"pointer",userSelect:"none",fontSize:13}}>
              <input type="checkbox" checked={extras.includes(naam)} onChange={()=>toggleExtra(naam)} style={{accentColor:T.accent,width:15,height:15,flexShrink:0}}/>
              <span>{naam}</span>
            </label>
          ))}
        </div>
      )}
      <Field label="Overige extra's"><input style={s.input} value={overig} onChange={e=>setOverig(e.target.value)} placeholder="Bijv. topkoffer monteren, extra sleutel…"/></Field>
      <ModalFooter onClose={onClose} label="Opslaan" onClick={()=>{
        onSave(motor.id,{...f,verkoop_extras:{extras:extrasOpties.filter(x=>extras.includes(x)),overig:overig.trim()}});
        onClose();
      }}/>
    </Modal>
  );
}

function KlantEditModal({klant,onSave,onClose}){
  const [f,setF]=useState({naam:klant.naam||"",email:klant.email||"",telefoon:klant.telefoon||"",adres:klant.adres||"",postcode:klant.postcode||"",woonplaats:klant.woonplaats||""});
  const set=k=>e=>setF(p=>({...p,[k]:e.target.value}));
  return(
    <Modal title="KLANT BEWERKEN" onClose={onClose}>
      <Field label="Naam *"><input style={s.input} value={f.naam} onChange={set("naam")} placeholder="Volledige naam"/></Field>
      <Field label="E-mail"><input style={s.input} type="email" value={f.email} onChange={set("email")} placeholder="naam@email.com"/></Field>
      <Field label="Telefoon"><input style={s.input} type="tel" value={f.telefoon} onChange={set("telefoon")} placeholder="+31 6 12345678"/></Field>
      <Field label="Adres"><input style={s.input} value={f.adres} onChange={set("adres")} placeholder="Straat en huisnummer"/></Field>
      <Grid2>
        <Field label="Postcode"><input style={s.input} value={f.postcode} onChange={set("postcode")} placeholder="1234 AB"/></Field>
        <Field label="Woonplaats"><input style={s.input} value={f.woonplaats} onChange={set("woonplaats")} placeholder="Amsterdam"/></Field>
      </Grid2>
      <ModalFooter onClose={onClose} label="Opslaan" disabled={!f.naam.trim()} onClick={()=>{if(f.naam.trim()){onSave({...klant,...f});onClose();}}}/>
    </Modal>
  );
}

function KlantDetail({klant,onUpdateKlant,onAfwijsKlant=()=>{},onArchiveerKlant=()=>{},onAddMotor,onAddService,onUpdateService,onDeleteService,onDeleteKlant,onUpdateMotorInterval,onUpdateMotor,onUitnodig,onInruil=()=>{},onDeleteMotor=()=>{},onBack,isMobile,klussen=[],onAddAfspraak=()=>{},onAddKlus=async()=>{},afspraken=[],geslotenDagen=[],openingstijden=null,afspraakSoorten=[],medewerkers=[],afspraakCategorieen=[],verkoopExtras=[],voorraad=[],verkoopProps=null,stalling=[]}){
  const [modal,setModal]=useState(null);
  const [editKlantOpen,setEditKlantOpen]=useState(false);
  const [selMotorId,setSelMotorId]=useState(null);
  const [editIntervalId,setEditIntervalId]=useState(null);
  const [intervalVal,setIntervalVal]=useState("");
  const [editSvc,setEditSvc]=useState(null);
  const [delSvcId,setDelSvcId]=useState(null);
  const [delKlant,setDelKlant]=useState(false);
  const [toonMenu,setToonMenu]=useState(false);
  const [editMotorItem,setEditMotorItem]=useState(null);
  const [inruilConfirmId,setInruilConfirmId]=useState(null);
  const [motorMenuId,setMotorMenuId]=useState(null);
  const [delMotorId,setDelMotorId]=useState(null);
  const [meerdaagseMotor,setMeerdaagseMotor]=useState(null);
  const [verkoopMotor,setVerkoopMotor]=useState(null); // + Motor → Uit voorraad: verkoopproces voor deze klant
  const klantMotoren=klant?.motoren||[];
  const addMotor=f=>onAddMotor(klant.id,f);
  const addService=f=>{ if(selMotorId) onAddService(klant.id,selMotorId,f); };
  const slaIntervalOp=async(motorId)=>{
    const km=parseInt(intervalVal);
    if(!km||km<100) return;
    await onUpdateMotorInterval(motorId,km);
    setEditIntervalId(null);
  };
  return(
    <div>
      {isMobile&&(
        <button onClick={onBack} style={{background:"none",border:"none",color:T.accent,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",padding:"0 0 12px",display:"flex",alignItems:"center",gap:4}}>
          ← Alle klanten
        </button>
      )}
      <div style={{...s.card,marginBottom:14}}>
        {/* Naam + knoppen op eigen rij zodat adres volle breedte krijgt */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10,marginBottom:8}}>
          <div style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:800,fontSize:22,flex:1,minWidth:0,wordBreak:"break-word"}}>{klant.naam}</div>
          <div style={{display:"flex",gap:6,flexShrink:0,alignItems:"center"}}>
            {klant.status!=="goedgekeurd"&&(
              <button style={{...s.btn,background:T.green,padding:"7px 10px",fontSize:12,whiteSpace:"nowrap"}} onClick={()=>onUpdateKlant({...klant,status:"goedgekeurd"})}>✓ Goedkeuren</button>
            )}
            <button style={s.btn} onClick={()=>setModal("addMotor")}>+ Motor</button>
            <div style={{position:"relative"}}>
              <button style={{...s.btnGhost,width:34,height:34,padding:0,display:"flex",alignItems:"center",justifyContent:"center",fontSize:20,letterSpacing:0,flexShrink:0}} onClick={()=>setToonMenu(v=>!v)}>⋮</button>
              {toonMenu&&<div style={{position:"fixed",inset:0,zIndex:99}} onClick={()=>setToonMenu(false)}/>}
              {toonMenu&&(
                <div style={{position:"absolute",right:0,top:38,background:T.surf2,border:`1px solid ${T.border}`,borderRadius:6,minWidth:170,zIndex:100,boxShadow:"0 4px 20px #0009",overflow:"hidden"}}>
                  <button onClick={()=>{onUitnodig(klant);setToonMenu(false);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.text,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>Uitnodigen</button>
                  <button onClick={()=>{setEditKlantOpen(true);setToonMenu(false);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.text,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>✏ Bewerken</button>
                  {klant.status!=="gearchiveerd"?(
                    <button onClick={()=>{onArchiveerKlant(klant);setToonMenu(false);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.muted,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>Archiveren</button>
                  ):(
                    <button onClick={()=>{onUpdateKlant({...klant,status:"goedgekeurd"});setToonMenu(false);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.green,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>✓ Reactiveren</button>
                  )}
                  <div style={{height:1,background:T.border}}/>
                  <button onClick={()=>{setDelKlant(true);setToonMenu(false);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.red,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>Verwijder klant</button>
                </div>
              )}
            </div>
          </div>
        </div>
        {/* Status badge + adres + contact — volle breedte */}
        <div style={{marginTop:2}}>
          <div style={{marginBottom:6,display:"flex",gap:6,flexWrap:"wrap"}}>
            {!klant.user_id&&<span style={{fontSize:11,background:`${T.red}20`,color:T.red,padding:"2px 8px",borderRadius:3,fontWeight:600}}>Nog geen Account</span>}
            {klant.user_id&&klant.status==="in_afwachting"&&<span style={{fontSize:11,background:`${T.yellow}20`,color:T.yellow,padding:"2px 8px",borderRadius:3,fontWeight:600}}>⏳ Wacht op goedkeuring</span>}
            {klant.user_id&&klant.status==="afgewezen"&&<span style={{fontSize:11,background:`${T.red}20`,color:T.red,padding:"2px 8px",borderRadius:3,fontWeight:600}}>✕ Afgewezen</span>}
            {klant.status==="gearchiveerd"&&<span style={{fontSize:11,background:`${T.muted}20`,color:T.muted,padding:"2px 8px",borderRadius:3,fontWeight:600}}>Gearchiveerd</span>}
          </div>
          <div style={{fontSize:13,color:T.muted,lineHeight:1.8}}>
            {(klant.adres||klant.postcode||klant.woonplaats)&&(
              <div>{klant.adres}{klant.postcode||klant.woonplaats ? `, ${[klant.postcode,klant.woonplaats].filter(Boolean).join(" ")}` : ""}</div>
            )}
            <div style={{display:"flex",gap:14,flexWrap:"wrap",marginTop:2,alignItems:"center"}}>
              {klant.email&&<span>{klant.email}</span>}
              {klant.telefoon&&<a href={`tel:${klant.telefoon}`} style={{color:T.accent,textDecoration:"none",fontWeight:500,whiteSpace:"nowrap"}}>{klant.telefoon}</a>}
            </div>
          </div>
        </div>
        {delKlant&&(
          <div style={{marginTop:14,padding:"12px 14px",background:`${T.red}15`,border:`1px solid ${T.red}40`,borderRadius:6}}>
            <div style={{fontSize:13,fontWeight:600,color:T.text,marginBottom:8}}>
              Klant <span style={{color:T.red}}>{klant.naam}</span> en alle bijbehorende motoren, servicehistorie en afspraken permanent verwijderen?
            </div>
            <div style={{display:"flex",gap:8}}>
              <button style={{...s.btn,background:T.red,flex:"none",padding:"8px 16px",fontSize:13}} onClick={()=>{onDeleteKlant(klant);onBack();}}>Ja, verwijder alles</button>
              <button style={{...s.btnGhost,flex:"none",padding:"8px 16px",fontSize:13}} onClick={()=>setDelKlant(false)}>Annuleer</button>
            </div>
          </div>
        )}
      </div>
      {klantMotoren.map(motor=>(
        <div key={motor.id} style={{...s.card,marginBottom:12}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10,gap:10}}>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:700,fontSize:17}}>
                {motor.merk} {motor.model}
                <span style={{...s.badge(T.accent),marginLeft:10,fontSize:10}}>{motor.kenteken}</span>
                {(()=>{ // staat hij nu binnen, anders dit seizoen, anders het laatste seizoen
                  const rijen=stalling.filter(x=>x.motor_id===motor.id).sort((a,b)=>b.seizoen-a.seizoen);
                  const w=rijen.find(x=>x.status==="binnen")||rijen.find(x=>x.seizoen===WS.huidigSeizoen())||rijen[0];
                  return w&&<span title={`Winterstalling ${WS.seizoenLabel(w.seizoen)}`} style={{...s.badge(WS.statusVan(w.status).kleur),marginLeft:6,fontSize:10}}>❄ {w.seizoen} · {WS.statusVan(w.status).label}</span>; })()}
                {motor.klant_verwijderd_op&&(
                  <span title="De klant heeft deze motor verwijderd; jouw onderhoudshistorie is bewaard. Klant ziet hem niet meer."
                    style={{...s.badge(T.muted),marginLeft:6,fontSize:10}}>Door klant verwijderd</span>
                )}
              </div>
              <div style={{fontSize:12,color:T.muted,marginTop:4}}>
                {motor.bouwjaar} · {motor.kmHistory?.length ? motor.kmHistory[motor.kmHistory.length-1].km.toLocaleString() : "—"} km · {motor.aankoopdatum ? `Gekocht ${motor.aankoopdatum}` : "Eigen motor"}
              </div>
              {(motor.voorband_datum||motor.voorband_maat||motor.achterband_datum||motor.achterband_maat)&&(
                <div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:4,fontSize:12,color:T.muted}}>
                  {(motor.voorband_datum||motor.voorband_maat)&&(
                    <span>V: {motor.voorband_maat&&<strong style={{color:T.text,marginRight:3}}>{motor.voorband_maat}</strong>}{motor.voorband_datum&&<BandTag datum={motor.voorband_datum}/>}</span>
                  )}
                  {(motor.achterband_datum||motor.achterband_maat)&&(
                    <span>A: {motor.achterband_maat&&<strong style={{color:T.text,marginRight:3}}>{motor.achterband_maat}</strong>}{motor.achterband_datum&&<BandTag datum={motor.achterband_datum}/>}</span>
                  )}
                </div>
              )}
              {motor.bijzonderheden&&<div style={{fontSize:12,color:T.muted,marginTop:3,fontStyle:"italic"}}>{motor.bijzonderheden}</div>}
              {verkoopExtrasTekst(motor.verkoop_extras)&&(
                <div style={{fontSize:12,color:T.muted,marginTop:4}} title="Extra's bij aankoop (alleen zichtbaar voor jou)">
                  Extra's bij aankoop: <span style={{color:T.text}}>{verkoopExtrasTekst(motor.verkoop_extras)}</span>
                </div>
              )}
            </div>
            <div style={{display:"flex",gap:6,flexShrink:0,alignItems:"center"}}>
              <button style={{...s.btn,flexShrink:0}} onClick={()=>{setSelMotorId(motor.id);setModal("addService");}}>+ Service</button>
              <div style={{position:"relative"}}>
                <button style={{...s.btnGhost,width:34,height:34,padding:0,display:"flex",alignItems:"center",justifyContent:"center",fontSize:20,letterSpacing:0}} onClick={()=>setMotorMenuId(v=>v===motor.id?null:motor.id)}>⋯</button>
                {motorMenuId===motor.id&&<div style={{position:"fixed",inset:0,zIndex:99}} onClick={()=>setMotorMenuId(null)}/>}
                {motorMenuId===motor.id&&(
                  <div style={{position:"absolute",right:0,top:"100%",marginTop:4,background:T.surf2,border:`1px solid ${T.border}`,borderRadius:6,minWidth:160,zIndex:100,boxShadow:"0 4px 20px #0009",overflow:"hidden"}}>
                    <button onClick={()=>{setEditMotorItem(motor);setMotorMenuId(null);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.text,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>Wijzigen</button>
                    <button onClick={()=>{setMeerdaagseMotor(motor);setMotorMenuId(null);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.text,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>🛠 Meerdaagse klus</button>
                    <button onClick={()=>{openOnderdelen({merk:motor.merk,model:motor.model,bouwjaar:motor.bouwjaar,handmatig:motor.onderdelen_link});setMotorMenuId(null);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.text,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>🔧 Onderdelen bestellen</button>
                    <button onClick={()=>{setInruilConfirmId(motor.id);setMotorMenuId(null);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.text,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>Inruilen →</button>
                    <div style={{height:1,background:T.border}}/>
                    <button onClick={()=>{setDelMotorId(motor.id);setMotorMenuId(null);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.red,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>Verwijderen</button>
                  </div>
                )}
              </div>
            </div>
          </div>
          {/* Inruil bevestiging */}
          {inruilConfirmId===motor.id&&(
            <div style={{display:"flex",alignItems:"center",gap:8,padding:"10px 12px",background:`${T.accent}12`,border:`1px solid ${T.accent}40`,borderRadius:4,marginBottom:10,flexWrap:"wrap"}}>
              <span style={{fontSize:13,flex:1,color:T.text}}>Motor naar voorraad zetten? Motor verdwijnt bij klant en is niet zichtbaar tot je hem activeert.</span>
              <button onClick={()=>{onInruil(klant.id,motor);setInruilConfirmId(null);}} style={{background:T.accent,color:"#fff",border:"none",borderRadius:3,padding:"5px 12px",fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif",fontWeight:600,whiteSpace:"nowrap"}}>Ja, inruilen</button>
              <button onClick={()=>setInruilConfirmId(null)} style={{background:"none",border:`1px solid ${T.border}`,color:T.muted,borderRadius:3,padding:"5px 10px",fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif",whiteSpace:"nowrap"}}>Annuleer</button>
            </div>
          )}
          {/* Motor verwijder bevestiging */}
          {delMotorId===motor.id&&(
            <div style={{display:"flex",alignItems:"center",gap:8,padding:"10px 12px",background:`${T.red}12`,border:`1px solid ${T.red}40`,borderRadius:4,marginBottom:10,flexWrap:"wrap"}}>
              <span style={{fontSize:13,flex:1,color:T.text}}>Motor <strong>{motor.merk} {motor.model}</strong> verwijderen bij deze klant?</span>
              <button onClick={()=>{onDeleteMotor(klant.id,motor);setDelMotorId(null);}} style={{background:T.red,color:"#fff",border:"none",borderRadius:3,padding:"5px 12px",fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif",fontWeight:600,whiteSpace:"nowrap"}}>Ja, verwijder</button>
              <button onClick={()=>setDelMotorId(null)} style={{background:"none",border:`1px solid ${T.border}`,color:T.muted,borderRadius:3,padding:"5px 10px",fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif",whiteSpace:"nowrap"}}>Annuleer</button>
            </div>
          )}
          {/* Onderhoudsinterval */}
          <div style={{display:"flex",alignItems:"center",gap:8,padding:"7px 10px",background:T.surf2,borderRadius:4,marginBottom:10,flexWrap:"wrap"}}>
            <span style={{fontSize:11,color:T.muted}}>Onderhoudsinterval:</span>
            {editIntervalId===motor.id?(
              <>
                <input style={{...s.input,width:90,padding:"4px 8px",fontSize:12}} type="number"
                  value={intervalVal} onChange={e=>setIntervalVal(e.target.value)} placeholder="5000"
                  onKeyDown={e=>e.key==="Enter"&&slaIntervalOp(motor.id)}/>
                <span style={{fontSize:11,color:T.muted}}>km</span>
                <button onClick={()=>slaIntervalOp(motor.id)} style={{...s.btn,padding:"4px 12px",fontSize:11}}>Opslaan</button>
                <button onClick={()=>setEditIntervalId(null)} style={{...s.btnGhost,padding:"4px 10px",fontSize:11}}>Annuleer</button>
              </>
            ):(
              <>
                <span style={{fontSize:12,fontWeight:600}}>{(motor.interval_km||5000).toLocaleString()} km</span>
                <button onClick={()=>{setEditIntervalId(motor.id);setIntervalVal(String(motor.interval_km||5000));}}
                  style={{background:"none",border:"none",color:T.accent,fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif",padding:0}}>
                  ✏ Bewerken
                </button>
              </>
            )}
          </div>
          {(motor.service||[]).length===0?(
            <div style={{fontSize:12,color:T.muted,padding:"6px 0"}}>Nog geen servicemeldingen</div>
          ):(
            (motor.service||[]).slice().reverse().map(sv=>(
              <div key={sv.id} style={{padding:"8px 0",borderTop:`1px solid ${T.border}`}}>
                {delSvcId===sv.id?(
                  <div style={{display:"flex",alignItems:"center",gap:8,padding:"6px 10px",background:`${T.red}18`,borderRadius:4}}>
                    <span style={{fontSize:12,flex:1,color:T.text}}>Servicebeurt verwijderen?</span>
                    <button onClick={()=>{onDeleteService(klant.id,motor.id,sv.id);setDelSvcId(null);}} style={{background:T.red,color:"#fff",border:"none",borderRadius:3,padding:"4px 10px",fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>Ja, verwijder</button>
                    <button onClick={()=>setDelSvcId(null)} style={{background:"none",border:`1px solid ${T.border}`,color:T.muted,borderRadius:3,padding:"4px 10px",fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>Annuleer</button>
                  </div>
                ):(
                  <div style={{display:"flex",gap:14,alignItems:"flex-start"}}>
                    <div style={{fontSize:12,color:T.accent,whiteSpace:"nowrap",paddingTop:1,minWidth:80}}>{sv.datum}</div>
                    <div style={{flex:1}}>
                      <div style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap",marginBottom:2}}>
                        {sv.van_voorraad&&<span style={{fontSize:10,background:`${T.accent}15`,color:T.accent,borderRadius:3,padding:"1px 5px",fontWeight:600}}>Showroom</span>}
                        {sv.klant_invoer&&<span style={{fontSize:10,background:`${T.muted}20`,color:T.muted,borderRadius:3,padding:"1px 5px",fontWeight:600}}>Klant</span>}
                        {sv.interval_gereset&&<span style={{fontSize:10,background:`${T.green}18`,color:T.green,borderRadius:3,padding:"1px 5px",fontWeight:600}}>Interval gereset</span>}
                      </div>
                      <div style={{fontSize:13}}>{sv.omschrijving}</div>
                      {sv.km&&<div style={{fontSize:11,color:T.muted,marginTop:2}}>bij {sv.km.toLocaleString()} km</div>}
                      {(sv.voorband_datum||sv.achterband_datum)&&<div style={{display:"flex",gap:10,marginTop:3}}>
                        {sv.voorband_datum&&<span style={{fontSize:10,color:T.muted}}>V: <BandTag datum={sv.voorband_datum}/></span>}
                        {sv.achterband_datum&&<span style={{fontSize:10,color:T.muted}}>A: <BandTag datum={sv.achterband_datum}/></span>}
                      </div>}
                    </div>
                    {!sv.van_voorraad&&(
                      <div style={{display:"flex",gap:4,flexShrink:0}}>
                        <button onClick={()=>setEditSvc({...sv,motorId:motor.id})} style={{background:"none",border:"none",color:T.accent,fontSize:13,cursor:"pointer",padding:"2px 4px",fontFamily:"Barlow, sans-serif"}}>✏</button>
                        <button onClick={()=>setDelSvcId(sv.id)} style={{background:"none",border:"none",color:T.red,fontSize:13,cursor:"pointer",padding:"2px 4px",fontFamily:"Barlow, sans-serif"}}>🗑</button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ))}
      {modal==="addMotor"&&<MotorModal onSave={addMotor} onClose={()=>setModal(null)} voorraad={voorraad}
        onUitVoorraad={verkoopProps?(m=>{setModal(null);setVerkoopMotor(m);}):null}/>}
      {verkoopMotor&&verkoopProps&&(
        <VerkoopProces {...verkoopProps} motor={verkoopMotor} klantId={klant.id} klantNaam={klant.naam} onKlaar={()=>setVerkoopMotor(null)}/>
      )}
      {modal==="addService"&&<ServiceModal onSave={addService} onClose={()=>setModal(null)}/>}
      {editSvc&&<ServiceModal initial={editSvc} onSave={f=>{ onUpdateService(klant.id,editSvc.motorId,editSvc.id,f); setEditSvc(null); }} onClose={()=>setEditSvc(null)}/>}
      {editMotorItem&&<MotorEditModal motor={editMotorItem} onSave={onUpdateMotor} onClose={()=>setEditMotorItem(null)} verkoopExtras={verkoopExtras}/>}
      {editKlantOpen&&<KlantEditModal klant={klant} onSave={onUpdateKlant} onClose={()=>setEditKlantOpen(false)}/>}
      {meerdaagseMotor&&(
        <AfspraakModal afspraken={afspraken||[]} klanten={[klant]} voorraad={[]}
          initialModus="bestaand" initialSelKlantId={klant.id} initialMotorId={meerdaagseMotor.id} initialMeerdaagse={true}
          geslotenDagen={geslotenDagen} openingstijden={openingstijden} afspraakSoorten={afspraakSoorten} klussen={klussen} onAddKlus={onAddKlus} medewerkers={medewerkers} afspraakCategorieen={afspraakCategorieen}
          onSave={f=>{onAddAfspraak(f);setMeerdaagseMotor(null);}} onClose={()=>setMeerdaagseMotor(null)}/>
      )}
    </div>
  );
}

function KlantenPage({klanten,onAddKlant,onUpdateKlant,onAfwijsKlant=()=>{},onArchiveerKlant=()=>{},onAddMotor,onAddService,onUpdateService,onDeleteService,onDeleteKlant,onUpdateMotorInterval,onUpdateMotor,voorraad=[],onKeurGoed,onMarkeerGezien,onInruil=()=>{},onDeleteMotor=()=>{},klussen=[],afspraken=[],onAddAfspraak=()=>{},onAddKlus=async()=>{},onRondKlusAf=()=>{},onHeropenKlus=()=>{},onDeleteKlus=()=>{},onVoegFaseToe=()=>{},onHernoemFase=()=>{},onVerwijderFase=()=>{},onRondFaseAf=()=>{},onHeropenFase=()=>{},geslotenDagen=[],openingstijden=null,afspraakSoorten=[],medewerkers=[],afspraakCategorieen=[],verkoopExtras=[],onVerkoop=async()=>null,stalling=[]}){
  const isMobile=useIsMobile();
  const [pageTab,setPageTab]=useState("klanten");
  const [search,setSearch]=useState("");
  const [sel,setSel]=useState(null);
  const [modal,setModal]=useState(null);
  // Klant toevoegen met een motor uit voorraad → hetzelfde verkoopproces als bij Voorraad → Verkopen
  const verkoopProps={klanten, verkoopExtras, onVerkoop, afspraken, onAddAfspraak, geslotenDagen, openingstijden,
    afspraakSoorten, klussen, onAddKlus, medewerkers, afspraakCategorieen};
  const [uitnodigKlant,setUitnodigKlant]=useState(null);

  const inAfwachting=klanten.filter(k=>k.status==="in_afwachting");
  const gearchiveerd=klanten.filter(k=>k.status==="gearchiveerd");

  // Alleen klant-ingevoerde meldingen die nog niet als gezien zijn gemarkeerd
  const meldingen = klanten.flatMap(k =>
    (k.motoren||[]).flatMap(m =>
      (m.service||[]).filter(sv => sv.klant_invoer && !sv.gezien_admin).map(sv => ({
        ...sv, klantId:k.id, klantNaam:k.naam, motorLabel:`${m.merk} ${m.model}`, kenteken:m.kenteken, motorId:m.id,
      }))
    )
  ).sort((a,b) => (b.datum||"").localeCompare(a.datum||""));

  const filtered=klanten.filter(k=>
    k.status!=="in_afwachting"&&k.status!=="gearchiveerd"&&(
      (k.naam||"").toLowerCase().includes(search.toLowerCase())||
      (k.motoren||[]).some(m=>(m.kenteken||"").toLowerCase().includes(search.toLowerCase()))
    )
  );
  const klant=sel?klanten.find(k=>k.id===sel):null;

  const tabBar=(
    <div style={{display:"flex",gap:0,marginBottom:12,background:T.surf2,borderRadius:6,padding:2,border:`1px solid ${T.border}`}}>
      {(()=>{const totaal=meldingen.length+inAfwachting.length;return[["klanten","Klanten"],["meldingen",`Meldingen${totaal>0?` (${totaal})`:""}`],["archief",`Archief${gearchiveerd.length>0?` (${gearchiveerd.length})`:""}`]]})().map(([id,lbl])=>(
        <button key={id} onClick={()=>setPageTab(id)}
          style={{flex:1,padding:"7px 10px",borderRadius:4,border:"none",background:pageTab===id?T.surf:"transparent",color:pageTab===id?T.text:T.muted,fontSize:12,fontWeight:pageTab===id?600:400,cursor:"pointer",fontFamily:"Barlow, sans-serif",boxShadow:pageTab===id?"0 1px 3px rgba(0,0,0,0.08)":"none",transition:"all 0.15s"}}>
          {lbl}
        </button>
      ))}
    </div>
  );

  const meldingenPanel=(
    <div style={{display:"flex",flexDirection:"column",gap:0}}>

      {/* Aanmeldingen sectie */}
      {inAfwachting.length>0&&(
        <>
          <div style={{...s.sectionLabel,marginBottom:8}}>Nieuwe aanmeldingen</div>
          {inAfwachting.map(k=>(
            <div key={k.id} style={{padding:"12px 14px",background:`${T.yellow}10`,border:`1px solid ${T.yellow}50`,borderRadius:6,marginBottom:6}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:4}}>
                <div>
                  <div style={{fontSize:13,fontWeight:600,color:T.text}}>{k.naam||k.email||"Nieuwe gebruiker"}</div>
                  {k.email&&<div style={{fontSize:11,color:T.muted,marginTop:2}}>{k.email}</div>}
                </div>
                <span style={{fontSize:10,background:`${T.yellow}25`,color:T.yellow,padding:"2px 7px",borderRadius:3,fontWeight:600,flexShrink:0,marginLeft:8}}>Wacht op goedkeuring</span>
              </div>
              <div style={{display:"flex",gap:8,marginTop:8}}>
                <button onClick={()=>onKeurGoed(k.id)}
                  style={{padding:"7px 14px",background:T.green,color:"#fff",border:"none",borderRadius:5,fontSize:12,fontWeight:600,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>
                  ✓ Goedkeuren
                </button>
                <button onClick={()=>onAfwijsKlant(k)}
                  style={{padding:"7px 14px",background:"none",border:`1px solid ${T.red}`,color:T.red,borderRadius:5,fontSize:12,fontWeight:600,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>
                  ✕ Afwijzen
                </button>
                <button onClick={()=>{setSel(k.id);setPageTab("klanten");}}
                  style={{padding:"7px 12px",background:"none",border:`1px solid ${T.border}`,color:T.muted,borderRadius:5,fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>
                  Bekijk
                </button>
              </div>
            </div>
          ))}
          {meldingen.length>0&&<div style={{height:1,background:T.border,margin:"10px 0 14px"}}/>}
        </>
      )}

      {/* Klant-ingevoerde werkzaamheden */}
      {meldingen.length>0&&<div style={{...s.sectionLabel,marginBottom:8}}>Ingevoerde werkzaamheden</div>}
      {meldingen.length===0&&inAfwachting.length===0?(
        <div style={{color:T.muted,fontSize:13,padding:"40px 0",textAlign:"center"}}>Geen openstaande meldingen</div>
      ):meldingen.map((sv,i)=>(
        <div key={sv.id||i} style={{padding:"12px 14px",background:T.surf,border:`1px solid ${T.border}`,borderRadius:6,marginBottom:6}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:4}}>
            <div style={{fontSize:13,fontWeight:600,color:T.text}}>{sv.klantNaam}</div>
            <div style={{fontSize:11,color:T.muted,whiteSpace:"nowrap",marginLeft:8}}>{sv.datum}</div>
          </div>
          <div style={{fontSize:11,color:T.muted,marginBottom:6}}>{sv.motorLabel} · {sv.kenteken}</div>
          <div style={{fontSize:13,color:T.text,lineHeight:1.5}}>{sv.omschrijving}</div>
          {sv.km&&<div style={{fontSize:11,color:T.muted,marginTop:3}}>bij {sv.km.toLocaleString()} km</div>}
          {sv.interval_gereset&&<div style={{marginTop:4}}><span style={{fontSize:10,background:`${T.green}18`,color:T.green,borderRadius:3,padding:"1px 6px",fontWeight:600}}>Interval gereset</span></div>}
          <div style={{display:"flex",gap:8,marginTop:10}}>
            <button onClick={()=>onMarkeerGezien(sv.klantId,sv.motorId,sv.id)}
              style={{padding:"7px 14px",background:T.surf2,color:T.muted,border:`1px solid ${T.border}`,borderRadius:5,fontSize:12,fontWeight:600,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>
              ✓ Gezien
            </button>
            <button onClick={()=>{setSel(sv.klantId);setPageTab("klanten");}}
              style={{padding:"7px 12px",background:"none",border:`1px solid ${T.border}`,color:T.muted,borderRadius:5,fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>
              Bekijk klant
            </button>
          </div>
        </div>
      ))}
    </div>
  );

  const archiefPanel=(
    <div style={{display:"flex",flexDirection:"column",gap:6}}>
      {gearchiveerd.length===0?(
        <div style={{color:T.muted,fontSize:13,padding:"40px 0",textAlign:"center"}}>Geen gearchiveerde klanten</div>
      ):gearchiveerd.map(k=>(
        <div key={k.id} style={{padding:"12px 14px",background:T.surf,border:`1px solid ${T.border}`,borderRadius:6}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10}}>
            <div>
              <div style={{fontSize:13,fontWeight:600,color:T.text}}>{k.naam}</div>
              <div style={{fontSize:12,color:T.muted,marginTop:2}}>{(k.motoren||[]).length} motor{(k.motoren||[]).length!==1?"en":""}{k.woonplaats?` · ${k.woonplaats}`:""}</div>
              {k.email&&<div style={{fontSize:11,color:T.muted,marginTop:1}}>{k.email}</div>}
            </div>
            <div style={{display:"flex",gap:6,flexShrink:0}}>
              <button onClick={()=>onUpdateKlant({...k,status:"goedgekeurd"})}
                style={{padding:"6px 12px",background:T.green,color:"#fff",border:"none",borderRadius:4,fontSize:12,fontWeight:600,cursor:"pointer",fontFamily:"Barlow, sans-serif",whiteSpace:"nowrap"}}>
                ✓ Reactiveren
              </button>
              <button onClick={()=>{setSel(k.id);setPageTab("klanten");}}
                style={{padding:"6px 10px",background:"none",border:`1px solid ${T.border}`,color:T.muted,borderRadius:4,fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>
                Bekijk
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );

  const listPanel=(
    <div style={{display:"flex",flexDirection:"column",gap:8,height:"100%"}}>
      <div style={{display:"flex",gap:8}}>
        <input style={{...s.input,flex:1}} placeholder="Zoek naam of kenteken..." value={search} onChange={e=>setSearch(e.target.value)}/>
        <button style={s.btn} onClick={()=>setModal("addKlant")}>+</button>
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:4,overflowY:"auto"}}>
        {filtered.map(k=>(
          <div key={k.id} onClick={()=>setSel(k.id)}
            style={{padding:"12px 14px",background:sel===k.id?`${T.accent}15`:T.surf,border:`1px solid ${sel===k.id?T.accent:T.border}`,borderRadius:5,cursor:"pointer",transition:"all 0.1s"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div style={{fontSize:14,fontWeight:500}}>{k.naam}</div>
              {!k.user_id&&<span style={{fontSize:10,background:`${T.red}15`,color:T.red,padding:"1px 6px",borderRadius:3,fontWeight:600}}>Geen account</span>}
            </div>
            <div style={{fontSize:12,color:T.muted,marginTop:3}}>{(k.motoren||[]).length} motor{(k.motoren||[]).length!==1?"en":""} · {k.woonplaats}</div>
          </div>
        ))}
      </div>
    </div>
  );

  if(isMobile){
    return(
      <div>
        {sel&&klant&&pageTab==="klanten"?(
          <KlantDetail
            klant={klant}
            onUpdateKlant={onUpdateKlant}
            onAfwijsKlant={onAfwijsKlant}
            onArchiveerKlant={onArchiveerKlant}
            onAddMotor={onAddMotor}
            onAddService={onAddService}
            onUpdateService={onUpdateService}
            onDeleteService={onDeleteService}
            onDeleteKlant={onDeleteKlant}
            onUpdateMotorInterval={onUpdateMotorInterval}
            onUpdateMotor={onUpdateMotor}
            onUitnodig={setUitnodigKlant}
            onInruil={onInruil}
            onDeleteMotor={onDeleteMotor}
            onBack={()=>setSel(null)}
            isMobile={true}
            voorraad={voorraad} verkoopProps={verkoopProps} stalling={stalling}
            klussen={klussen} afspraken={afspraken} onAddAfspraak={onAddAfspraak} onAddKlus={onAddKlus} onRondKlusAf={onRondKlusAf} onHeropenKlus={onHeropenKlus} onDeleteKlus={onDeleteKlus} onVoegFaseToe={onVoegFaseToe} onHernoemFase={onHernoemFase} onVerwijderFase={onVerwijderFase} onRondFaseAf={onRondFaseAf} onHeropenFase={onHeropenFase} geslotenDagen={geslotenDagen} openingstijden={openingstijden} afspraakSoorten={afspraakSoorten} medewerkers={medewerkers} afspraakCategorieen={afspraakCategorieen} verkoopExtras={verkoopExtras}/>
        ):(
          <div>
            {tabBar}
            {pageTab==="klanten" ? listPanel : pageTab==="archief" ? archiefPanel : meldingenPanel}
          </div>
        )}
        {modal==="addKlant"&&<KlantModal onSave={onAddKlant} onClose={()=>setModal(null)} voorraad={voorraad} verkoopProps={verkoopProps}/>}
        {uitnodigKlant&&<UitnodigingModal klant={uitnodigKlant} onClose={()=>setUitnodigKlant(null)}/>}
      </div>
    );
  }

  return(
    <div style={{display:"flex",flexDirection:"column",gap:0,height:"100%"}}>
      <div style={{flexShrink:0,marginBottom:4}}>{tabBar}</div>
      {pageTab==="meldingen"?(
        <div style={{flex:1,overflowY:"auto"}}>{meldingenPanel}</div>
      ):pageTab==="archief"?(
        <div style={{flex:1,overflowY:"auto"}}>{archiefPanel}</div>
      ):(
        <div style={{display:"flex",gap:18,flex:1,overflow:"hidden"}}>
          <div style={{width:300,flexShrink:0,overflowY:"auto"}}>{listPanel}</div>
          <div style={{flex:1,overflowY:"auto"}}>
            {!klant?(
              <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:200,color:T.muted,fontSize:13}}>← Selecteer een klant</div>
            ):(
              <KlantDetail
                klant={klant}
                onUpdateKlant={onUpdateKlant}
                onAfwijsKlant={onAfwijsKlant}
                onArchiveerKlant={onArchiveerKlant}
                onAddMotor={onAddMotor}
                onAddService={onAddService}
                onUpdateService={onUpdateService}
                onDeleteService={onDeleteService}
                onDeleteKlant={onDeleteKlant}
                onUpdateMotorInterval={onUpdateMotorInterval}
                onUpdateMotor={onUpdateMotor}
                onUitnodig={setUitnodigKlant}
                onInruil={onInruil}
                onDeleteMotor={onDeleteMotor}
                onBack={()=>setSel(null)}
                isMobile={false}
                voorraad={voorraad} verkoopProps={verkoopProps} stalling={stalling}
                klussen={klussen} afspraken={afspraken} onAddAfspraak={onAddAfspraak} onAddKlus={onAddKlus} onRondKlusAf={onRondKlusAf} onHeropenKlus={onHeropenKlus} onDeleteKlus={onDeleteKlus} onVoegFaseToe={onVoegFaseToe} onHernoemFase={onHernoemFase} onVerwijderFase={onVerwijderFase} onRondFaseAf={onRondFaseAf} onHeropenFase={onHeropenFase} geslotenDagen={geslotenDagen} openingstijden={openingstijden} afspraakSoorten={afspraakSoorten} medewerkers={medewerkers} afspraakCategorieen={afspraakCategorieen} verkoopExtras={verkoopExtras}/>
            )}
          </div>
        </div>
      )}
      {modal==="addKlant"&&<KlantModal onSave={onAddKlant} onClose={()=>setModal(null)} voorraad={voorraad} verkoopProps={verkoopProps}/>}
      {uitnodigKlant&&<UitnodigingModal klant={uitnodigKlant} onClose={()=>setUitnodigKlant(null)}/>}
    </div>
  );
}

function ProductModal({categorie, product=null, onSave, onClose}){
  const isEdit = !!product;
  const [f,setF]=useState({
    naam: product?.naam||"",
    omschrijving: product?.omschrijving||"",
    prijs: product?.prijs!=null ? String(product.prijs) : "",
    actief: product?.actief !== false,
  });
  const [fotoFiles,setFotoFiles]=useState([]);
  const [fotoPreviews,setFotoPreviews]=useState([]);
  const [bestaandeFotos,setBestaandeFotos]=useState(product?.fotos||[]);
  const [uploadStatus,setUploadStatus]=useState(null);
  const set=k=>e=>setF(p=>({...p,[k]:e.target.value}));
  // Blob-URL's opruimen bij sluiten (memory leak) — via ref, anders stale closure
  const fotoPreviewsRef=useRef(fotoPreviews); fotoPreviewsRef.current=fotoPreviews;
  useEffect(()=>()=>{fotoPreviewsRef.current.forEach(u=>URL.revokeObjectURL(u));},[]);

  const voegFotosToe = async (e) => {
    const files = Array.from(e.target.files||[]);
    e.target.value = "";
    if(!files.length) return;
    setUploadStatus("verwerken");
    const {klaar, fouten} = await verkleinFotos(files);
    setFotoFiles(p=>[...p,...klaar]);
    setFotoPreviews(p=>[...p,...klaar.map(f=>URL.createObjectURL(f))]);
    setUploadStatus(fouten.length ? "fout: "+fouten.join(" · ") : null);
  };

  const verwijderBestaandeFoto = (i) => setBestaandeFotos(p=>p.filter((_,j)=>j!==i));
  const verwijderNieuweFoto = (i) => {
    URL.revokeObjectURL(fotoPreviews[i]);
    setFotoFiles(p=>p.filter((_,j)=>j!==i));
    setFotoPreviews(p=>p.filter((_,j)=>j!==i));
  };

  const label = categorie === "onderdelen" ? "Onderdeel" : "Accessoire";

  const opslaan = async () => {
    if(!f.naam.trim()||uploadStatus==="verwerken"||uploadStatus==="laden") return;
    setUploadStatus("laden");
    try {
      const nieuweUrls = await Promise.all(fotoFiles.map(file=>uploadFoto(file)));
      onSave({ ...f, fotos: [...bestaandeFotos, ...nieuweUrls], categorie });
      onClose();
    } catch(e) { setUploadStatus("fout: "+e.message); }
  };

  return(
    <Modal title={`${isEdit?"WIJZIGEN":"TOEVOEGEN"} — ${label.toUpperCase()}`} onClose={onClose}>
      <div style={s.sectionLabel}>Naam *</div>
      <input style={{...s.input,marginBottom:10}} value={f.naam} onChange={set("naam")} placeholder={`Naam van ${label.toLowerCase()}`}/>

      <div style={s.sectionLabel}>Omschrijving</div>
      <textarea style={{...s.input,height:80,resize:"none",marginBottom:10}} value={f.omschrijving} onChange={set("omschrijving")} placeholder="Beschrijving, maat, kleur, enz."/>

      <div style={s.sectionLabel}>Prijs (€)</div>
      <input style={{...s.input,marginBottom:14}} type="number" value={f.prijs} onChange={set("prijs")} placeholder="0"/>

      <div style={s.sectionLabel}>Foto's</div>
      {bestaandeFotos.length>0&&(
        <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:8}}>
          {bestaandeFotos.map((url,i)=>(
            <div key={i} style={{position:"relative"}}>
              <img src={url} alt="" style={{width:72,height:72,objectFit:"cover",borderRadius:4,border:`1px solid ${T.border}`}}/>
              <button onClick={()=>verwijderBestaandeFoto(i)} style={{position:"absolute",top:-6,right:-6,width:18,height:18,borderRadius:"50%",background:T.red,border:"none",color:"#fff",fontSize:11,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>✕</button>
            </div>
          ))}
        </div>
      )}
      {fotoPreviews.length>0&&(
        <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:8}}>
          {fotoPreviews.map((src,i)=>(
            <div key={i} style={{position:"relative"}}>
              <img src={src} alt="" style={{width:72,height:72,objectFit:"cover",borderRadius:4,border:`1px solid ${T.border}`}}/>
              <button onClick={()=>verwijderNieuweFoto(i)} style={{position:"absolute",top:-6,right:-6,width:18,height:18,borderRadius:"50%",background:T.red,border:"none",color:"#fff",fontSize:11,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>✕</button>
            </div>
          ))}
        </div>
      )}
      <label style={{display:"inline-block",padding:"8px 14px",background:T.surf2,border:`1px solid ${T.border}`,borderRadius:4,cursor:"pointer",fontSize:13,fontFamily:"Barlow, sans-serif",marginBottom:10}}>
        + Foto's toevoegen
        <input type="file" accept="image/*" multiple onChange={voegFotosToe} style={{display:"none"}}/>
      </label>

      {isEdit&&(
        <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:10,marginTop:4}}>
          <input type="checkbox" id="actief" checked={f.actief} onChange={e=>setF(p=>({...p,actief:e.target.checked}))} style={{cursor:"pointer"}}/>
          <label htmlFor="actief" style={{fontSize:13,cursor:"pointer"}}>Actief (zichtbaar voor klanten)</label>
        </div>
      )}

      {uploadStatus==="verwerken"&&<div style={{fontSize:12,color:T.muted,marginBottom:8}}>Foto's verkleinen…</div>}
      {uploadStatus==="laden"&&<div style={{fontSize:12,color:T.muted,marginBottom:8}}>Foto's uploaden…</div>}
      {uploadStatus?.startsWith("fout")&&<div style={{fontSize:12,color:T.red,marginBottom:8}}>⚠ {uploadStatus}</div>}
      <ModalFooter onClose={onClose} label={uploadStatus==="laden"||uploadStatus==="verwerken"?"Bezig…":isEdit?"Opslaan":"Toevoegen"} onSave={opslaan} disabled={!f.naam.trim()||uploadStatus==="laden"||uploadStatus==="verwerken"}/>
    </Modal>
  );
}

// ── Prijscheck Motoroccasion (eigen voorraad) ────────────────────────────────
// Laatste check staat in voorraad_prijscheck (alleen admin): alle advertenties van
// hetzelfde bouwjaar. Status en advies worden live berekend met de actuele
// vraagprijs, km-stand en inkoopprijs. Doel = lokprijs: het prijsniveau van dezelfde
// motoren met 20–30.000 km meer, zodat wij met minder km aantrekkelijker zijn.
function PrijscheckBlok({motor:m, onCheck}){
  const [bezig,setBezig]=useState(false);
  const [fout,setFout]=useState(null);
  const pc=m.prijscheck;
  const ok=pc?.status==="ok";
  const b=beoordeel(m.prijs||null, m.inkoopprijs??null, ok?(pc.concurrenten||[]):null, m.km||null);
  const kleur={groen:T.green,geel:T.yellow,rood:T.red,grijs:T.muted}[b.kleur];
  const euro=(n)=>`€${Math.round(n).toLocaleString("nl-NL")}`;
  const km=(n)=>`${Number(n).toLocaleString("nl-NL")} km`;
  const marge=m.inkoopprijs!=null&&m.prijs?m.prijs-m.inkoopprijs:null;
  const datum=pc?.gecontroleerd_op?new Date(pc.gecontroleerd_op).toLocaleDateString("nl-NL",{day:"numeric",month:"short"}):null;
  const check=async()=>{ setBezig(true); setFout(null); try{ await onCheck(m.id); }catch(e){ setFout(e.message); } finally{ setBezig(false); } };
  const bandTekst=b.lokBand?`${(b.lokBand[0]/1000)}–${(b.lokBand[1]/1000)}.000 km meer`:"20–30.000 km meer";
  const groepen=[[`Lokprijs — ${bandTekst}`, b.lokgroep],["Markt — vergelijkbare km (±10.000)", b.vergelijkbaar]].filter(([,l])=>l.length);
  return(
    <div style={{border:`1px solid ${ok?`${kleur}55`:T.border}`,background:ok?`${kleur}10`:"transparent",borderRadius:4,padding:"8px 10px",marginBottom:10,fontSize:12,lineHeight:1.6}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
        <span style={{fontSize:10,color:T.muted,letterSpacing:1,textTransform:"uppercase"}}>Prijscheck{datum?` · ${datum}`:""}</span>
        <button onClick={check} disabled={bezig}
          style={{padding:"3px 9px",background:"none",border:`1px solid ${T.border}`,borderRadius:3,color:T.text,cursor:bezig?"wait":"pointer",fontSize:11,fontFamily:"Barlow, sans-serif",flexShrink:0,opacity:bezig?0.6:1}}>
          {bezig?"Bezig…":"↻ Check prijs"}
        </button>
      </div>
      {!pc&&!bezig&&<div style={{color:T.muted}}>Nog niet gecontroleerd.</div>}
      {pc?.status==="fout"&&<div style={{color:T.red}}>Check mislukt: {pc.toelichting}</div>}
      {pc?.status==="geen_data"&&<div style={{color:T.muted}}>Niet te controleren: {pc.toelichting}</div>}
      {ok&&(
        <>
          <div style={{fontWeight:600,color:T.text}}><span style={{color:kleur}}>●</span> {b.kop}</div>
          {(b.lokprijs!=null||b.markt!=null)&&(
            <div>
              Verkoopprijs: <strong>{b.lokprijs!=null&&b.markt!=null&&b.lokprijs<b.markt?`${euro(b.lokprijs)} – ${euro(b.markt)}`:euro(b.lokprijs??b.markt)}</strong>
              <span style={{color:T.muted}}> {b.lokprijs!=null&&b.markt!=null?"(lokprijs – markt)":b.lokprijs!=null?"(lokprijs)":"(markt — geen motoren met meer km gevonden)"}</span>
            </div>
          )}
          {b.kleur==="geel"&&b.advies!=null&&(
            <div>Advies: zak naar <strong>{euro(b.advies)}</strong>{b.minimum!=null?<span style={{color:T.muted}}> · jouw minimum {euro(b.minimum)}</span>:null}</div>
          )}
          {b.kleur==="rood"&&<div style={{color:T.red}}>Zak hooguit naar je minimum: <strong>{euro(b.minimum)}</strong> (inkoop + {euro(MIN_MARGE)}).</div>}
          {b.goedkoper>0&&<div style={{color:T.muted}}>{b.goedkoper} met vergelijkbare km goedkoper aangeboden.</div>}
          {b.kleur==="grijs"&&!groepen.length&&pc.zelfde_bouwjaar>0&&(
            <div style={{color:T.muted}}>{pc.zelfde_bouwjaar} advertentie{pc.zelfde_bouwjaar===1?"":"s"} uit {m.bouwjaar}, maar geen met een vergelijkbare of hogere km-stand.</div>
          )}
          <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center",color:T.muted}}>
            {groepen.length>0&&(
              <details>
                <summary style={{cursor:"pointer"}}>Motoren bekijken</summary>
                {groepen.map(([titel,lijst])=>(
                  <div key={titel} style={{display:"flex",flexDirection:"column",gap:2,margin:"4px 0"}}>
                    <div style={{fontSize:10,textTransform:"uppercase",letterSpacing:0.5}}>{titel}</div>
                    {lijst.map((c,i)=>(
                      <a key={i} href={veiligeUrl(c.url||pc.mo_url)||undefined} target="_blank" rel="noopener noreferrer" style={{color:T.text,textDecoration:"none"}}>
                        {euro(c.prijs)} · {km(c.km)} · {c.dealer||"onbekend"} ↗
                      </a>
                    ))}
                  </div>
                ))}
              </details>
            )}
            {veiligeUrl(pc.mo_url)&&<a href={veiligeUrl(pc.mo_url)} target="_blank" rel="noopener noreferrer" style={{color:T.muted}}>Motoroccasion ↗</a>}
            {pc.mo_model&&<span>vergeleken met {pc.mo_model} {m.bouwjaar}</span>}
          </div>
        </>
      )}
      {marge!=null&&(
        <div style={{color:marge<MIN_MARGE?T.red:T.muted}}>
          Marge nu: {euro(marge)}{marge<MIN_MARGE?` — onder je minimum van ${euro(MIN_MARGE)}`:""}
        </div>
      )}
      {m.inkoopprijs==null&&<div style={{color:T.muted}}>Vul de inkoopprijs in (Wijzigen) voor je minimumprijs.</div>}
      {fout&&<div style={{color:T.red}}>{fout}</div>}
    </div>
  );
}

// Het verkoopproces van een voorraadmotor, altijd in dezelfde stappen:
//  1. Motor verkopen: klant, extra's en "Overige extra's" → verkoop() (voorraad op verkocht,
//     klantmotor met servicehistorie, extra's in motor_verkoop_extras)
//  2. Afspraak "Motor klaarmaken" (opmerkingen vooraf ingevuld met de gekozen extra's)
//  3. Afspraak "Afhalen / afleveren"
// Gebruikt vanuit Voorraad (knop Verkopen) en vanuit Klant toevoegen (motor uit voorraad).
// Met klantId staat de klant vast (net aangemaakt). onKlaar: proces klaar of afgebroken.
function VerkoopProces({motor, klanten=[], klantId:vasteKlantId="", klantNaam="", klantNotitie="", verkoopExtras=[], onVerkoop, onKlaar,
  afspraken=[], onAddAfspraak=()=>{}, geslotenDagen=[], openingstijden=null, afspraakSoorten=[], klussen=[],
  onAddKlus=async()=>{}, medewerkers=[], afspraakCategorieen=[]}){
  const [klantId,setKlantId]=useState(vasteKlantId||"");
  const [keuze,setKeuze]=useState([]);   // gekozen extra's
  const [overig,setOverig]=useState(""); // "Overige extra's"
  const [bezig,setBezig]=useState(false);
  const [naVerkoop,setNaVerkoop]=useState(null); // { motorId, stap: "klaarmaken" | "afhaal", opmerking }
  const nietAanbieden=Array.isArray(motor.extras_niet_aanbieden)?motor.extras_niet_aanbieden:[];
  const aangeboden=verkoopExtras.filter(x=>!nietAanbieden.includes(x));
  const heeftAl=verkoopExtras.filter(x=>nietAanbieden.includes(x));
  const toggleKeuze=(naam)=>setKeuze(p=>p.includes(naam)?p.filter(x=>x!==naam):[...p,naam]);
  const sluit=()=>{if(!bezig) onKlaar();};
  const afhaalCat=(afspraakCategorieen||[]).find(c=>/afhaal|aflever/i.test(c.naam||""))?.naam||"";
  const afspraakProps={afspraken, klanten, voorraad:[], geslotenDagen, openingstijden, afspraakSoorten, klussen, onAddKlus, medewerkers, afspraakCategorieen,
    initialModus:"bestaand", initialSelKlantId:klantId, klantVergrendeld:true};

  const verkopen=async()=>{
    if(!klantId||bezig) return;
    // In de volgorde van de lijst, niet in de volgorde van aanklikken
    const extras={extras:aangeboden.filter(x=>keuze.includes(x)),overig:overig.trim()};
    setBezig(true);
    let nieuweMotor=null;
    try{ nieuweMotor=await onVerkoop(motor,klantId,extras); }
    finally{ setBezig(false); }
    if(!nieuweMotor){ onKlaar(); return; } // mislukt: de melding is al getoond
    const tekst=verkoopExtrasTekst(extras);
    setNaVerkoop({motorId:nieuweMotor.id,stap:"klaarmaken",opmerking:tekst?`Extra's: ${tekst}`:""});
  };

  // Elke stap een eigen key: anders hergebruikt React het formulier van de vorige afspraak
  if(naVerkoop?.stap==="klaarmaken") return(
    <AfspraakModal key="klaarmaken" {...afspraakProps} initialMotorId={naVerkoop.motorId}
      titel="MOTOR KLAARMAKEN — AFSPRAAK 1 VAN 2" initialOpmerking={naVerkoop.opmerking||""}
      infoBanner={<>De motor is toegewezen aan de klant. <strong>Plan eerst het klaarmaken</strong> in (poetsen, controle, kleine klussen, extra's monteren). Sla over met “Annuleer” als er niets klaargemaakt hoeft te worden.</>}
      onSave={f=>{onAddAfspraak(f);setNaVerkoop(p=>({...p,stap:"afhaal"}));}}
      onClose={()=>setNaVerkoop(p=>({...p,stap:"afhaal"}))}/>
  );
  if(naVerkoop?.stap==="afhaal") return(
    <AfspraakModal key="afhaal" {...afspraakProps} initialMotorId={naVerkoop.motorId}
      initialVrijeTijd initialDuur="1" initialCategorie={afhaalCat}
      titel="AFHALEN / AFLEVEREN — AFSPRAAK 2 VAN 2"
      infoBanner={<>Plan nu de <strong>afhaal/aflevering</strong>. Dit is meestal kort en mag <strong>even tussendoor</strong> — kies een vrij tijdstip, ook als het dagdeel al vol staat.</>}
      onSave={f=>{onAddAfspraak(f);onKlaar();}}
      onClose={onKlaar}/>
  );

  const vasteKlant=vasteKlantId?(klanten.find(k=>k.id===vasteKlantId)?.naam||klantNaam||"Klant"):null;
  return(
    <Modal title="MOTOR VERKOPEN" onClose={sluit}>
      <div style={{marginBottom:16,padding:14,background:T.surf2,borderRadius:4}}>
        <div style={{fontSize:14,fontWeight:500}}>{motor.merk} {motor.model} — {motor.kenteken}</div>
        <div style={{fontSize:12,color:T.muted,marginTop:4}}>Vraagprijs: €{(motor.prijs??0).toLocaleString()}</div>
      </div>
      <Field label="Verkopen aan">
        {vasteKlant?(
          <div style={{...s.input,display:"flex",alignItems:"center",gap:8}}>
            <span style={{color:T.green}}>✓</span><span>{vasteKlant}</span>
            {klantNotitie&&<span style={{marginLeft:"auto",fontSize:11,color:T.muted}}>{klantNotitie}</span>}
          </div>
        ):(
          <select style={s.input} value={klantId} onChange={e=>setKlantId(e.target.value)}>
            <option value="">— Selecteer klant —</option>
            {klanten.map(k=><option key={k.id} value={k.id}>{k.naam}</option>)}
          </select>
        )}
      </Field>
      <Field label="Extra's">
        {aangeboden.length>0?(
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))",gap:"2px 12px"}}>
            {aangeboden.map(naam=>(
              <label key={naam} style={{display:"flex",alignItems:"center",gap:8,padding:"6px 0",cursor:"pointer",userSelect:"none",fontSize:13}}>
                <input type="checkbox" checked={keuze.includes(naam)} onChange={()=>toggleKeuze(naam)} style={{accentColor:T.accent,width:15,height:15,flexShrink:0}}/>
                <span>{naam}</span>
              </label>
            ))}
          </div>
        ):(
          <div style={{fontSize:12,color:T.muted}}>{verkoopExtras.length?"Voor deze motor worden geen extra's aangeboden.":"Nog geen extra's ingesteld (Instellingen → Extra's bij verkoop)."}</div>
        )}
        {heeftAl.length>0&&<div style={{fontSize:11,color:T.muted,marginTop:6}}>Heeft de motor al: {heeftAl.join(", ")}</div>}
      </Field>
      <Field label="Overige extra's">
        <input style={s.input} value={overig} onChange={e=>setOverig(e.target.value)} placeholder="Bijv. topkoffer monteren, extra sleutel…"/>
      </Field>
      <div style={{fontSize:11,color:T.muted}}>Na het verkopen plan je het klaarmaken en het afhalen/afleveren.</div>
      <ModalFooter onClose={sluit} label={bezig?"Bezig…":"Verkopen"} disabled={!klantId||bezig} onClick={verkopen}/>
    </Modal>
  );
}

function VoorraadPage({showroom,onAddMotor,onEditMotor,klanten,onVerkoop,onDelete,onToggleStatus,onCheckPrijs=async()=>{},onTerugkopen=()=>{},afspraken,onAddAfspraak,onDeleteAfspraak,geslotenDagen=[],openingstijden=null,producten=[],onAddProduct,onUpdateProduct,onDeleteProduct,onVerkocht,afspraakSoorten=[],klussen=[],onAddKlus=async()=>{},medewerkers=[],afspraakCategorieen=[],verkoopExtras=[]}){
  const [modal,setModal]=useState(null);
  const [verkoopMotor,setVerkoopMotor]=useState(null);
  const [lichtbakFoto,setLichtbakFoto]=useState(null);
  const [delMotor,setDelMotor]=useState(null);
  const [terugkoopMotor,setTerugkoopMotor]=useState(null);
  const [editMotor,setEditMotor]=useState(null);
  const [proefritMotor,setProefritMotor]=useState(null);
  const [internAfspraakMotor,setInternAfspraakMotor]=useState(null);
  const [menuMotorId,setMenuMotorId]=useState(null);
  const [proefritConfirm,setProefritConfirm]=useState(null); // { motor, afspraak }
  const [historieMotor,setHistorieMotor]=useState(null);
  const [subTab,setSubTab]=useState("motoren"); // "motoren" | "onderdelen" | "accessoires"
  const [productModal,setProductModal]=useState(null); // null | { categorie, product? }
  const [delProduct,setDelProduct]=useState(null);
  const [meerdaagseMotor,setMeerdaagseMotor]=useState(null);

  return(
    <div>
      {/* Tab switcher */}
      <div style={{display:"flex",gap:0,marginBottom:20,border:`1px solid ${T.border}`,borderRadius:6,overflow:"hidden",alignSelf:"flex-start",width:"fit-content"}}>
        {[["motoren","Motoren"],["onderdelen","Onderdelen"],["accessoires","Accessoires"]].map(([id,label])=>(
          <button key={id} onClick={()=>setSubTab(id)}
            style={{padding:"9px 20px",background:subTab===id?T.accent:"transparent",color:subTab===id?"#fff":T.muted,border:"none",borderRight:id!=="accessoires"?`1px solid ${T.border}`:"none",cursor:"pointer",fontFamily:"Barlow, sans-serif",fontWeight:subTab===id?600:400,fontSize:13,transition:"background 0.15s"}}>
            {label}
          </button>
        ))}
      </div>

      {/* ── Motoren tab ── */}
      {subTab==="motoren"&&(
        <div>
          <div style={{display:"flex",justifyContent:"flex-end",marginBottom:16}}>
            <button style={s.btn} onClick={()=>setModal("add")}>+ Motor Toevoegen</button>
          </div>
          {showroom.length===0&&<div style={{color:T.muted,fontSize:13,textAlign:"center",marginTop:60}}>Geen motors in voorraad</div>}
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(300px,1fr))",gap:14}}>
            {showroom.map(m=>{
              const fotos = Array.isArray(m.fotos) ? m.fotos : [];
              const vbJaren = bandLeeftijd(m.voorband_datum);
              const abJaren = bandLeeftijd(m.achterband_datum);
              const vbStatus = bandStatus(vbJaren);
              const abStatus = bandStatus(abJaren);
              return(
                <div key={m.id} style={s.card}>
                  {/* Foto strip */}
                  {fotos.length>0&&(
                    <div style={{display:"flex",gap:6,overflowX:"auto",marginBottom:12,marginLeft:-20,marginRight:-20,paddingLeft:20,paddingRight:20,paddingBottom:2}}>
                      {fotos.map((url,i)=>(
                        <img key={i} src={clImg(url,400)} alt="" onClick={()=>setLichtbakFoto(url)}
                          style={{height:130,width:"auto",objectFit:"cover",borderRadius:4,flexShrink:0,cursor:"pointer",border:`1px solid ${T.border}`}}/>
                      ))}
                    </div>
                  )}
                  {fotos.length===0&&(
                    <div style={{height:90,background:T.surf2,borderRadius:4,marginBottom:12,display:"flex",alignItems:"center",justifyContent:"center",color:T.muted,fontSize:12}}>Geen foto's</div>
                  )}

                  {/* Motor info */}
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:6}}>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:700,fontSize:18}}>{m.merk} {m.model}</div>
                      <div style={{display:"flex",flexWrap:"wrap",gap:6,alignItems:"center",marginTop:4}}>
                        <span style={{display:"inline-block",padding:"2px 8px",borderRadius:3,fontSize:12,fontWeight:700,background:`${T.yellow}15`,color:T.text,border:`1px solid ${T.yellow}70`,fontFamily:"Barlow Condensed, sans-serif",letterSpacing:1}}>{m.kenteken}</span>
                        {m.chassis_nummer&&(
                          <span style={{fontSize:11,color:T.muted,fontFamily:"Barlow Condensed, sans-serif",letterSpacing:0.5}}>
                            {m.chassis_nummer.slice(0,-4)}<span style={{color:T.yellow,fontWeight:700}}>{m.chassis_nummer.slice(-4)}</span>
                          </span>
                        )}
                        {m.status==="gereserveerd"&&<span style={{...s.badge(T.yellow),fontSize:10}}>Gereserveerd</span>}
                        {m.status==="niet_beschikbaar"&&<span style={{...s.badge(T.muted),fontSize:10}}>Niet beschikbaar</span>}
                        {m.verkocht_op&&<span style={{...s.badge(T.green),fontSize:10}}>Verkocht</span>}
                      </div>
                    </div>
                    <div style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:800,fontSize:22,color:m.verkocht_op?T.green:T.accent,flexShrink:0}}>{m.verkocht_op?"Verkocht":`€${m.prijs?.toLocaleString()}`}</div>
                  </div>
                  <div style={{fontSize:12,color:T.muted,lineHeight:1.8,marginBottom:10}}>
                    {m.bouwjaar} · {kmTekst(m.km??0, m.km_eenheid)} · Binnen: {m.datum_in}
                  </div>
                  {m.interne_opmerking&&(
                    <div style={{display:"flex",gap:6,padding:"6px 10px",background:`${T.yellow}12`,border:`1px solid ${T.yellow}50`,borderRadius:4,marginBottom:10,fontSize:12,color:T.text,whiteSpace:"pre-wrap"}}>
                      <span>📝</span><span>{m.interne_opmerking}</span>
                    </div>
                  )}

                  {/* Klus voortgang */}
                  {(()=>{
                    const openKlus=klussen.find(k=>k.voorraad_motor_id===m.id&&k.status==="open");
                    if(!openKlus) return null;
                    const sessies=(afspraken||[]).filter(a=>a.klus_id===openKlus.id);
                    const afgewerkt=sessies.filter(a=>a.status==="afgewerkt").reduce((s,a)=>s+(parseInt(a.duur)||0),0);
                    const gepland=sessies.filter(a=>a.status!=="afgewerkt"&&a.status!=="geannuleerd").reduce((s,a)=>s+(parseInt(a.duur)||0),0);
                    return(
                      <div onClick={()=>setMeerdaagseMotor(m)} title="Sessie toevoegen aan deze klus" style={{display:"flex",alignItems:"center",gap:6,padding:"6px 10px",background:`${T.accent}10`,border:`1px solid ${T.accent}30`,borderRadius:4,marginBottom:10,fontSize:12,cursor:"pointer"}}>
                        <span>🛠</span>
                        <span style={{color:T.text,fontWeight:600}}>{openKlus.titel}</span>
                        <span style={{color:T.muted}}>
                          · {afgewerkt}u afgewerkt{gepland>0?`, ${gepland}u gepland`:""}{openKlus.geschatte_uren?` / ${openKlus.geschatte_uren}u geschat`:""}
                        </span>
                      </div>
                    );
                  })()}

                  {/* Bandendatums */}
                  {(m.voorband_datum||m.achterband_datum||m.voorband_maat||m.achterband_maat)&&(
                    <div style={{background:T.surf2,borderRadius:4,padding:"8px 10px",marginBottom:10,fontSize:12}}>
                      {(m.voorband_datum||m.voorband_maat)&&(
                        <div style={{display:"flex",gap:6,alignItems:"center",marginBottom:(m.achterband_datum||m.achterband_maat)?4:0}}>
                          <span style={{color:T.muted,minWidth:70}}>Voorband:</span>
                          {m.voorband_maat&&<span style={{fontWeight:600,marginRight:4}}>{m.voorband_maat}</span>}
                          {m.voorband_datum&&<BandTag datum={m.voorband_datum}/>}
                        </div>
                      )}
                      {(m.achterband_datum||m.achterband_maat)&&(
                        <div style={{display:"flex",gap:6,alignItems:"center"}}>
                          <span style={{color:T.muted,minWidth:70}}>Achterband:</span>
                          {m.achterband_maat&&<span style={{fontWeight:600,marginRight:4}}>{m.achterband_maat}</span>}
                          {m.achterband_datum&&<BandTag datum={m.achterband_datum}/>}
                        </div>
                      )}
                    </div>
                  )}

                  {!m.verkocht_op&&<PrijscheckBlok motor={m} onCheck={onCheckPrijs}/>}

                  {/* Acties */}
                  <div style={{display:"flex",gap:8,marginBottom:10}}>
                    {!m.verkocht_op&&(
                      <button onClick={()=>setVerkoopMotor(m)} style={{...s.btnOutline,flex:1}}
                        disabled={m.status==="niet_beschikbaar"}>
                        Verkopen aan klant →
                      </button>
                    )}
                    {m.verkocht_op&&(
                      <button onClick={()=>setTerugkoopMotor(m)} style={{...s.btnGhost,flex:1,fontSize:12}}>
                        ↩ Terugkopen
                      </button>
                    )}
                    {!m.verkocht_op&&(
                      <button onClick={()=>{setProefritMotor(m);setMenuMotorId(null);}} title="Proefrit inboeken"
                        style={{padding:"8px 11px",background:"none",border:`1px solid ${T.green}`,borderRadius:3,color:T.green,cursor:"pointer",fontSize:16,fontFamily:"Barlow, sans-serif",flexShrink:0}}>
                        🏍
                      </button>
                    )}
                    <div style={{position:"relative",flexShrink:0}}>
                      <button onClick={()=>setMenuMotorId(v=>v===m.id?null:m.id)}
                        style={{padding:"8px 11px",background:"none",border:`1px solid ${T.border}`,borderRadius:3,color:T.muted,cursor:"pointer",fontSize:18,fontFamily:"Barlow, sans-serif",height:"100%",lineHeight:1}}>
                        ⋮
                      </button>
                      {menuMotorId===m.id&&(
                        <>
                          <div style={{position:"fixed",inset:0,zIndex:99}} onClick={()=>setMenuMotorId(null)}/>
                          <div style={{position:"absolute",right:0,top:"100%",marginTop:4,background:T.surf2,border:`1px solid ${T.border}`,borderRadius:6,minWidth:200,zIndex:100,boxShadow:"0 4px 20px #0009",overflow:"hidden"}}>
                            <button onClick={()=>{setEditMotor(m);setMenuMotorId(null);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.text,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>Wijzigen</button>
                            {m.status!=="gereserveerd"&&(
                              <button onClick={()=>{onToggleStatus(m.id,"gereserveerd");setMenuMotorId(null);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.yellow,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>Reserveren</button>
                            )}
                            {m.status==="gereserveerd"&&(
                              <button onClick={()=>{
                                const pr=(afspraken||[]).find(a=>a.type==="proefrit"&&a.voorraad_motor_id===m.id);
                                if(pr){setProefritConfirm({motor:m,afspraak:pr});}
                                else{onToggleStatus(m.id,"beschikbaar");}
                                setMenuMotorId(null);
                              }} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.green,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>Terug beschikbaar</button>
                            )}
                            {m.status!=="gereserveerd"&&(
                              <button onClick={()=>{onToggleStatus(m.id,m.status==="beschikbaar"?"niet_beschikbaar":"beschikbaar");setMenuMotorId(null);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.muted,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>
                                {m.status==="beschikbaar"?"Uit verkoop halen":"Terug in verkoop"}
                              </button>
                            )}
                            <button onClick={()=>{setHistorieMotor(m);setMenuMotorId(null);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.text,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>Historie</button>
                            {!m.verkocht_op&&<button onClick={()=>{setInternAfspraakMotor(m);setMenuMotorId(null);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.text,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>Interne afspraak</button>}
                            {!m.verkocht_op&&<button onClick={()=>{setMeerdaagseMotor(m);setMenuMotorId(null);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.text,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>🛠 Meerdaagse klus</button>}
                            <button onClick={()=>{openOnderdelen({merk:m.merk,model:m.model,bouwjaar:m.bouwjaar,handmatig:m.onderdelen_link});setMenuMotorId(null);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.text,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>🔧 Onderdelen bestellen</button>
                            <div style={{height:1,background:T.border}}/>
                            <button onClick={()=>{setDelMotor(m);setMenuMotorId(null);}} style={{display:"block",width:"100%",padding:"11px 14px",background:"none",border:"none",color:T.red,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>Verwijderen</button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Platform knoppen */}
                  <div style={{borderTop:`1px solid ${T.border}`,paddingTop:10}}>
                    <div style={{fontSize:10,color:T.muted,letterSpacing:1,textTransform:"uppercase",marginBottom:8}}>Publiceren op</div>
                    <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                      {[{naam:"Motoroccasion.nl",kleur:"#1a6bc4"},{naam:"Autoscout24.nl",kleur:"#f50c30"},{naam:"Marktplaats.nl",kleur:"#ed7d00"}].map(p=>(
                        p.naam==="Autoscout24.nl"?(
                          <button key={p.naam} onClick={()=>openAutoScout(m)}
                            title="Opent AutoScout in een nieuw tabblad met de gegevens klaargezet. Ze staan ook op je klembord."
                            style={{padding:"6px 10px",fontSize:11,fontWeight:600,background:p.kleur,border:`1px solid ${p.kleur}`,borderRadius:3,color:"#fff",cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>
                            {p.naam} ↗
                          </button>
                        ):(
                          <button key={p.naam} title="Binnenkort beschikbaar"
                            style={{padding:"6px 10px",fontSize:11,fontWeight:600,background:"transparent",border:`1px solid ${T.border}`,borderRadius:3,color:T.muted,cursor:"not-allowed",fontFamily:"Barlow, sans-serif",opacity:0.6}}>
                            {p.naam} ↗
                          </button>
                        )
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {modal==="add"&&<VoorraadModal onSave={onAddMotor} onClose={()=>setModal(null)} verkoopExtras={verkoopExtras}/>}
          {editMotor&&<VoorraadEditModal motor={editMotor} onSave={onEditMotor} onClose={()=>setEditMotor(null)} verkoopExtras={verkoopExtras}/>}
          {proefritMotor&&<ProefritModal motor={proefritMotor} klanten={klanten} afspraken={afspraken||[]} geslotenDagen={geslotenDagen} openingstijden={openingstijden} onSave={f=>{onAddAfspraak(f);setProefritMotor(null);}} onClose={()=>setProefritMotor(null)}/>}
          {internAfspraakMotor&&<AfspraakModal afspraken={afspraken||[]} klanten={klanten} voorraad={showroom.filter(m=>!m.verkocht_op)} initialModus="intern" initialInternMotorId={internAfspraakMotor.id} geslotenDagen={geslotenDagen} openingstijden={openingstijden} afspraakSoorten={afspraakSoorten} klussen={klussen} onAddKlus={onAddKlus} medewerkers={medewerkers} afspraakCategorieen={afspraakCategorieen} onSave={f=>{onAddAfspraak(f);setInternAfspraakMotor(null);}} onClose={()=>setInternAfspraakMotor(null)}/>}
          {meerdaagseMotor&&(
            <AfspraakModal afspraken={afspraken||[]} klanten={klanten} voorraad={showroom.filter(m=>!m.verkocht_op)}
              initialModus="intern" initialInternMotorId={meerdaagseMotor.id} initialInternMotorType="voorraad" initialMeerdaagse={true}
              geslotenDagen={geslotenDagen} openingstijden={openingstijden} afspraakSoorten={afspraakSoorten} klussen={klussen} onAddKlus={onAddKlus} medewerkers={medewerkers} afspraakCategorieen={afspraakCategorieen}
              onSave={f=>{onAddAfspraak(f);setMeerdaagseMotor(null);}} onClose={()=>setMeerdaagseMotor(null)}/>
          )}

          {/* Lichtbak voor foto's */}
          {lichtbakFoto&&(
            <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.92)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:200,padding:20}} onClick={()=>setLichtbakFoto(null)}>
              <img src={clImg(lichtbakFoto,1600)} alt="" style={{maxWidth:"100%",maxHeight:"90vh",objectFit:"contain",borderRadius:4}}/>
              <button onClick={()=>setLichtbakFoto(null)} style={{position:"absolute",top:16,right:20,background:"none",border:"none",color:"#fff",fontSize:28,cursor:"pointer"}}>✕</button>
            </div>
          )}
        </div>
      )}

      {/* ── Onderdelen / Accessoires tab ── */}
      {(subTab==="onderdelen"||subTab==="accessoires")&&(
        <div>
          <div style={{display:"flex",justifyContent:"flex-end",marginBottom:16}}>
            <button style={s.btn} onClick={()=>setProductModal({categorie:subTab})}>+ {subTab==="onderdelen"?"Onderdeel":"Accessoire"} Toevoegen</button>
          </div>
          {(producten||[]).filter(p=>p.categorie===subTab&&(!p.fotos_bewaren_tot||p.fotos_bewaren_tot>TODAY)).length===0&&(
            <div style={{color:T.muted,fontSize:13,textAlign:"center",marginTop:60}}>
              Geen {subTab} toegevoegd
            </div>
          )}
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(260px,1fr))",gap:14}}>
            {(()=>{const zichtbareProducten=(producten||[]).filter(p=>p.categorie===subTab&&(!p.fotos_bewaren_tot||p.fotos_bewaren_tot>TODAY));return zichtbareProducten;})().map(prod=>{
              const fotos=Array.isArray(prod.fotos)?prod.fotos:[];
              return(
                <div key={prod.id} style={{...s.card,padding:0,overflow:"hidden"}}>
                  {fotos.length>0?(
                    <img src={clImg(fotos[0],400)} alt={prod.naam} style={{width:"100%",height:160,objectFit:"cover",display:"block",cursor:"pointer"}} onClick={()=>setLichtbakFoto(fotos[0])} />
                  ):(
                    <div style={{height:100,background:T.surf2,display:"flex",alignItems:"center",justifyContent:"center",color:T.muted,fontSize:12}}>Geen foto</div>
                  )}
                  <div style={{padding:"12px 14px"}}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:4}}>
                      <div style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:700,fontSize:17,lineHeight:1.2,flex:1}}>{prod.naam}</div>
                      <div style={{display:"flex",gap:4,flexShrink:0,marginLeft:6}}>
                        {prod.verkocht_op&&<span style={{...s.badge(T.red),fontSize:10}}>Verkocht</span>}
                        {!prod.actief&&!prod.verkocht_op&&<span style={{...s.badge(T.muted),fontSize:10}}>Niet beschikbaar</span>}
                      </div>
                    </div>
                    {prod.omschrijving&&<div style={{fontSize:12,color:T.muted,marginBottom:8,lineHeight:1.5}}>{prod.omschrijving}</div>}
                    <div style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:800,fontSize:20,color:T.accent,marginBottom:10}}>
                      {prod.prijs!=null?`€${prod.prijs.toLocaleString()}`:"—"}
                    </div>
                    <div style={{display:"flex",gap:8}}>
                      {!prod.verkocht_op&&!prod.fotos_bewaren_tot&&<button style={{...s.btn,background:T.green,fontSize:11,padding:"6px 10px"}} onClick={()=>onVerkocht(prod)}>Verkocht</button>}
                      <button onClick={()=>setProductModal({categorie:subTab,product:prod})} style={{...s.btnOutline,flex:1,fontSize:12}}>Wijzigen</button>
                      <button onClick={()=>setDelProduct(prod)} style={{padding:"7px 11px",background:"none",border:`1px solid ${T.red}30`,borderRadius:3,color:T.red,cursor:"pointer",fontSize:12,fontFamily:"Barlow, sans-serif"}}>Verwijderen</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {productModal&&(
            <ProductModal
              categorie={productModal.categorie}
              product={productModal.product||null}
              onSave={productModal.product ? (f=>onUpdateProduct(productModal.product.id,f)) : onAddProduct}
              onClose={()=>setProductModal(null)}
            />
          )}
          {delProduct&&(
            <Modal title="VERWIJDEREN" onClose={()=>setDelProduct(null)}>
              <div style={{marginBottom:16,fontSize:14}}>Weet je zeker dat je <strong>{delProduct.naam}</strong> wilt verwijderen?</div>
              <ModalFooter onClose={()=>setDelProduct(null)} label="Verwijderen" danger onSave={()=>{onDeleteProduct(delProduct);setDelProduct(null);}}/>
            </Modal>
          )}
          {lichtbakFoto&&(
            <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.92)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:200,padding:20}} onClick={()=>setLichtbakFoto(null)}>
              <img src={clImg(lichtbakFoto,1600)} alt="" style={{maxWidth:"100%",maxHeight:"90vh",objectFit:"contain",borderRadius:4}}/>
              <button onClick={()=>setLichtbakFoto(null)} style={{position:"absolute",top:16,right:20,background:"none",border:"none",color:"#fff",fontSize:28,cursor:"pointer"}}>✕</button>
            </div>
          )}
        </div>
      )}

      {/* Confirm dialogs — buiten tab condities zodat ze altijd renderen */}
      {/* Verkoopproces: klant + extra's → verkopen → klaarmaken → afhalen (zie VerkoopProces) */}
      {verkoopMotor&&(
        <VerkoopProces motor={verkoopMotor} klanten={klanten} verkoopExtras={verkoopExtras} onVerkoop={onVerkoop}
          onKlaar={()=>setVerkoopMotor(null)} afspraken={afspraken||[]} onAddAfspraak={onAddAfspraak}
          geslotenDagen={geslotenDagen} openingstijden={openingstijden} afspraakSoorten={afspraakSoorten}
          klussen={klussen} onAddKlus={onAddKlus} medewerkers={medewerkers} afspraakCategorieen={afspraakCategorieen}/>
      )}

      {delMotor&&(
        <Modal title="MOTOR VERWIJDEREN" onClose={()=>setDelMotor(null)}>
          <div style={{padding:"14px 0 10px"}}>
            <div style={{fontSize:14,marginBottom:6}}>{delMotor.merk} {delMotor.model} — <span style={{fontFamily:"Barlow Condensed, sans-serif",letterSpacing:1}}>{delMotor.kenteken}</span></div>
            <div style={{fontSize:13,color:T.muted}}>
              Dit verwijdert de motor uit de voorraad.
              {(delMotor.fotos||[]).length>0&&<> De {delMotor.fotos.length} foto{delMotor.fotos.length>1?"'s":""} worden ook verwijderd uit Cloudinary.</>}
            </div>
          </div>
          <div style={{display:"flex",gap:8,justifyContent:"flex-end",marginTop:16}}>
            <button onClick={()=>setDelMotor(null)} style={{...s.btnOutline,padding:"8px 14px"}}>Annuleer</button>
            <button onClick={()=>{onDelete(delMotor);setDelMotor(null);}} style={{background:T.red,color:"#fff",border:"none",borderRadius:3,padding:"8px 16px",fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",fontWeight:600}}>
              Ja, verwijderen
            </button>
          </div>
        </Modal>
      )}

      {terugkoopMotor&&(
        <Modal title="MOTOR TERUGKOPEN" onClose={()=>setTerugkoopMotor(null)}>
          <div style={{marginBottom:16,padding:14,background:T.surf2,borderRadius:4}}>
            <div style={{fontSize:14,fontWeight:500}}>{terugkoopMotor.merk} {terugkoopMotor.model} — {terugkoopMotor.kenteken}</div>
            {terugkoopMotor.verkocht_aan&&(()=>{const k=klanten.find(x=>x.id===terugkoopMotor.verkocht_aan);return k?<div style={{fontSize:12,color:T.muted,marginTop:4}}>Verkocht aan: {k.naam}</div>:null;})()}
            <div style={{fontSize:12,color:T.muted,marginTop:4}}>Verkocht op: {terugkoopMotor.verkocht_op}</div>
          </div>
          <div style={{fontSize:13,color:T.text,lineHeight:1.7,marginBottom:16}}>
            De motor wordt teruggezet in de voorraad als <strong>Beschikbaar</strong>. De foto's blijven behouden. De koppeling met de klant wordt verwijderd.
          </div>
          <div style={{display:"flex",gap:8,justifyContent:"flex-end"}}>
            <button onClick={()=>setTerugkoopMotor(null)} style={{...s.btnGhost,width:"auto"}}>Annuleer</button>
            <button onClick={()=>{onTerugkopen(terugkoopMotor);setTerugkoopMotor(null);}} style={{...s.btn,background:T.green}}>
              ↩ Terugkopen
            </button>
          </div>
        </Modal>
      )}

      {proefritConfirm&&(
        <Modal title="PROEFRIT ANNULEREN?" onClose={()=>setProefritConfirm(null)}>
          <div style={{fontSize:13,color:T.muted,marginBottom:12}}>
            De motor <strong style={{color:T.text}}>{proefritConfirm.motor.merk} {proefritConfirm.motor.model}</strong> is gereserveerd voor een proefrit:
          </div>
          <div style={{padding:"12px 14px",background:T.surf2,borderRadius:4,marginBottom:14}}>
            <div style={{fontSize:14,fontWeight:600,color:T.text}}>{proefritConfirm.afspraak.naam||proefritConfirm.afspraak.klant}</div>
            <div style={{fontSize:13,color:T.muted,marginTop:4}}>
              {proefritConfirm.afspraak.datum} om {proefritConfirm.afspraak.tijd}
            </div>
          </div>
          <div style={{fontSize:13,color:T.text,marginBottom:4}}>
            Weet je zeker dat je de proefrit van <strong>{proefritConfirm.afspraak.naam||proefritConfirm.afspraak.klant}</strong> op <strong>{proefritConfirm.afspraak.datum}</strong> om <strong>{proefritConfirm.afspraak.tijd}</strong> wilt annuleren?
          </div>
          <div style={{fontSize:12,color:T.muted,marginBottom:20}}>De motor wordt daarna automatisch weer beschikbaar.</div>
          <div style={{display:"flex",gap:8,justifyContent:"flex-end",paddingTop:16,borderTop:`1px solid ${T.border}`}}>
            <button style={s.btnGhost} onClick={()=>setProefritConfirm(null)}>Behoud proefrit</button>
            <button style={{background:T.red,color:"#fff",border:"none",borderRadius:4,padding:"9px 16px",fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}
              onClick={()=>{onDeleteAfspraak(proefritConfirm.afspraak.id);setProefritConfirm(null);}}>
              Ja, annuleer proefrit
            </button>
          </div>
        </Modal>
      )}

      {historieMotor&&(
        <Modal title={`HISTORIE — ${historieMotor.merk} ${historieMotor.model}`} onClose={()=>setHistorieMotor(null)}>
          <div style={{fontSize:12,color:T.muted,marginBottom:14,fontFamily:"Barlow Condensed, sans-serif",letterSpacing:1}}>{historieMotor.kenteken}</div>
          {(historieMotor.service||[]).length===0?(
            <div style={{fontSize:13,color:T.muted,padding:"20px 0",textAlign:"center"}}>Geen servicehistorie geregistreerd</div>
          ):(
            [...(historieMotor.service||[])].sort((a,b)=>b.datum.localeCompare(a.datum)).map(sv=>(
              <div key={sv.id} style={{padding:"12px 0",borderBottom:`1px solid ${T.border}`}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
                  <span style={{fontSize:13,fontWeight:600,color:T.accent}}>{sv.datum}</span>
                  {sv.km&&<span style={{fontSize:12,color:T.muted}}>{sv.km.toLocaleString()} km</span>}
                </div>
                <div style={{fontSize:13,color:T.text,lineHeight:1.5}}>{sv.omschrijving}</div>
                {(sv.voorband_datum||sv.achterband_datum)&&(
                  <div style={{fontSize:11,color:T.muted,marginTop:4}}>
                    {sv.voorband_datum&&<span>Voorband: {sv.voorband_datum} </span>}
                    {sv.achterband_datum&&<span>Achterband: {sv.achterband_datum}</span>}
                  </div>
                )}
              </div>
            ))
          )}
          <div style={{marginTop:14,display:"flex",justifyContent:"flex-end"}}>
            <button onClick={()=>setHistorieMotor(null)} style={{...s.btnGhost,width:"auto",padding:"8px 16px"}}>Sluiten</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function AfwerkModal({afspraak, klanten, voorraad=[], onSave, onClose}){
  const sjabloon = useContext(OnderhoudSjabloonContext);
  const klant = (klanten||[]).find(k=>k.id===afspraak.klant_id);
  const klantMotoren = klant?.motoren || [];
  const voorraadMotor = afspraak.voorraad_motor_id ? (voorraad||[]).find(m=>m.id===afspraak.voorraad_motor_id) : null;

  const [motorId, setMotorId] = useState(afspraak.motor_id || (klantMotoren.length===1?klantMotoren[0].id:""));
  const [vbVervangen, setVbVervangen] = useState(false);
  const [abVervangen, setAbVervangen] = useState(false);
  const [f,setF]=useState({
    datum: TODAY,
    km: "",
    omschrijving: [afspraak.soort||"", afspraak.opmerking||afspraak.omschrijving||""].filter(Boolean).join(" — "),
    voorband_datum: "",
    achterband_datum: "",
    interne_opmerking: afspraak.interne_opmerking||"",
  });
  const set=k=>e=>setF(p=>({...p,[k]:e.target.value}));

  // Is de onderhoudslijst ingevuld? Dan de uitgevoerde werkzaamheden en km-stand daaruit
  // aanvullen (alleen zolang je die velden zelf nog niet hebt aangepast).
  const [uitLijst,setUitLijst]=useState(false);
  const beginOmschrijving=useRef(f.omschrijving);
  useEffect(()=>{
    let weg=false;
    laadOnderhoudslijst(afspraak.id).then(({data})=>{
      if(weg) return;
      const bron=leesReservekopie(afspraak.id)?.lijst||data?.lijst;
      if(!bron) return;
      const l=bouwLijst(bron,sjabloon,afspraak);
      if(!isIngevuld(l)) return;
      const tekst=samenvatting(l);
      const km=l.km_eenheid==="km"?String(l.km||"").replace(/\D/g,""):"";
      setF(p=>({...p,
        // de lijst zegt wat er écht is gedaan; de gevraagde soort (bv. "Voorband vervangen") niet herhalen
        omschrijving:p.omschrijving===beginOmschrijving.current&&tekst?tekst:p.omschrijving,
        km:p.km||km,
      }));
      setUitLijst(true);
    }).catch(()=>{});
    return ()=>{weg=true;};
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[afspraak.id]);

  // Geen motor = intern zonder gekoppelde motor → alleen opmerkingen
  const noMotorMode = !voorraadMotor && klantMotoren.length===0 && !afspraak.motor_id;

  // Toon banden-sectie alleen als soort band-werkzaamheden bevat
  const soortText = (afspraak.soort||"").toLowerCase();
  const showBanden = !noMotorMode && (soortText.includes("band") || soortText.includes("wisseling"));

  const geselecteerdeMotor = voorraadMotor || klantMotoren.find(m=>m.id===motorId);

  const toggleVb = (checked) => {
    setVbVervangen(checked);
    setF(p=>({...p, voorband_datum: checked ? (geselecteerdeMotor?.voorband_datum||"") : ""}));
  };
  const toggleAb = (checked) => {
    setAbVervangen(checked);
    setF(p=>({...p, achterband_datum: checked ? (geselecteerdeMotor?.achterband_datum||"") : ""}));
  };

  const wisselMotor = (id) => {
    setMotorId(id);
    setVbVervangen(false);
    setAbVervangen(false);
    setF(p=>({...p,voorband_datum:"",achterband_datum:""}));
  };

  const kanOpslaan = noMotorMode ? true : f.omschrijving.trim().length > 0;

  return(
    <Modal title="AFSPRAAK AFWERKEN" onClose={onClose}>
      {/* Context info */}
      {klant&&<div style={{fontSize:13,color:T.muted,marginBottom:14}}>{klant.naam}{afspraak.soort&&<> · <span style={{color:T.text}}>{afspraak.soort}</span></>}</div>}
      {voorraadMotor&&<div style={{fontSize:13,color:T.muted,marginBottom:14}}>🏍 {voorraadMotor.merk} {voorraadMotor.model} — <span style={{fontFamily:"Barlow Condensed, sans-serif",letterSpacing:1}}>{voorraadMotor.kenteken}</span></div>}

      {/* No-motor mode: alleen opmerkingen opslaan op de afspraak */}
      {noMotorMode ? (
        <>
          <Field label="Datum afgewerkt"><input style={s.input} type="date" value={f.datum} onChange={set("datum")}/></Field>
          <Field label="Opmerkingen">
            <textarea style={{...s.input,height:120,resize:"none"}} value={f.interne_opmerking} onChange={set("interne_opmerking")} placeholder="Notities, bevindingen, resultaat van de werkzaamheden..."/>
          </Field>
        </>
      ) : (
        <>
          {/* Motor dropdown voor klant-afspraken */}
          {klantMotoren.length > 0 && (
            <Field label="Motor">
              <select style={s.input} value={motorId} onChange={e=>wisselMotor(e.target.value)}>
                <option value="">— selecteer motor —</option>
                {klantMotoren.map(m=>(
                  <option key={m.id} value={m.id}>{m.merk} {m.model} ({m.kenteken})</option>
                ))}
              </select>
            </Field>
          )}

          <Grid2>
            <Field label="Datum afgewerkt"><input style={s.input} type="date" value={f.datum} onChange={set("datum")}/></Field>
            <Field label="Kilometerstand bij beurt"><input style={s.input} type="number" value={f.km} onChange={set("km")} placeholder="15500"/></Field>
          </Grid2>

          <Field label="Uitgevoerde werkzaamheden *">
            <textarea style={{...s.input,height:uitLijst?150:100,resize:"vertical"}} value={f.omschrijving} onChange={set("omschrijving")} placeholder="Beschrijving van de uitgevoerde werkzaamheden..."/>
            {uitLijst&&<div style={{fontSize:11,color:T.muted,marginTop:4}}>📋 Aangevuld vanuit de onderhoudslijst. De klant ziet deze tekst in de onderhoudshistorie.</div>}
          </Field>

          {/* Banden sectie: alleen tonen als soort band-werkzaamheden bevat */}
          {showBanden && (
            <>
              <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0"}}/>
              <div style={s.sectionLabel}>Banden vervangen?</div>
              <div style={{display:"flex",flexDirection:"column",gap:12,marginBottom:4}}>
                <div>
                  <label style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer",userSelect:"none"}}>
                    <input type="checkbox" checked={vbVervangen} onChange={e=>toggleVb(e.target.checked)} style={{width:15,height:15,cursor:"pointer"}}/>
                    <span style={{fontSize:13,fontWeight:500}}>Voorband vervangen</span>
                  </label>
                  {vbVervangen&&(
                    <div style={{marginTop:8,marginLeft:23}}>
                      <Field label="Productiedatum nieuwe voorband">
                        <BandInput value={f.voorband_datum} onChange={v=>setF(p=>({...p,voorband_datum:v}))}/>
                      </Field>
                    </div>
                  )}
                </div>
                <div>
                  <label style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer",userSelect:"none"}}>
                    <input type="checkbox" checked={abVervangen} onChange={e=>toggleAb(e.target.checked)} style={{width:15,height:15,cursor:"pointer"}}/>
                    <span style={{fontSize:13,fontWeight:500}}>Achterband vervangen</span>
                  </label>
                  {abVervangen&&(
                    <div style={{marginTop:8,marginLeft:23}}>
                      <Field label="Productiedatum nieuwe achterband">
                        <BandInput value={f.achterband_datum} onChange={v=>setF(p=>({...p,achterband_datum:v}))}/>
                      </Field>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          <div style={{borderTop:`1px solid ${T.border}`,margin:"14px 0"}}/>
          <div style={s.sectionLabel}>Interne opmerking (niet zichtbaar voor klant)</div>
          <textarea style={{...s.input,height:70,resize:"none"}} value={f.interne_opmerking} onChange={set("interne_opmerking")} placeholder="Bijv. technische bevindingen, aandachtspunten voor volgende keer..."/>
        </>
      )}

      <ModalFooter onClose={onClose} label="Afwerken & Opslaan"
        onClick={()=>{if(kanOpslaan){onSave({motorId,voorraadMotorId:voorraadMotor?.id||null,afspraakId:afspraak.id,...f});onClose();}}}/>
    </Modal>
  );
}

// ── Onderhoudslijst ──────────────────────────────────────────────────────────
// Bij een afspraak: punten afvinken (oké / advies / vervangen / n.v.t.), groot onderhoud,
// werkzaamheden, km-stand en opmerkingen. Wordt direct opgeslagen (tabel onderhoudslijsten),
// met een reservekopie op het apparaat zolang opslaan niet lukt. Logica: lib/onderhoudslijst.js.
// Het sjabloon (Instellingen) komt via context, zodat niet elk scherm het hoeft door te geven.
const OnderhoudSjabloonContext = createContext(STANDAARD_SJABLOON);
const STATUS_KLEUR = {oke:"#16A34A", advies:"#D97706", vervangen:"#2563EB", nvt:"#767676"};

const laadOnderhoudslijst = async (afspraakId) => {
  const sb = (await import("../lib/supabase.js")).supabase;
  return sb.from("onderhoudslijsten").select("lijst,bijgewerkt_op").eq("afspraak_id",afspraakId).maybeSingle();
};
const bewaarOnderhoudslijst = async (afspraakId, lijst) => {
  const sb = (await import("../lib/supabase.js")).supabase;
  return sb.from("onderhoudslijsten").upsert({afspraak_id:afspraakId, lijst, bijgewerkt_op:new Date().toISOString()});
};

function OnderhoudslijstModal({afspraak, motor, klantNaam, onClose}){
  const sjabloon=useContext(OnderhoudSjabloonContext);
  const [lijst,setLijst]=useState(null);
  const [status,setStatus]=useState("laden"); // laden | laadfout | ok | wijziging | bezig | fout
  const [herlaad,setHerlaad]=useState(0);
  const timer=useRef(null);
  const teBewaren=useRef(null); // laatste versie die nog niet in de database staat
  const versie=useRef(0);
  const bezig=useRef(false);

  const bewaar=async()=>{
    clearTimeout(timer.current); timer.current=null;
    const l=teBewaren.current; if(!l) return;
    const v=versie.current;
    bezig.current=true; setStatus("bezig");
    let error=null;
    try{ ({error}=await bewaarOnderhoudslijst(afspraak.id,l)); }catch(e){ error=e; }
    bezig.current=false;
    if(error){ setStatus("fout"); return; }
    if(versie.current===v){ teBewaren.current=null; wisReservekopie(afspraak.id); setStatus("ok"); }
    else bewaarRef.current(); // intussen weer gewijzigd: die versie ook opslaan
  };
  const bewaarRef=useRef(bewaar); bewaarRef.current=bewaar;

  useEffect(()=>{
    let weg=false;
    setStatus("laden");
    (async()=>{
      const kopie=leesReservekopie(afspraak.id);
      const {data,error}=await laadOnderhoudslijst(afspraak.id);
      if(weg) return;
      // Niet kunnen laden: niets tonen om te wijzigen, anders overschrijft een lege lijst later de echte
      if(error){ setStatus("laadfout"); return; }
      // Niet opgeslagen wijzigingen op dit apparaat gaan voor als ze nieuwer zijn
      const kopieNieuwer=!!kopie&&(!data||new Date(kopie.bewaard)>new Date(data.bijgewerkt_op));
      const l=bouwLijst(kopieNieuwer?kopie.lijst:data?.lijst,sjabloon,afspraak);
      setLijst(l);
      if(kopieNieuwer){ teBewaren.current=l; versie.current++; bewaarRef.current(); }
      else { if(kopie) wisReservekopie(afspraak.id); setStatus("ok"); }
    })();
    return ()=>{weg=true;};
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[afspraak.id,herlaad]);

  // Bij wegklikken naar een andere app, weer online komen en sluiten: meteen opslaan
  useEffect(()=>{
    const opZicht=()=>{ if(document.visibilityState==="hidden"&&teBewaren.current) bewaarRef.current(); };
    const opOnline=()=>{ if(teBewaren.current) bewaarRef.current(); };
    document.addEventListener("visibilitychange",opZicht);
    window.addEventListener("online",opOnline);
    return ()=>{
      document.removeEventListener("visibilitychange",opZicht);
      window.removeEventListener("online",opOnline);
      if(teBewaren.current&&!bezig.current) bewaarRef.current();
    };
  },[]);

  const wijzig=(fn)=>{
    if(!lijst) return;
    const n=fn(lijst);
    setLijst(n);
    teBewaren.current=n; versie.current++;
    schrijfReservekopie(afspraak.id,n);
    clearTimeout(timer.current); timer.current=setTimeout(()=>bewaarRef.current(),700);
    setStatus("wijziging");
  };
  const zetPunt=(veld,i,waarden)=>wijzig(l=>({...l,[veld]:l[veld].map((x,j)=>j===i?{...x,...waarden}:x)}));
  const sluit=()=>{ const laatste=teBewaren.current||lijst; if(teBewaren.current&&!bezig.current) bewaar(); onClose(laatste); };

  const statusTekst={laden:"Laden…",laadfout:"",ok:"✓ Opgeslagen",wijziging:"Opslaan…",bezig:"Opslaan…",
    fout:"⚠ Niet opgeslagen (geen verbinding?). Staat op dit apparaat en wordt opnieuw geprobeerd."}[status];
  const open=lijst?lijst.controle.filter(x=>!x.status).length:0;
  const kmEenheid=lijst?.km_eenheid==="mijl"?"mijl":"km";
  const vinkStijl={accentColor:T.accent,width:17,height:17,flexShrink:0,cursor:"pointer"};

  return(
    <Modal title="ONDERHOUDSLIJST" onClose={sluit}>
      <div style={{padding:12,background:T.surf2,borderRadius:4,marginBottom:14}}>
        <div style={{fontSize:14,fontWeight:600}}>
          {motor?[motor.merk,motor.model].filter(Boolean).join(" "):"Motor niet gekoppeld"}
          {motor?.kenteken&&<span style={{...s.badge(T.accent),marginLeft:8,fontSize:10}}>{motor.kenteken}</span>}
        </div>
        <div style={{fontSize:12,color:T.muted,marginTop:3}}>{[klantNaam,afspraak.datum,afspraak.soort].filter(Boolean).join(" · ")}</div>
      </div>

      {status==="laadfout"?(
        <div style={{padding:"18px 0",textAlign:"center"}}>
          <div style={{fontSize:13,color:T.red,marginBottom:12}}>⚠ De lijst kon niet worden geladen. Controleer de verbinding.</div>
          <button style={s.btn} onClick={()=>setHerlaad(x=>x+1)}>Opnieuw proberen</button>
        </div>
      ):!lijst?(
        <div style={{fontSize:13,color:T.muted,padding:"18px 0",textAlign:"center"}}>Laden…</div>
      ):(
        <>
          <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"flex-end",marginBottom:16}}>
            {[["klein_onderhoud","Klein onderhoud"],["groot_onderhoud","Groot onderhoud"]].map(([k,label])=>(
              <label key={k} style={{display:"flex",alignItems:"center",gap:8,padding:"9px 12px",border:`1px solid ${lijst[k]?T.accent:T.border}`,background:lijst[k]?`${T.accent}15`:"transparent",borderRadius:6,cursor:"pointer",userSelect:"none",fontSize:13,fontWeight:600}}>
                <input type="checkbox" checked={!!lijst[k]} onChange={e=>wijzig(l=>({...l,[k]:e.target.checked}))} style={vinkStijl}/>{label}
              </label>
            ))}
            <div style={{flex:"1 1 160px"}}>
              <label style={s.label} htmlFor="ol-km">Km-stand</label>
              <div style={{display:"flex",gap:6}}>
                <input id="ol-km" style={{...s.input,flex:1}} inputMode="numeric" value={lijst.km} onChange={e=>wijzig(l=>({...l,km:e.target.value}))} placeholder="Bijv. 23500"/>
                <button type="button" onClick={()=>wijzig(l=>({...l,km_eenheid:kmEenheid==="km"?"mijl":"km"}))} title="Km of mijl"
                  style={{...s.btnGhost,padding:"0 12px",flexShrink:0}}>{kmEenheid}</button>
              </div>
            </div>
          </div>

          <div style={s.sectionLabel}>Werkzaamheden</div>
          {lijst.werkzaamheden.length===0&&<div style={{fontSize:12,color:T.muted,marginBottom:6}}>Geen werkzaamheden uit de afspraak. Voeg ze hieronder toe.</div>}
          {lijst.werkzaamheden.map((x,i)=>(
            <div key={x.naam+i} style={{display:"flex",alignItems:"center",gap:10,padding:"7px 0",borderBottom:`1px solid ${T.border}`}}>
              <label style={{display:"flex",alignItems:"center",gap:10,flex:1,cursor:"pointer",userSelect:"none",fontSize:13}}>
                <input type="checkbox" checked={!!x.gedaan} onChange={e=>zetPunt("werkzaamheden",i,{gedaan:e.target.checked})} style={vinkStijl}/>
                <span>{x.naam}</span>
              </label>
              {x.extra&&<button type="button" onClick={()=>wijzig(l=>({...l,werkzaamheden:l.werkzaamheden.filter((_,j)=>j!==i)}))} title="Verwijderen" aria-label={`${x.naam} verwijderen`}
                style={{background:"none",border:"none",color:T.muted,fontSize:16,cursor:"pointer",padding:"0 4px"}}>×</button>}
            </div>
          ))}
          <NieuweNaamRij placeholder="Werkzaamheid toevoegen (bijv. achterband vervangen)" onAdd={naam=>wijzig(l=>({...l,werkzaamheden:[...l.werkzaamheden,{naam,gedaan:true,extra:true}]}))}/>

          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap",marginTop:20}}>
            <div style={{...s.sectionLabel,marginBottom:0}}>Controlepunten</div>
            {open>0&&(
              <button type="button" onClick={()=>wijzig(l=>({...l,controle:l.controle.map(x=>x.status?x:{...x,status:"oke"})}))}
                style={{...s.btnGhost,fontSize:12,padding:"6px 10px"}}>Overige {open} op Oké</button>
            )}
          </div>
          <div style={{fontSize:11,color:T.muted,margin:"6px 0 4px"}}>N.v.t. = niet aanwezig op deze motor. Tik nog een keer om te wissen.</div>
          {lijst.controle.map((x,i)=>{
            const materiaal=sjabloon.materiaal?.[x.naam];
            return(
            <div key={x.naam} style={{padding:"8px 0",borderBottom:`1px solid ${T.border}`}}>
              <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
                <div style={{flex:"1 1 170px",fontSize:13,minWidth:0}}>
                  {x.naam}
                  {materiaal&&<span title={`Bij Oké of Vervangen komt "${materiaal}" op de factuur`} style={{marginLeft:6,fontSize:11,color:T.muted}}>🧾</span>}
                </div>
                <div role="group" aria-label={x.naam} style={{display:"flex",gap:4,flex:"0 0 auto"}}>
                  {STATUSSEN.map(st=>{
                    const aan=x.status===st.id;
                    return(
                      <button key={st.id} type="button" title={st.titel} aria-pressed={aan} onClick={()=>zetPunt("controle",i,{status:aan?null:st.id})}
                        style={{padding:"7px 0",width:66,fontSize:12,borderRadius:4,border:`1px solid ${aan?STATUS_KLEUR[st.id]:T.border}`,background:aan?STATUS_KLEUR[st.id]:"transparent",color:aan?"#fff":T.muted,fontWeight:aan?700:500,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              {(x.status==="advies"||x.status==="vervangen"||x.notitie||(materiaal&&x.status==="oke"))&&(
                <input style={{...s.input,marginTop:6,padding:"6px 8px",fontSize:12}} value={x.notitie||""} aria-label={`Toelichting ${x.naam}`}
                  onChange={e=>zetPunt("controle",i,{notitie:e.target.value})}
                  placeholder={x.status==="advies"?"Toelichting voor de klant (bijv. nog 3 mm, binnenkort vervangen)":materiaal?"Merk/type, komt op de factuur (bijv. Motul 10W40 of HF303)":"Toelichting (bijv. merk/type)"}/>
              )}
            </div>
            );
          })}

          <div style={{...s.sectionLabel,marginTop:20}}>Groot onderhoud</div>
          {lijst.groot.map((x,i)=>(
            <div key={x.naam} style={{display:"flex",alignItems:"center",gap:10,padding:"7px 0",borderBottom:`1px solid ${T.border}`,flexWrap:"wrap"}}>
              <label style={{display:"flex",alignItems:"center",gap:10,flex:"1 1 160px",cursor:"pointer",userSelect:"none",fontSize:13}}>
                <input type="checkbox" checked={!!x.gedaan} onChange={e=>zetPunt("groot",i,{gedaan:e.target.checked})} style={vinkStijl}/>
                <span>{x.naam}</span>
              </label>
              <input style={{...s.input,flex:"1 1 150px",padding:"6px 8px",fontSize:12}} value={x.type||""} aria-label={`Type ${x.naam}`}
                onChange={e=>zetPunt("groot",i,{type:e.target.value})} placeholder="Type (bijv. NGK CR9EK)"/>
            </div>
          ))}

          <div style={{...s.sectionLabel,marginTop:20}}>Opmerkingen</div>
          <textarea style={{...s.input,height:80,resize:"vertical",fontFamily:"Barlow, sans-serif"}} value={lijst.opmerking} onChange={e=>wijzig(l=>({...l,opmerking:e.target.value}))}
            placeholder="Bevindingen, onderdelen besteld, afspraken met de klant…"/>
        </>
      )}

      <div style={{display:"flex",gap:10,alignItems:"center",justifyContent:"space-between",marginTop:20,paddingTop:16,borderTop:`1px solid ${T.border}`,flexWrap:"wrap"}}>
        <div role="status" style={{fontSize:12,color:status==="fout"?T.red:status==="ok"?T.green:T.muted,flex:"1 1 200px"}}>
          {statusTekst}
          {status==="fout"&&<button type="button" onClick={bewaar} style={{...s.btnGhost,fontSize:12,padding:"4px 10px",marginLeft:8}}>Opnieuw</button>}
        </div>
        <button style={s.btn} onClick={sluit}>Klaar</button>
      </div>
    </Modal>
  );
}

// ── Factuur (Excel) ──────────────────────────────────────────────────────────
// Uit de onderhoudslijst van een afspraak: regels (met prijzen uit de prijslijst) controleren
// en aanvullen, dan als Excel downloaden in het sjabloon van de zaak (lib/factuur.js). Het
// factuurnummer loopt op (beheer_instellingen) en is per factuur aan te passen.
const laadBeheer = async () => {
  const sb = (await import("../lib/supabase.js")).supabase;
  return sb.from("beheer_instellingen").select("laatste_factuurnummer").eq("id",1).maybeSingle();
};
const laadBeheerVelden = async (velden) => {
  const sb = (await import("../lib/supabase.js")).supabase;
  return sb.from("beheer_instellingen").select(velden).eq("id",1).maybeSingle();
};
const laadPrijslijst = async () => {
  const sb = (await import("../lib/supabase.js")).supabase;
  return alleRijen(()=>sb.from("prijslijst").select("omschrijving,artikelnummer,jm_nummer,inkoop,verkoop").order("volgorde").order("id"));
};
const bewaarLaatsteFactuurnummer = async (nummer) => {
  const sb = (await import("../lib/supabase.js")).supabase;
  return sb.from("beheer_instellingen").upsert({id:1, laatste_factuurnummer:nummer, bijgewerkt_op:new Date().toISOString()});
};
// 8.56 → "8,56" (invoerveld in Nederlandse notatie)
const metKomma = (n) => (n==null||n==="" ? "" : String(n).replace(".", ","));
const downloadBestand = (bytes, naam, type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") => {
  const url = URL.createObjectURL(new Blob([bytes], {type}));
  const a = document.createElement("a");
  a.href = url; a.download = naam;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 10000);
};

function FactuurModal({afspraak, motor, klant, onClose}){
  const sjabloon=useContext(OnderhoudSjabloonContext);
  const [laden,setLaden]=useState(true);
  const [laadFout,setLaadFout]=useState(null);
  const [lijst,setLijst]=useState(null);
  const [prijslijst,setPrijslijst]=useState([]);
  const [laatste,setLaatste]=useState(null);
  const [nummer,setNummer]=useState("");
  const [datum,setDatum]=useState(TODAY);
  const [betaalwijze,setBetaalwijze]=useState(BETAALWIJZEN[0]);
  const [regels,setRegels]=useState([]);
  const [status,setStatus]=useState(null); // null | "bezig" | "klaar" | melding
  const [herlaad,setHerlaad]=useState(0);

  useEffect(()=>{
    let weg=false;
    setLaden(true); setLaadFout(null);
    (async()=>{
      const [ol,beheer,prijzen]=await Promise.all([laadOnderhoudslijst(afspraak.id),laadBeheer(),laadPrijslijst()]);
      if(weg) return;
      if(ol.error||beheer.error){ setLaadFout("De gegevens konden niet worden geladen. Controleer de verbinding."); setLaden(false); return; }
      const pl=prijzen.error?[]:(prijzen.data||[]);
      const l=bouwLijst(leesReservekopie(afspraak.id)?.lijst||ol.data?.lijst,sjabloon,afspraak);
      // Onderhoudslijst ingevuld: wat er is gedaan, met materiaal en de vaste regels (klein
      // materiaal, arbeid = duur van de afspraak). Anders: de werkzaamheden uit de afspraak.
      const opties={materiaal:sjabloon.materiaal||{},standaard:sjabloon.factuur_standaard||[],arbeidUren:Number(afspraak.duur)||null};
      const start=factuurRegels(isIngevuld(l)?l:{...l,werkzaamheden:l.werkzaamheden.map(w=>({...w,gedaan:true}))},pl,opties);
      const laatsteNr=beheer.data?.laatste_factuurnummer??null;
      setLijst(l); setPrijslijst(pl); setLaatste(laatsteNr);
      setNummer(String(l.factuur?.nummer??(laatsteNr!=null?Number(laatsteNr)+1:"")));
      if(l.factuur?.datum) setDatum(l.factuur.datum);
      setRegels((start.length?start:[{aantal:1,omschrijving:"",prijs:null}]).map(r=>({...r,aantal:r.aantal??"",prijs:metKomma(r.prijs)})));
      setLaden(false);
    })().catch(e=>{ if(!weg){ setLaadFout(e.message||"Laden mislukt"); setLaden(false); } });
    return ()=>{weg=true;};
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[afspraak.id,herlaad]);

  const klantGegevens={
    naam:klant?.naam||afspraak.naam||afspraak.klant||"",
    adres:klant?.adres||"",
    plaats:[klant?.postcode,klant?.woonplaats].filter(Boolean).join(" "),
    email:klant?.email||afspraak.email||"",
    telefoon:klant?.telefoon||afspraak.telefoon||"",
  };
  const motorGegevens={
    omschrijving:motor?[motor.merk,motor.model].filter(Boolean).join(" "):"",
    kenteken:motor?.kenteken||"", vin:motor?.chassis_nummer||"",
    km:String(lijst?.km||"").replace(/\D/g,""), kmEenheid:lijst?.km_eenheid==="mijl"?"mijl":"km",
  };
  const opties=[...new Set(prijslijst.map(x=>x.omschrijving))];
  const zetRegel=(i,w)=>setRegels(p=>p.map((r,j)=>j===i?{...r,...w}:r));
  const kiesOmschrijving=(i,tekst)=>setRegels(p=>p.map((r,j)=>{
    if(j!==i) return r;
    const hit=prijslijst.find(x=>x.omschrijving.toLowerCase()===tekst.trim().toLowerCase());
    return {...r,omschrijving:tekst,...(hit&&hit.verkoop!=null&&(r.prijs===""||r.prijs==null)?{prijs:metKomma(hit.verkoop)}:{})};
  }));
  const schoon=regels.filter(r=>String(r.omschrijving||"").trim()).map(r=>({aantal:naarPrijs(r.aantal),omschrijving:String(r.omschrijving).trim(),prijs:naarPrijs(r.prijs)}));
  const totaal=totaalExBtw(schoon);
  const zonderPrijs=schoon.filter(r=>r.aantal!=null&&r.prijs==null).length;
  const nr=String(nummer).trim();
  const alGebruikt=/^\d+$/.test(nr)&&laatste!=null&&Number(nr)<=Number(laatste)&&Number(nr)!==Number(lijst?.factuur?.nummer);

  const download=async()=>{
    if(!/^\d+$/.test(nr)){ setStatus("Vul een factuurnummer in (alleen cijfers)."); return; }
    if(!schoon.length){ setStatus("Voeg minstens één regel toe."); return; }
    if(schoon.length>MAX_REGELS){ setStatus(`Er passen maximaal ${MAX_REGELS} regels op de factuur.`); return; }
    setStatus("bezig");
    try{
      const res=await fetch("/factuur-sjabloon.xlsx",{cache:"no-store"});
      if(!res.ok) throw new Error("factuursjabloon niet gevonden");
      const bytes=await maakFactuur(await res.arrayBuffer(),{nummer:Number(nr),datum,betaalwijze,klant:klantGegevens,motor:motorGegevens,regels:schoon});
      downloadBestand(bytes,bestandsnaam(nr,klantGegevens.naam));
    }catch(e){ setStatus("Factuur maken mislukt: "+(e.message||"onbekende fout")); return; }
    // Nummer bijhouden en bij de afspraak bewaren (de factuur zelf staat op de computer)
    const problemen=[];
    if(laatste==null||Number(nr)>Number(laatste)){
      const {error}=await bewaarLaatsteFactuurnummer(Number(nr));
      if(error) problemen.push("het factuurnummer is niet bijgewerkt"); else setLaatste(Number(nr));
    }
    const nieuw={...lijst,factuur:{nummer:Number(nr),datum}};
    const {error:e2}=await bewaarOnderhoudslijst(afspraak.id,nieuw);
    if(e2) problemen.push("het nummer staat niet bij de afspraak"); else setLijst(nieuw);
    setStatus(problemen.length?`Factuur gedownload, maar ${problemen.join(" en ")}.`:"klaar");
  };
  const sluit=()=>onClose(lijst);
  const klein={...s.input,padding:"7px 8px",fontSize:13};

  return(
    <Modal title="FACTUUR MAKEN" onClose={sluit}>
      {laadFout?(
        <div style={{padding:"18px 0",textAlign:"center"}}>
          <div style={{fontSize:13,color:T.red,marginBottom:12}}>⚠ {laadFout}</div>
          <button style={s.btn} onClick={()=>setHerlaad(x=>x+1)}>Opnieuw proberen</button>
        </div>
      ):laden?(
        <div style={{fontSize:13,color:T.muted,padding:"18px 0",textAlign:"center"}}>Laden…</div>
      ):(
        <>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:10,padding:12,background:T.surf2,borderRadius:4,marginBottom:14,fontSize:12,lineHeight:1.6}}>
            <div>
              <div style={{...s.label,marginBottom:2}}>Voor</div>
              <div style={{color:T.text,fontWeight:600}}>{klantGegevens.naam||"—"}</div>
              {[klantGegevens.adres,klantGegevens.plaats,klantGegevens.email,klantGegevens.telefoon].filter(Boolean).map(x=><div key={x} style={{color:T.muted}}>{x}</div>)}
            </div>
            <div>
              <div style={{...s.label,marginBottom:2}}>Motor</div>
              <div style={{color:T.text,fontWeight:600}}>{motorGegevens.omschrijving||"—"}</div>
              {motorGegevens.kenteken&&<div style={{color:T.muted}}>Kenteken {motorGegevens.kenteken}</div>}
              {motorGegevens.km&&<div style={{color:T.muted}}>{motorGegevens.kmEenheid==="mijl"?"Mijlenstand":"Km-stand"} {Number(motorGegevens.km).toLocaleString("nl-NL")}</div>}
              {motorGegevens.vin&&<div style={{color:T.muted}}>VIN {motorGegevens.vin}</div>}
            </div>
          </div>

          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:10}}>
            <Field label="Factuurnummer">
              <input style={s.input} inputMode="numeric" value={nummer} onChange={e=>setNummer(e.target.value)} aria-label="Factuurnummer"/>
            </Field>
            <Field label="Factuurdatum"><input style={s.input} type="date" value={datum} onChange={e=>setDatum(e.target.value)} aria-label="Factuurdatum"/></Field>
            <Field label="Betaalwijze">
              <select style={s.input} value={betaalwijze} onChange={e=>setBetaalwijze(e.target.value)} aria-label="Betaalwijze">
                {BETAALWIJZEN.map(b=><option key={b} value={b}>{b}</option>)}
              </select>
            </Field>
          </div>
          {alGebruikt&&<div style={{fontSize:12,color:T.yellow,marginTop:-6,marginBottom:10}}>Let op: nummer {nr} is al eerder gebruikt (laatste was {laatste}).</div>}
          {lijst?.factuur?.nummer&&<div style={{fontSize:12,color:T.muted,marginTop:-6,marginBottom:10}}>Voor deze afspraak is al factuur {lijst.factuur.nummer} gemaakt ({lijst.factuur.datum}). Opnieuw downloaden gebruikt hetzelfde nummer.</div>}

          <div style={{...s.sectionLabel,marginTop:6}}>Regels</div>
          <div style={{fontSize:11,color:T.muted,marginTop:-8,marginBottom:8,lineHeight:1.5}}>
            Prijzen ex btw, uit de prijslijst (Instellingen). Lege prijs: vul je in Excel in. Zonder aantal en prijs wordt het een tekstregel.
          </div>
          <datalist id="prijslijst-opties">{opties.map(o=><option key={o} value={o}/>)}</datalist>
          {regels.map((r,i)=>{
            const tot=regelTotaal({aantal:naarPrijs(r.aantal),prijs:naarPrijs(r.prijs)});
            return(
              <div key={i} style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",padding:"6px 0",borderBottom:`1px solid ${T.border}`}}>
                <input style={{...klein,width:58,textAlign:"center"}} inputMode="decimal" value={r.aantal} onChange={e=>zetRegel(i,{aantal:e.target.value})} aria-label={`Aantal regel ${i+1}`} placeholder="Aantal"/>
                <input style={{...klein,flex:"1 1 200px",minWidth:0}} list="prijslijst-opties" value={r.omschrijving} onChange={e=>kiesOmschrijving(i,e.target.value)} aria-label={`Omschrijving regel ${i+1}`} placeholder="Omschrijving"/>
                <input style={{...klein,width:96,textAlign:"right"}} inputMode="decimal" value={r.prijs} onChange={e=>zetRegel(i,{prijs:e.target.value})} aria-label={`Prijs regel ${i+1}`} placeholder="€ ex btw"/>
                <span style={{width:84,textAlign:"right",fontSize:12,color:T.muted}}>{tot!=null?euroCent(tot):""}</span>
                <button type="button" onClick={()=>setRegels(p=>p.filter((_,j)=>j!==i))} title="Regel verwijderen" aria-label={`Regel ${i+1} verwijderen`}
                  style={{background:"none",border:"none",color:T.muted,fontSize:16,cursor:"pointer",padding:"0 4px"}}>×</button>
              </div>
            );
          })}
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap",marginTop:10}}>
            <button type="button" style={{...s.btnGhost,fontSize:12,padding:"6px 12px"}} disabled={regels.length>=MAX_REGELS}
              onClick={()=>setRegels(p=>[...p,{aantal:1,omschrijving:"",prijs:""}])}>+ Regel</button>
            <div style={{fontSize:13,textAlign:"right"}}>
              Totaal ex btw: <strong>{euroCent(totaal)}</strong>
              {zonderPrijs>0&&<div style={{fontSize:11,color:T.muted}}>{zonderPrijs} regel{zonderPrijs>1?"s":""} zonder prijs</div>}
            </div>
          </div>
        </>
      )}
      <div style={{display:"flex",gap:10,alignItems:"center",justifyContent:"space-between",marginTop:20,paddingTop:16,borderTop:`1px solid ${T.border}`,flexWrap:"wrap"}}>
        <div role="status" style={{fontSize:12,flex:"1 1 200px",color:status==="klaar"?T.green:status==="bezig"?T.muted:T.red}}>
          {status==="klaar"?`✓ Factuur ${nr} gedownload. Open hem in Excel en print op briefpapier.`:status==="bezig"?"Factuur maken…":status}
        </div>
        <div style={{display:"flex",gap:8}}>
          <button style={s.btnGhost} onClick={sluit}>Sluiten</button>
          <button style={s.btn} onClick={download} disabled={laden||!!laadFout||status==="bezig"}>⬇ {status==="klaar"?"Opnieuw downloaden":"Factuur downloaden"}</button>
        </div>
      </div>
    </Modal>
  );
}

// Instellingen → Facturen en prijslijst
function FactuurInstellingen({sjabloon=STANDAARD_SJABLOON, onSaveSjabloon=async()=>{}}){
  const [nummer,setNummer]=useState("");
  const [opgeslagen,setOpgeslagen]=useState(null);
  const [nrStatus,setNrStatus]=useState(null);
  const [aantal,setAantal]=useState(null);
  const [plStatus,setPlStatus]=useState(null);
  const [voorstel,setVoorstel]=useState(null); // { regels, overgeslagen, metPrijs, bestand }
  useEffect(()=>{
    let weg=false;
    Promise.all([laadBeheer(),laadPrijslijst()]).then(([b,p])=>{
      if(weg) return;
      if(!b.error){ const n=b.data?.laatste_factuurnummer??null; setOpgeslagen(n); setNummer(n==null?"":String(n)); }
      setAantal(p.error?null:(p.data||[]).length);
    }).catch(()=>{});
    return ()=>{weg=true;};
  },[]);
  const slaNummerOp=async()=>{
    const n=nummer.trim();
    if(!/^\d+$/.test(n)){ setNrStatus("Alleen cijfers, bijvoorbeeld 2026268."); return; }
    setNrStatus("bezig");
    const {error}=await bewaarLaatsteFactuurnummer(Number(n));
    if(error){ setNrStatus("Opslaan mislukt: "+error.message); return; }
    setOpgeslagen(Number(n)); setNrStatus("ok"); setTimeout(()=>setNrStatus(st=>st==="ok"?null:st),2000);
  };
  const downloadPrijslijst=async()=>{
    setPlStatus("bezig");
    const p=await laadPrijslijst();
    if(p.error){ setPlStatus("Prijslijst laden mislukt: "+p.error.message); return; }
    const {utils,writeFile}=await import("xlsx");
    const ws=utils.aoa_to_sheet(prijslijstRijen((p.data||[]).length?p.data:VOORBEELD_PRIJSLIJST));
    ws["!cols"]=[{wch:12},{wch:52},{wch:24},{wch:18},{wch:18}];
    const wb=utils.book_new(); utils.book_append_sheet(wb,ws,"Prijslijst");
    writeFile(wb,`Prijslijst ${bedrijf().naam}.xlsx`);
    setPlStatus(null);
  };
  const leesBestand=async(e)=>{
    const f=e.target.files?.[0]; e.target.value="";
    if(!f) return;
    setPlStatus("bezig"); setVoorstel(null);
    try{
      const {read,utils}=await import("xlsx");
      const wb=read(await f.arrayBuffer());
      const rijen=utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true,defval:""});
      const uit=leesPrijslijst(rijen);
      if(uit.fout){ setPlStatus(uit.fout); return; }
      if(!uit.regels.length){ setPlStatus("Geen artikelen gevonden in dit bestand."); return; }
      setVoorstel({...uit,bestand:f.name,metPrijs:uit.regels.filter(r=>r.verkoop!=null).length});
      setPlStatus(null);
    }catch(err){ setPlStatus("Bestand lezen mislukt: "+(err.message||"onbekend bestand")); }
  };
  const vervang=async()=>{
    setPlStatus("bezig");
    const sb=(await import("../lib/supabase.js")).supabase;
    const {data,error}=await sb.rpc("vervang_prijslijst",{regels:voorstel.regels});
    if(error){ setPlStatus("Opslaan mislukt: "+error.message); return; }
    setVoorstel(null); setAantal(data??null); setPlStatus(`✓ ${data} artikelen opgeslagen`);
  };
  const volgend=opgeslagen!=null?Number(opgeslagen)+1:null;
  return(
    <div style={{...s.card,marginTop:16}}>
      <div style={{fontWeight:700,fontSize:14,marginBottom:4}}>Facturen en prijslijst</div>
      <div style={{fontSize:12,color:T.muted,marginBottom:16,lineHeight:1.6}}>
        Een factuur maak je bij een afspraak (openen → Factuur maken). Je krijgt een Excel-bestand in het factuursjabloon, om te bewaren op de computer en te printen op briefpapier.
      </div>
      <div style={{fontSize:13,fontWeight:600,marginBottom:6}}>Laatst gebruikte factuurnummer</div>
      <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
        <input style={{...s.input,width:160}} inputMode="numeric" value={nummer} onChange={e=>setNummer(e.target.value)} aria-label="Laatst gebruikte factuurnummer"/>
        <button style={s.btn} onClick={slaNummerOp} disabled={nrStatus==="bezig"}>Opslaan</button>
      </div>
      <div style={{fontSize:12,color:T.muted,marginTop:6}}>{volgend!=null?`De volgende factuur krijgt nummer ${volgend}. Per factuur kun je het nummer ook aanpassen.`:"Nog geen nummer ingesteld."}</div>
      <OpslaanStatus status={nrStatus}/>

      <div style={{borderTop:`1px solid ${T.border}`,margin:"18px 0"}}/>
      <div style={{fontSize:13,fontWeight:600,marginBottom:4}}>Vaste regels op elke factuur</div>
      <div style={{fontSize:12,color:T.muted,marginBottom:10,lineHeight:1.6}}>
        Deze regels staan altijd op de factuur, met de prijs uit de prijslijst (zelfde tekst). Een regel die met "Arbeid" begint krijgt als aantal de duur van de afspraak in uren; dat kun je op de factuur aanpassen.
      </div>
      <LijstBeheer lijst={sjabloon.factuur_standaard||[]} onSave={l=>onSaveSjabloon({...sjabloon,factuur_standaard:l})} placeholder="Nieuwe vaste regel" leeg="Geen vaste regels."/>

      <div style={{borderTop:`1px solid ${T.border}`,margin:"18px 0"}}/>
      <div style={{fontSize:13,fontWeight:600,marginBottom:6}}>Prijslijst <span style={{fontWeight:400,color:T.muted}}>(alle prijzen ex btw)</span></div>
      <div style={{fontSize:12,color:T.muted,lineHeight:1.7,marginBottom:12}}>
        {aantal!=null&&<div style={{color:T.text,marginBottom:4}}>{aantal} artikel{aantal===1?"":"en"} in de app.</div>}
        1. Download de prijslijst. 2. Vul hem aan in Excel, met prijzen per stuk, per dienst of per uur (het aantal vul je op de factuur in): plak onder de kopregel bijvoorbeeld regels uit je Larsson-bestelling (de kolommen JM-Nr., Omschrijving, Fabrikant artikel nummer, Inkoop en Verkoopprijs vallen goed; wat erna komt wordt genegeerd) of typ eigen regels, zoals "Arbeid", "Olie" of "Klein materiaal, milieu-afvalkosten". 3. Upload het bestand: het vervangt de prijslijst in de app.
        Op een factuur zoekt de app de prijs op artikelnummer (bijvoorbeeld HF303 als type bij het oliefilter), op precies dezelfde omschrijving, of op de naam zonder type ("Olie" bij "Olie 10W40").
      </div>
      <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
        <button style={s.btnGhost} onClick={downloadPrijslijst} disabled={plStatus==="bezig"}>⬇ Prijslijst downloaden</button>
        <label style={{...s.btn,display:"inline-flex",alignItems:"center",cursor:"pointer"}}>
          ⬆ Prijslijst uploaden
          <input type="file" accept=".xlsx,.xls,.csv" onChange={leesBestand} style={{display:"none"}} aria-label="Prijslijst uploaden"/>
        </label>
      </div>
      {voorstel&&(
        <div style={{marginTop:12,padding:12,background:T.surf2,border:`1px solid ${T.border}`,borderRadius:6,fontSize:13,lineHeight:1.6}}>
          <div><strong>{voorstel.bestand}</strong>: {voorstel.regels.length} artikelen gevonden, waarvan {voorstel.metPrijs} met verkoopprijs{voorstel.overgeslagen?` (${voorstel.overgeslagen} regels zonder omschrijving overgeslagen)`:""}.</div>
          <div style={{color:T.muted,fontSize:12}}>Dit vervangt de huidige prijslijst{aantal!=null?` (${aantal} artikelen)`:""}.</div>
          <div style={{display:"flex",gap:8,marginTop:10}}>
            <button style={s.btn} onClick={vervang} disabled={plStatus==="bezig"}>Prijslijst vervangen</button>
            <button style={s.btnGhost} onClick={()=>setVoorstel(null)}>Annuleer</button>
          </div>
        </div>
      )}
      {plStatus&&<div style={{fontSize:12,marginTop:8,color:plStatus==="bezig"?T.muted:plStatus.startsWith("✓")?T.green:T.red}}>{plStatus==="bezig"?"Bezig…":plStatus}</div>}
    </div>
  );
}

// Knop in de afspraakdetails, met wat er al is ingevuld
function OnderhoudslijstKnop({afspraak, motor, klant, klantNaam}){
  const sjabloon=useContext(OnderhoudSjabloonContext);
  const [lijst,setLijst]=useState(undefined); // undefined = laden
  const [open,setOpen]=useState(false);
  const [factuurOpen,setFactuurOpen]=useState(false);
  useEffect(()=>{
    let weg=false;
    laadOnderhoudslijst(afspraak.id).then(({data})=>{ if(!weg) setLijst(leesReservekopie(afspraak.id)?.lijst||data?.lijst||null); }).catch(()=>{ if(!weg) setLijst(null); });
    return ()=>{weg=true;};
  },[afspraak.id]);
  const tekst=lijst===undefined?"Laden…":voortgangTekst(lijst?bouwLijst(lijst,sjabloon,afspraak):null);
  return(
    <>
      <button type="button" onClick={()=>setOpen(true)}
        style={{width:"100%",display:"flex",alignItems:"center",gap:12,padding:"12px 14px",marginBottom:14,background:`${T.accent}10`,border:`1px solid ${T.accent}55`,borderRadius:6,cursor:"pointer",textAlign:"left",fontFamily:"Barlow, sans-serif",color:T.text}}>
        <span style={{fontSize:22}} aria-hidden>📋</span>
        <span style={{flex:1,minWidth:0}}>
          <span style={{display:"block",fontWeight:700,fontSize:14}}>Onderhoudslijst</span>
          <span style={{display:"block",fontSize:12,color:T.muted,marginTop:2}}>{tekst}</span>
        </span>
        <span style={{color:T.accent,fontWeight:700,fontSize:16}} aria-hidden>→</span>
      </button>
      <button type="button" onClick={()=>setFactuurOpen(true)}
        style={{...s.btnGhost,width:"100%",marginTop:-6,marginBottom:14,display:"flex",justifyContent:"center",alignItems:"center",gap:8}}>
        <span aria-hidden>🧾</span> Factuur maken (Excel){lijst?.factuur?.nummer?<span style={{color:T.muted,fontSize:12}}> · nr {lijst.factuur.nummer}</span>:null}
      </button>
      {open&&<OnderhoudslijstModal afspraak={afspraak} motor={motor} klantNaam={klantNaam} onClose={l=>{setOpen(false);if(l) setLijst(l);}}/>}
      {factuurOpen&&<FactuurModal afspraak={afspraak} motor={motor} klant={klant} onClose={l=>{setFactuurOpen(false);if(l) setLijst(l);}}/>}
    </>
  );
}

function AfspraakDetailModal({afspraak, klanten, voorraad, klussen, afspraken=[], afspraakCategorieen=[], onClose, onEdit, onDelete, onDeleteReeks, onAfwerken, onSessieToevoegen=()=>{}, onRondKlusAf=()=>{}, onHeropenKlus=()=>{}, onDeleteKlus=()=>{}, onVoegFaseToe=()=>{}, onHernoemFase=()=>{}, onVerwijderFase=()=>{}, onRondFaseAf=()=>{}, onHeropenFase=()=>{}}){
  const isProefrit=afspraak.type==="proefrit";
  const isIntern=afspraak.type==="intern";
  const kleur=getAfspraakKleur(afspraak, afspraakCategorieen);
  const typLabel=isProefrit?"Proefrit":isIntern?"Intern":"Service";
  const motorInfo=afspraak.voorraad_motor_id
    ?(voorraad||[]).find(m=>m.id===afspraak.voorraad_motor_id)
    :afspraak.motor_id
    ?(klanten||[]).flatMap(k=>k.motoren||[]).find(m=>m.id===afspraak.motor_id)
    :null;
  const klus=afspraak.klus_id?(klussen||[]).find(k=>k.id===afspraak.klus_id):null;
  const [verwijderKlusConfirm,setVerwijderKlusConfirm]=useState(false);
  const displayNaam=isProefrit?(afspraak.naam||"Proefrit"):isIntern?(afspraak.naam||afspraak.opmerking||"Intern"):afspraak.klant||"Onbekend";
  return(
    <Modal title="AFSPRAAK DETAILS" onClose={onClose}>
      <div style={{display:"flex",gap:8,marginBottom:14,flexWrap:"wrap"}}>
        <span style={{...s.badge(kleur),fontSize:11,fontWeight:700,padding:"4px 10px"}}>{typLabel}</span>
        {afspraak.status==="afgewerkt"&&<span style={{...s.badge(T.green),fontSize:11,padding:"4px 10px"}}>✓ Afgewerkt</span>}
        {afspraak.status==="gepland"&&<span style={{...s.badge(T.muted),fontSize:11,padding:"4px 10px"}}>Gepland</span>}
        {afspraak.categorie&&<span style={{...s.badge(kleur),fontSize:11,padding:"4px 10px"}}>{afspraak.categorie}</span>}
        {afspraak.herhaal_groep_id&&<span style={{...s.badge(T.muted),fontSize:11,padding:"4px 10px"}}>🔁 Herhalend</span>}
      </div>
      <div style={{fontSize:17,fontWeight:700,marginBottom:8}}>{displayNaam}</div>
      {(afspraak.medewerker_namen||[]).length>0&&(
        <div style={{fontSize:13,color:T.muted,marginBottom:10}}>👤 {afspraak.medewerker_namen.join(", ")}</div>
      )}
      {klus&&(
        <div style={{marginBottom:14}}>
          <KlusOverzicht klus={klus} afspraken={afspraken}
            confirmDelete={verwijderKlusConfirm}
            onSessieToevoegen={onSessieToevoegen}
            onRondAf={onRondKlusAf} onHeropen={onHeropenKlus}
            onDeleteKlus={id=>{onDeleteKlus(id);setVerwijderKlusConfirm(false);}}
            onVraagVerwijderen={()=>setVerwijderKlusConfirm(true)}
            onAnnuleerVerwijderen={()=>setVerwijderKlusConfirm(false)}
            onVoegFaseToe={onVoegFaseToe} onHernoemFase={onHernoemFase} onVerwijderFase={onVerwijderFase} onRondFaseAf={onRondFaseAf} onHeropenFase={onHeropenFase}/>
        </div>
      )}
      {motorInfo&&(
        <div style={{fontSize:13,color:T.muted,marginBottom:14,display:"flex",gap:6,alignItems:"center"}}>
          <span>🏍</span>
          <span style={{color:T.text}}>{[motorInfo.merk,motorInfo.model].filter(Boolean).join(" ")}</span>
          {motorInfo.kenteken&&<span style={{fontFamily:"Barlow Condensed, sans-serif",letterSpacing:1}}>— {motorInfo.kenteken}</span>}
        </div>
      )}
      {!isProefrit&&(!isIntern||motorInfo)&&(
        <OnderhoudslijstKnop afspraak={afspraak} motor={motorInfo} klantNaam={displayNaam}
          klant={afspraak.klant_id?(klanten||[]).find(k=>k.id===afspraak.klant_id):null}/>
      )}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginBottom:14}}>
        <div><div style={s.label}>Datum</div><div style={{fontSize:13}}>{afspraak.datum||"—"}</div></div>
        <div><div style={s.label}>Tijd</div><div style={{fontSize:13}}>{afspraak.tijd||"—"}</div></div>
        <div><div style={s.label}>Duur</div><div style={{fontSize:13}}>{afspraak.duur||1}u</div></div>
      </div>
      {afspraak.soort&&(
        <div style={{marginBottom:14}}>
          <div style={s.label}>Soort</div>
          <div style={{fontSize:13}}>{afspraak.soort}</div>
        </div>
      )}
      {(afspraak.opmerking||afspraak.omschrijving)&&(
        <div style={{marginBottom:14}}>
          <div style={s.label}>Opmerking</div>
          <div style={{fontSize:13,color:T.text}}>{afspraak.opmerking||afspraak.omschrijving}</div>
        </div>
      )}
      {afspraak.interne_opmerking&&(
        <div style={{padding:"8px 12px",background:T.surf2,border:`1px solid ${T.border}`,borderRadius:4,marginBottom:14,fontSize:12}}>
          <span style={{fontWeight:600,color:T.text}}>Interne opmerking: </span>
          <span style={{color:T.muted}}>{afspraak.interne_opmerking}</span>
        </div>
      )}
      {motorInfo&&(
        <OnderdelenBestellenKnop merk={motorInfo.merk} model={motorInfo.model} bouwjaar={motorInfo.bouwjaar} link={motorInfo.onderdelen_link} style={{width:"100%",padding:"9px 14px"}}/>
      )}
      <div style={{display:"flex",gap:10,justifyContent:"space-between",marginTop:20,paddingTop:16,borderTop:`1px solid ${T.border}`,flexWrap:"wrap"}}>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          <button style={{...s.btn,background:T.red,flex:"0 0 auto"}} onClick={()=>onDelete(afspraak.id)}>Verwijderen</button>
          {afspraak.herhaal_groep_id&&onDeleteReeks&&(
            <button style={{...s.btnGhost,color:T.red,border:`1px solid ${T.red}`,flex:"0 0 auto"}} onClick={()=>onDeleteReeks(afspraak)}>Verwijder + toekomstige</button>
          )}
        </div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap",justifyContent:"flex-end"}}>
          {!isProefrit&&afspraak.status==="gepland"&&onAfwerken&&(
            <button style={{...s.btn,background:T.green}} onClick={onAfwerken}>✓ Afwerken</button>
          )}
          <button style={s.btnGhost} onClick={onClose}>Sluiten</button>
          <button style={s.btn} onClick={onEdit}>Wijzigen</button>
        </div>
      </div>
    </Modal>
  );
}

function AfspraakEditModal({afspraak, klanten, voorraad, onSave, onDelete, onClose, onAfwerken, afspraakSoorten=[], medewerkers=[], afspraakCategorieen=[]}){
  const isAanvraag=afspraak.status==="aangevraagd";
  const isProefrit=afspraak.type==="proefrit";
  const isIntern=afspraak.type==="intern";
  const [f,setF]=useState({
    klant: afspraak.klant||"",
    naam: afspraak.naam||"",
    datum: afspraak.datum||TODAY,
    tijd: afspraak.tijd||"09:00",
    duur: String(afspraak.duur||1),
    omschrijving: afspraak.omschrijving||afspraak.opmerking||"",
    voorraad_motor_id: afspraak.voorraad_motor_id||"",
  });
  const [gekozenMedewerkers,setGekozenMedewerkers]=useState(new Set(afspraak.medewerker_namen||[]));
  const toggleMedewerker=(naam)=>setGekozenMedewerkers(prev=>{const n=new Set(prev);n.has(naam)?n.delete(naam):n.add(naam);return n;});
  const [gekozenCategorie,setGekozenCategorie]=useState(afspraak.categorie||"");
  const [soorten,setSoorten]=useState(new Set(afspraak.soort?afspraak.soort.split(", ").filter(Boolean):[]));
  const [openGroepen,setOpenGroepen]=useState(new Set());
  const groepen=afspraakSoorten.length?afspraakSoorten:DEFAULT_AFSPRAAK_SOORTEN;
  const duurMap=makeDuurMap(groepen);
  const toggleSoortEdit=(opt)=>setSoorten(prev=>{const n=new Set(prev);n.has(opt)?n.delete(opt):n.add(opt);const tot=Math.min(Math.max([...n].reduce((s,o)=>s+(duurMap[o]||1),0),1),8);setF(p=>({...p,duur:String(tot)}));return n;});
  const toggleGroepEdit=(lbl)=>setOpenGroepen(prev=>{const n=new Set(prev);n.has(lbl)?n.delete(lbl):n.add(lbl);return n;});
  const set=k=>e=>setF(p=>({...p,[k]:e.target.value}));
  const motorInfo=isProefrit&&afspraak.voorraad_motor_id?(voorraad||[]).find(m=>m.id===afspraak.voorraad_motor_id):null;
  return(
    <Modal title={isAanvraag?"AANVRAAG INPLANNEN":isProefrit?"PROEFRIT WIJZIGEN":"AFSPRAAK WIJZIGEN"} onClose={onClose}>
      {isProefrit&&(
        <div style={{background:`${T.green}15`,border:`1px solid ${T.green}40`,borderRadius:5,padding:"8px 12px",marginBottom:14,fontSize:13,color:T.green,display:"flex",alignItems:"center",gap:6}}>
          🏍 Proefrit{motorInfo?` · ${motorInfo.merk} ${motorInfo.model} (${motorInfo.kenteken})`:""}
        </div>
      )}
      {isIntern&&(
        <div style={{background:"#6366F115",border:"1px solid #6366F140",borderRadius:5,padding:"8px 12px",marginBottom:14,fontSize:13,color:"#6366F1",display:"flex",alignItems:"center",gap:6}}>
          🔒 Interne afspraak{(()=>{const m=afspraak.voorraad_motor_id?(voorraad||[]).find(v=>v.id===afspraak.voorraad_motor_id):null;return m?` · ${m.merk} ${m.model}`:""})()}
        </div>
      )}
      {isAanvraag&&!isProefrit&&(
        <div style={{background:`${T.yellow}15`,border:`1px solid ${T.yellow}40`,borderRadius:5,padding:"10px 14px",marginBottom:16,fontSize:13,color:T.yellow}}>
          📋 Aanvraag van klant — stel tijd en duur in om te bevestigen.
          {(afspraak.opmerking||afspraak.omschrijving)&&(
            <div style={{marginTop:6,color:T.text,fontSize:12}}>Opmerking: {afspraak.opmerking||afspraak.omschrijving}</div>
          )}
        </div>
      )}
      {isProefrit?(
        <Field label="Naam proefrijder">
          <input style={s.input} value={f.naam} onChange={set("naam")} placeholder="Naam"/>
        </Field>
      ):isIntern?(
        <>
          <Field label="Beschrijving">
            <input style={s.input} value={f.naam} onChange={set("naam")} placeholder="Wat moet er gedaan worden?"/>
          </Field>
          <Field label="Motor (optioneel)">
            <select style={s.input} value={f.voorraad_motor_id} onChange={set("voorraad_motor_id")}>
              <option value="">— Geen motor gekoppeld —</option>
              {(voorraad||[]).map(m=><option key={m.id} value={m.id}>{m.merk} {m.model} ({m.kenteken})</option>)}
            </select>
          </Field>
        </>
      ):(
        <Field label="Klant">
          <select style={s.input} value={f.klant} onChange={set("klant")}>
            <option value="">— Selecteer klant —</option>
            {klanten.map(k=><option key={k.id}>{k.naam}</option>)}
            <option value="Walk-in">Walk-in</option>
          </select>
        </Field>
      )}
      <Grid2>
        <Field label="Datum"><input style={s.input} type="date" value={f.datum} onChange={set("datum")}/></Field>
        <Field label="Starttijd"><input style={s.input} type="time" value={f.tijd} onChange={set("tijd")}/></Field>
        <Field label="Duur (uur)">
          <select style={s.input} value={f.duur} onChange={set("duur")}>
            {[1,2,3,4,5,6,7,8].map(h=><option key={h}>{h}</option>)}
          </select>
        </Field>
      </Grid2>
      {!isProefrit&&(
        <Field label="Soort afspraak">
          <div style={{display:"flex",flexDirection:"column",gap:5}}>
            {groepen.map(g=>{
              const open=openGroepen.has(g.label);
              const geselecteerd=(g.items||[]).filter(item=>soorten.has(item.naam));
              const heeftSel=geselecteerd.length>0;
              return(
                <div key={g.label} style={{border:`1px solid ${heeftSel?T.accent:T.border}`,borderRadius:6,overflow:"hidden"}}>
                  <button onClick={()=>toggleGroepEdit(g.label)}
                    style={{width:"100%",display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 12px",background:heeftSel?`${T.accent}10`:T.surf2,border:"none",cursor:"pointer",fontFamily:"Barlow, sans-serif",textAlign:"left"}}>
                    <div style={{display:"flex",alignItems:"center",gap:8}}>
                      <span style={{fontSize:13,fontWeight:heeftSel?600:400,color:heeftSel?T.accent:T.text}}>{g.label}</span>
                      {g.intern&&<span style={{...s.badge(T.muted),fontSize:9,marginLeft:2}}>Intern</span>}
                      {heeftSel&&<span style={{...s.badge(T.accent),fontSize:10}}>{geselecteerd.length} geselecteerd</span>}
                    </div>
                    <span style={{fontSize:11,color:T.muted}}>{open?"▲":"▼"}</span>
                  </button>
                  {open&&(
                    <div style={{padding:"10px 12px",display:"flex",flexWrap:"wrap",gap:5,borderTop:`1px solid ${T.border}`,background:T.surf}}>
                      {(g.items||[]).map(item=>{
                        const sel=soorten.has(item.naam);
                        return(
                          <button key={item.naam} onClick={()=>toggleSoortEdit(item.naam)}
                            style={{padding:"6px 12px",borderRadius:4,border:`1px solid ${sel?T.accent:T.border}`,background:sel?`${T.accent}20`:"transparent",color:sel?T.accent:T.text,cursor:"pointer",fontSize:12,fontFamily:"Barlow, sans-serif",fontWeight:sel?600:400}}>
                            {item.naam}{item.duur>1?` · ${item.duur}u`:" · 1u"}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {soorten.size>0&&(
            <div style={{marginTop:10,fontSize:12,color:T.accent,fontWeight:600,padding:"8px 10px",background:`${T.accent}10`,borderRadius:4}}>
              Geschatte totale duur: {Math.min([...soorten].reduce((s,o)=>s+(duurMap[o]||1),0),8)}u
              <span style={{fontWeight:400,color:T.muted}}> (max. 8u per dag)</span>
            </div>
          )}
        </Field>
      )}
      <Field label="Opmerkingen">
        <textarea style={{...s.input,height:70,resize:"none"}} value={f.omschrijving} onChange={e=>setF(p=>({...p,omschrijving:e.target.value}))}/>
      </Field>
      {medewerkers.length>0&&(
        <Field label="Medewerker(s) (optioneel)">
          <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
            {medewerkers.map(naam=>{
              const sel=gekozenMedewerkers.has(naam);
              return(
                <button key={naam} type="button" onClick={()=>toggleMedewerker(naam)}
                  style={{padding:"6px 12px",borderRadius:4,border:`1px solid ${sel?T.accent:T.border}`,background:sel?`${T.accent}20`:"transparent",color:sel?T.accent:T.text,cursor:"pointer",fontSize:12,fontFamily:"Barlow, sans-serif",fontWeight:sel?600:400}}>
                  {naam}
                </button>
              );
            })}
          </div>
        </Field>
      )}
      {afspraakCategorieen.length>0&&(
        <Field label="Kleurcategorie (optioneel)">
          <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
            <button type="button" onClick={()=>setGekozenCategorie("")}
              style={{padding:"6px 12px",borderRadius:20,border:`1px solid ${!gekozenCategorie?T.accent:T.border}`,background:!gekozenCategorie?`${T.accent}20`:"transparent",color:!gekozenCategorie?T.accent:T.muted,cursor:"pointer",fontSize:12,fontFamily:"Barlow, sans-serif"}}>
              Geen
            </button>
            {afspraakCategorieen.map(c=>{
              const sel=gekozenCategorie===c.naam;
              return(
                <button key={c.naam} type="button" onClick={()=>setGekozenCategorie(c.naam)}
                  style={{display:"flex",alignItems:"center",gap:6,padding:"6px 12px",borderRadius:20,border:`1px solid ${sel?c.kleur:T.border}`,background:sel?`${c.kleur}25`:"transparent",color:sel?c.kleur:T.text,cursor:"pointer",fontSize:12,fontFamily:"Barlow, sans-serif",fontWeight:sel?600:400}}>
                  <span style={{width:9,height:9,borderRadius:"50%",background:c.kleur,flexShrink:0}}/>
                  {c.naam}
                </button>
              );
            })}
          </div>
        </Field>
      )}
      {afspraak.type !== "proefrit" && afspraak.status === "gepland" && onAfwerken && (
        <div style={{marginBottom:12,marginTop:16}}>
          <button onClick={onAfwerken}
            style={{width:"100%",padding:"11px",background:T.green,color:"#fff",border:"none",borderRadius:4,fontSize:14,fontWeight:600,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>
            ✓ Afwerken & Service registreren
          </button>
        </div>
      )}
      {afspraak.status === "afgewerkt" && (
        <div style={{padding:"8px 12px",background:`${T.green}15`,border:`1px solid ${T.green}40`,borderRadius:4,marginBottom:12,marginTop:16,fontSize:13,color:T.green}}>
          ✓ Afgewerkt op {afspraak.datum}
        </div>
      )}
      {afspraak.interne_opmerking && (
        <div style={{padding:"8px 12px",background:T.surf2,border:`1px solid ${T.border}`,borderRadius:4,marginBottom:12,fontSize:12,color:T.muted}}>
          <span style={{fontWeight:600,color:T.text}}>Interne opmerking: </span>{afspraak.interne_opmerking}
        </div>
      )}
      <div style={{display:"flex",gap:10,justifyContent:"space-between",marginTop:20,paddingTop:16,borderTop:`1px solid ${T.border}`}}>
        <button style={{...s.btn,background:T.red,flex:"0 0 auto"}} onClick={()=>onDelete(afspraak.id)}>Verwijderen</button>
        <div style={{display:"flex",gap:10}}>
          <button style={s.btnGhost} onClick={onClose}>Annuleer</button>
          <button style={s.btn} onClick={()=>onSave({...afspraak,...f,soort:[...soorten].join(", ")||afspraak.soort||"",duur:parseInt(f.duur),medewerker_namen:[...gekozenMedewerkers],categorie:gekozenCategorie||null})}>{isAanvraag?"Afspraak inplannen":"Opslaan"}</button>
        </div>
      </div>
    </Modal>
  );
}

function TakenPanel({taken,nieuweTask,setNieuweTask,voegTaakToe,verwijderTaak}){
  return(
    <div>
      <div style={{display:"flex",gap:6,padding:"10px 12px",borderBottom:`1px solid ${T.border}`}}>
        <input
          value={nieuweTask}
          onChange={e=>setNieuweTask(e.target.value)}
          onKeyDown={e=>e.key==="Enter"&&voegTaakToe()}
          placeholder="Nieuwe taak toevoegen..."
          style={{flex:1,padding:"7px 10px",border:`1px solid ${T.border}`,borderRadius:6,background:T.surf2,color:T.text,fontSize:12,fontFamily:"Barlow, sans-serif",outline:"none"}}
        />
        <button onClick={voegTaakToe} style={{...s.btn,padding:"7px 12px",fontSize:18,fontWeight:700,lineHeight:1,flexShrink:0}}>+</button>
      </div>
      {taken.length===0?(
        <div style={{padding:"18px 12px",color:T.muted,fontSize:12,textAlign:"center"}}>Geen taken</div>
      ):(
        taken.map(t=>{
          const dt=new Date(t.aangemaakt_op);
          const dtStr=dt.toLocaleDateString("nl-NL",{day:"numeric",month:"short"})+" "+dt.toLocaleTimeString("nl-NL",{hour:"2-digit",minute:"2-digit"});
          return(
            <div key={t.id} style={{display:"flex",gap:8,alignItems:"flex-start",padding:"9px 12px",borderBottom:`1px solid ${T.border}20`}}>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:13,color:T.text,lineHeight:1.4,wordBreak:"break-word"}}>{t.tekst}</div>
                <div style={{fontSize:10,color:T.muted,marginTop:3}}>{dtStr}</div>
              </div>
              <button onClick={()=>verwijderTaak(t.id)}
                style={{background:"none",border:"none",cursor:"pointer",color:T.muted,fontSize:15,padding:"2px 4px",flexShrink:0,lineHeight:1,borderRadius:4}}
                onMouseOver={e=>e.currentTarget.style.color=T.red}
                onMouseOut={e=>e.currentTarget.style.color=T.muted}>✕</button>
            </div>
          );
        })
      )}
    </div>
  );
}

function AgendaPage({afspraken,klanten,voorraad,onAddAfspraak,onEditAfspraak,onDeleteAfspraak,onDeleteAfspraakReeks=()=>{},onAfwerkAfspraak,geslotenDagen=[],onToggleGesloten,openingstijden,afspraakSoorten=[],klussen=[],medewerkers=[],afspraakCategorieen=[],onAddKlus=async()=>null,onRondKlusAf=()=>{},onHeropenKlus=()=>{},onDeleteKlus=()=>{},onVoegFaseToe=()=>{},onHernoemFase=()=>{},onVerwijderFase=()=>{},onRondFaseAf=()=>{},onHeropenFase=()=>{}}){
  const isMobile=useIsMobile();
  const [weekBase,setWeekBase]=useState(TODAY);
  const [modal,setModal]=useState(false);
  const [editAfspraak,setEditAfspraak]=useState(null);
  const [detailAfspraakId,setDetailAfspraakId]=useState(null);
  const detailAfspraak = detailAfspraakId ? (afspraken||[]).find(a=>a.id===detailAfspraakId)||null : null;
  const [afwerkAfspraakItem,setAfwerkAfspraakItem]=useState(null);
  const [klusSessie,setKlusSessie]=useState(null);
  const [dragId,setDragId]=useState(null);
  const [selDay,setSelDay]=useState(TODAY);
  const [taken,setTaken]=useState([]);
  const [nieuweTask,setNieuweTask]=useState("");
  const [takenOpen,setTakenOpen]=useState(true);

  useEffect(()=>{
    (async()=>{
      const {supabase}=await import("../lib/supabase.js");
      const {data}=await supabase.from("taken").select("*").order("aangemaakt_op");
      setTaken(data||[]);
    })();
  },[]);

  const voegTaakToe=async()=>{
    if(!nieuweTask.trim()) return;
    const {supabase}=await import("../lib/supabase.js");
    const {data:{user}}=await supabase.auth.getUser();
    if(!user) return; // sessie verlopen
    const {data}=await supabase.from("taken").insert({tekst:nieuweTask.trim(),user_id:user.id}).select().single();
    if(data) setTaken(p=>[...p,data]);
    setNieuweTask("");
  };

  const verwijderTaak=async(id)=>{
    const {supabase}=await import("../lib/supabase.js");
    await supabase.from("taken").delete().eq("id",id);
    setTaken(p=>p.filter(t=>t.id!==id));
  };

  // Splits geplande vs aangevraagde afspraken
  const geplandAfspraken=afspraken.filter(a=>a.status!=="aangevraagd");
  const aanvragen=afspraken.filter(a=>a.status==="aangevraagd").sort((a,b)=>a.datum.localeCompare(b.datum));
  const getMotorInfo=(motorId)=>{
    const motor=(klanten||[]).flatMap(k=>k.motoren||[]).find(m=>m.id===motorId);
    if(!motor) return {label:null,km:null,kenteken:null};
    const lastKm=(motor.kmHistory||[]).slice().sort((x,y)=>x.datum.localeCompare(y.datum)).pop()?.km||null;
    return {label:[motor.merk,motor.model].filter(Boolean).join(" ")||null,km:lastKm,kenteken:motor.kenteken||null};
  };
  const weekDates=getWeekDates(weekBase);
  const prev=()=>setWeekBase(plusDagen(weekDates[0],-7));
  const next=()=>setWeekBase(plusDagen(weekDates[0],7));
  // Dynamic grid range: expand for internals that fall outside 9-17
  const weekApts=geplandAfspraken.filter(a=>weekDates.includes(a.datum)&&a.tijd);
  const minAptStart=weekApts.length>0?Math.min(...weekApts.map(a=>timeToMin(a.tijd))):WSTART;
  const maxAptEnd=weekApts.length>0?Math.max(...weekApts.map(a=>timeToMin(a.tijd)+(parseInt(a.duur)||1)*60)):WEND;
  const GRID_START=Math.floor(Math.min(WSTART,minAptStart)/60)*60;
  const GRID_END=Math.ceil(Math.max(WEND,maxAptEnd)/60)*60;
  const TOTAL_MIN_EFF=GRID_END-GRID_START;
  const HOURS_EFF=Array.from({length:TOTAL_MIN_EFF/60},(_,i)=>GRID_START/60+i);
  const CAL_H=Math.max(440,Math.round(TOTAL_MIN_EFF*440/480));

  // Dag gesloten op basis van instellingen openingstijden
  const DAGMAP=["zo","ma","di","wo","do","vr","za"];
  const isDagGesloten=(datum)=>{
    if(geslotenDagen.includes(datum)) return true;
    if(openingstijden){
      const dow=new Date(datum).getDay();
      const dagKey=DAGMAP[dow];
      return openingstijden[dagKey]?.gesloten===true;
    }
    return false;
  };

  const handleDrop=(datum,e)=>{
    e.preventDefault();
    if(!dragId) return;
    const afs=afspraken.find(a=>a.id===dragId);
    if(afs && afs.datum!==datum) onEditAfspraak({...afs,datum});
    setDragId(null);
  };

  // ── Mobile day-list view ─────────────────────────────────────────────────
  if(isMobile){
    const dayApts=geplandAfspraken.filter(a=>a.datum===selDay).sort((a,b)=>(a.tijd||"").localeCompare(b.tijd||""));
    const gesloten=isDagGesloten(selDay);
    return(
      <div>
        {/* Week strip */}
        <div style={{display:"flex",gap:6,overflowX:"auto",marginBottom:16,paddingBottom:4}}>
          {weekDates.map((d,i)=>{
            const cnt=geplandAfspraken.filter(a=>a.datum===d).length;
            const isGesloten=isDagGesloten(d);
            return(
              <button key={d} onClick={()=>setSelDay(d)} style={{flexShrink:0,display:"flex",flexDirection:"column",alignItems:"center",gap:2,padding:"8px 12px",borderRadius:6,border:`1px solid ${d===selDay?T.accent:T.border}`,background:d===selDay?`${T.accent}20`:"transparent",color:isGesloten?T.red:d===selDay?T.accent:T.muted,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>
                <span style={{fontSize:10,fontWeight:600}}>{DAYS_NL[i]}</span>
                <span style={{fontSize:14,fontWeight:d===TODAY?700:500,color:d===TODAY&&d!==selDay?T.text:"inherit"}}>{fmtDate(d)}</span>
                {cnt>0&&<span style={{width:6,height:6,borderRadius:"50%",background:d===selDay?"#fff":T.accent,display:"block"}}/>}
              </button>
            );
          })}
        </div>
        {/* Nav */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
          <div style={{display:"flex",gap:6}}>
            <button style={s.btnGhost} onClick={prev}>← Week</button>
            <button style={s.btnGhost} onClick={next}>Week →</button>
          </div>
          <button style={s.btn} onClick={()=>setModal(true)}>+ Afspraak</button>
        </div>
        {/* Day appointments */}
        {gesloten?(
          <div style={{...s.card,textAlign:"center",color:T.red,fontSize:13,padding:20}}>GESLOTEN</div>
        ):dayApts.length===0?(
          <div style={{color:T.muted,fontSize:13,textAlign:"center",padding:"30px 0"}}>Geen afspraken op {fmtDate(selDay)}</div>
        ):(
          <div style={{display:"flex",flexDirection:"column",gap:8}}>
            {dayApts.map(a=>{
              const kleur=getAfspraakKleur(a, afspraakCategorieen);
              const naam=a.type==="proefrit"?(a.naam||a.klant):a.type==="intern"?(a.naam||a.klant||"Intern"):a.klant;
              const internMotor=a.type==="intern"&&a.voorraad_motor_id?(voorraad||[]).find(m=>m.id===a.voorraad_motor_id):null;
              const motorSub=a.type==="proefrit"?(a.motorLabel||"🏍 proefrit"):a.type==="intern"&&internMotor?`${internMotor.merk} ${internMotor.model}`.trim():null;
              const typLabel=a.type==="intern"?"Intern":a.type==="proefrit"?"Proefrit":"Service";
              return(
                <div key={a.id} onClick={()=>setDetailAfspraakId(a.id)} style={{...s.card,display:"flex",gap:12,alignItems:"flex-start",padding:"12px 14px",cursor:"pointer",border:`1px solid ${kleur}40`}}>
                  <div style={{background:kleur,color:"#fff",padding:"4px 8px",borderRadius:3,fontSize:13,fontWeight:700,whiteSpace:"nowrap",flexShrink:0}}>{a.tijd||"—"}</div>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:10,fontWeight:700,color:kleur,textTransform:"uppercase",letterSpacing:0.5,marginBottom:2}}>{a.categorie||typLabel}</div>
                    <div style={{fontSize:14,fontWeight:600}}>{naam}</div>
                    {a.soort&&<div style={{fontSize:12,color:T.text,fontWeight:500,marginTop:2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{a.soort}</div>}
                    <div style={{fontSize:12,color:T.muted,marginTop:1}}>{a.duur}u{motorSub?` · ${motorSub}`:(a.opmerking||a.omschrijving)?` · ${a.opmerking||a.omschrijving}`:""}{(a.medewerker_namen||[]).length>0?` · 👤 ${a.medewerker_namen.join(", ")}`:""}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {/* Aanvragen */}
        {aanvragen.length>0&&(
          <div style={{marginTop:20}}>
            <div style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:700,fontSize:14,letterSpacing:1,textTransform:"uppercase",color:T.yellow,marginBottom:10}}>
              Aanvragen ({aanvragen.length})
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:8}}>
              {aanvragen.map(a=>{
                const mi=a.motor_id?getMotorInfo(a.motor_id):{label:null,km:null,kenteken:null};
                return(
                <div key={a.id} style={{...s.card,padding:"12px 14px",border:`1px solid ${T.yellow}35`,background:`${T.yellow}08`}}>
                  <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:4,flexWrap:"wrap"}}>
                    {a.type&&TYPE_LABEL[a.type]&&<span style={{...s.badge(T.accent),fontSize:10,fontWeight:700}}>{TYPE_LABEL[a.type]}</span>}
                    <span style={{fontSize:13,fontWeight:600}}>{a.klant||"Onbekende klant"}</span>
                    <span style={{fontSize:12,color:T.muted}}>· {a.datum}</span>
                  </div>
                  {(mi.label||mi.kenteken)&&(
                    <div style={{fontSize:12,color:T.text,marginBottom:4,display:"flex",gap:8,alignItems:"center"}}>
                      <span>🏍️</span>
                      <span>{[mi.label,mi.kenteken].filter(Boolean).join(" — ")}</span>
                      {mi.km&&<span style={{color:T.muted}}>· {mi.km.toLocaleString("nl-NL")} km</span>}
                    </div>
                  )}
                  {(a.opmerking||a.omschrijving)&&<div style={{fontSize:12,color:T.muted,marginBottom:8}}>{a.opmerking||a.omschrijving}</div>}
                  {a.soort&&<div style={{fontSize:12,color:T.text,fontWeight:500,marginBottom:8}}>{a.soort}</div>}
                  <div style={{display:"flex",gap:8}}>
                    <button style={{...s.btn,flex:1,padding:"8px"}} onClick={()=>setEditAfspraak(a)}>Inplannen</button>
                    <button style={{...s.btn,flex:1,padding:"8px",background:T.red}} onClick={()=>onDeleteAfspraak(a.id)}>Afwijzen</button>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        )}
        {/* Taken (mobiel) */}
        <div style={{marginTop:24}}>
          <div style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:700,fontSize:14,letterSpacing:1,textTransform:"uppercase",color:T.text,marginBottom:8}}>
            TAKEN{taken.length>0&&<span style={{fontWeight:400,color:T.muted,fontSize:12}}> ({taken.length})</span>}
          </div>
          <div style={{...s.card,padding:0,overflow:"hidden"}}><TakenPanel taken={taken} nieuweTask={nieuweTask} setNieuweTask={setNieuweTask} voegTaakToe={voegTaakToe} verwijderTaak={verwijderTaak}/></div>
        </div>
        {modal&&<AfspraakModal afspraken={geplandAfspraken} klanten={klanten} geslotenDagen={geslotenDagen} openingstijden={openingstijden} afspraakSoorten={afspraakSoorten} voorraad={voorraad} klussen={klussen} onAddKlus={onAddKlus} medewerkers={medewerkers} afspraakCategorieen={afspraakCategorieen} initialDatum={selDay} onSave={a=>{onAddAfspraak(a);setModal(false);}} onClose={()=>setModal(false)}/>}
        {detailAfspraak&&(
          <AfspraakDetailModal
            afspraak={detailAfspraak}
            klanten={klanten}
            voorraad={voorraad}
            klussen={klussen}
            afspraken={afspraken}
            afspraakCategorieen={afspraakCategorieen}
            onClose={()=>setDetailAfspraakId(null)}
            onEdit={()=>{setEditAfspraak(detailAfspraak);setDetailAfspraakId(null);}}
            onDelete={id=>{onDeleteAfspraak(id);setDetailAfspraakId(null);}}
            onDeleteReeks={a=>{onDeleteAfspraakReeks(a);setDetailAfspraakId(null);}}
            onAfwerken={()=>{setAfwerkAfspraakItem(detailAfspraak);setDetailAfspraakId(null);}}
            onSessieToevoegen={(klus,faseNaam)=>{setKlusSessie({...klus,faseNaam});setDetailAfspraakId(null);}}
            onRondKlusAf={onRondKlusAf} onHeropenKlus={onHeropenKlus} onDeleteKlus={onDeleteKlus}
            onVoegFaseToe={onVoegFaseToe} onHernoemFase={onHernoemFase} onVerwijderFase={onVerwijderFase} onRondFaseAf={onRondFaseAf} onHeropenFase={onHeropenFase}/>
        )}
        {klusSessie&&(
          <AfspraakModal afspraken={afspraken||[]} klanten={klanten} voorraad={voorraad}
            initialModus={klusSessie.voorraad_motor_id?"intern":"bestaand"}
            initialInternMotorId={klusSessie.voorraad_motor_id||""} initialInternMotorType="voorraad"
            initialSelKlantId={klusSessie.motor_id?(klanten||[]).find(k=>(k.motoren||[]).some(m=>m.id===klusSessie.motor_id))?.id||"":""}
            initialMotorId={klusSessie.motor_id||""}
            initialKlusId={klusSessie.id} initialFaseNaam={klusSessie.faseNaam} initialOmschrijving={klusSessie.titel}
            geslotenDagen={geslotenDagen} openingstijden={openingstijden} afspraakSoorten={afspraakSoorten} klussen={klussen} medewerkers={medewerkers} afspraakCategorieen={afspraakCategorieen}
            onSave={f=>{onAddAfspraak(f);setKlusSessie(null);}} onClose={()=>setKlusSessie(null)}/>
        )}
        {editAfspraak&&(
          <AfspraakEditModal afspraak={editAfspraak} klanten={klanten} voorraad={voorraad}
            afspraakSoorten={afspraakSoorten} medewerkers={medewerkers} afspraakCategorieen={afspraakCategorieen}
            onSave={a=>{onEditAfspraak(a);setEditAfspraak(null);}}
            onDelete={id=>{onDeleteAfspraak(id);setEditAfspraak(null);}}
            onClose={()=>setEditAfspraak(null)}
            onAfwerken={()=>{setAfwerkAfspraakItem(editAfspraak);setEditAfspraak(null);}}/>
        )}
        {afwerkAfspraakItem&&(
          <AfwerkModal
            afspraak={afwerkAfspraakItem}
            klanten={klanten}
            voorraad={voorraad}
            onSave={onAfwerkAfspraak}
            onClose={()=>setAfwerkAfspraakItem(null)}/>
        )}
      </div>
    );
  }

  // ── Desktop week-grid view ────────────────────────────────────────────────
  return(
    <div>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
        <div style={{display:"flex",gap:8,alignItems:"center"}}>
          <button style={s.btnGhost} onClick={prev}>← Vorige</button>
          <span style={{fontSize:13,color:T.muted,minWidth:120,textAlign:"center"}}>{fmtDate(weekDates[0])} – {fmtDate(weekDates[5])}</span>
          <button style={s.btnGhost} onClick={next}>Volgende →</button>
        </div>
        <button style={s.btn} onClick={()=>setModal(true)}>+ Afspraak</button>
      </div>

      <div style={{display:"flex",gap:16,alignItems:"flex-start"}}>
      {/* Hoofdinhoud */}
      <div style={{flex:1,minWidth:0}}>

      <div style={{...s.card,padding:0,overflow:"hidden"}}>
        {/* Dag headers */}
        <div style={{display:"grid",gridTemplateColumns:"44px repeat(6,1fr)",borderBottom:`1px solid ${T.border}`}}>
          <div/>
          {weekDates.map((d,i)=>{
            const gesloten=isDagGesloten(d);
            return(
              <div key={d} style={{padding:"10px 6px",textAlign:"center",borderLeft:`1px solid ${T.border}`,background:gesloten?`${T.red}10`:d===TODAY?`${T.accent}18`:"transparent"}}>
                <div style={{fontSize:10,color:T.muted,letterSpacing:1}}>{DAYS_NL[i]}</div>
                <div style={{fontSize:13,fontWeight:d===TODAY?700:400,color:gesloten?T.red:d===TODAY?T.accent:T.text,marginTop:2}}>{fmtDate(d)}</div>
                {gesloten
                  ? <div style={{fontSize:9,color:T.red,marginTop:2}}>GESLOTEN</div>
                  : <div style={{fontSize:9,color:T.muted,marginTop:2}}>
                      {openingstijden&&!openingstijden[DAGMAP[new Date(d).getDay()]]?.gesloten
                        ? `${openingstijden[DAGMAP[new Date(d).getDay()]]?.open||"09:00"}–${openingstijden[DAGMAP[new Date(d).getDay()]]?.sluit||"17:00"}`
                        : "09:00–17:00"}
                    </div>
                }
                {/* Dag blokkeren / deblokkeren bij klik */}
                <div onClick={()=>onToggleGesloten(d, !geslotenDagen.includes(d))}
                  style={{fontSize:9,color:geslotenDagen.includes(d)?T.green:T.muted,cursor:"pointer",marginTop:2,textDecoration:"underline"}}>
                  {geslotenDagen.includes(d)?"deblokkeer":"blokkeer"}
                </div>
              </div>
            );
          })}
        </div>

        {/* Tijdrooster */}
        <div style={{display:"grid",gridTemplateColumns:"44px repeat(6,1fr)",height:CAL_H}}>
          <div style={{position:"relative",borderRight:`1px solid ${T.border}`}}>
            {HOURS_EFF.map(h=>(
              <div key={h} style={{position:"absolute",top:`${(h*60-GRID_START)/TOTAL_MIN_EFF*100}%`,right:6,fontSize:10,color:T.muted,transform:"translateY(-50%)"}}>
                {h}:00
              </div>
            ))}
          </div>

          {weekDates.map((d)=>{
            const apts=geplandAfspraken.filter(a=>a.datum===d);
            const gesloten=isDagGesloten(d);
            return(
              <div key={d}
                style={{borderLeft:`1px solid ${T.border}`,position:"relative",background:gesloten?`${T.red}06`:d===TODAY?`${T.accent}04`:"transparent"}}
                onDragOver={e=>{e.preventDefault();}}
                onDrop={e=>handleDrop(d,e)}>
                {HOURS_EFF.map(h=>(
                  <div key={h} style={{position:"absolute",top:`${(h*60-GRID_START)/TOTAL_MIN_EFF*100}%`,left:0,right:0,borderTop:`1px solid ${T.border}18`}}/>
                ))}
                {gesloten&&(
                  <div style={{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",pointerEvents:"none"}}>
                    <div style={{fontSize:11,color:T.red,fontWeight:600,opacity:0.6}}>GESLOTEN</div>
                  </div>
                )}
                {apts.map(a=>{
                  const startMin=timeToMin(a.tijd||"09:00")-GRID_START;
                  const top=Math.max(0,startMin/TOTAL_MIN_EFF*100);
                  const height=Math.min((a.duur||1)*60/TOTAL_MIN_EFF*100,100-top);
                  const kleur=getAfspraakKleur(a, afspraakCategorieen);
                  const displayNaam=a.type==="proefrit"?(a.naam||a.klant):a.klant;
                  const displaySub=a.type==="proefrit"?(a.motorLabel||"🏍 proefrit"):(a.omschrijving||a.opmerking||"");
                  return(
                    <div key={a.id}
                      draggable
                      onDragStart={()=>setDragId(a.id)}
                      onDragEnd={()=>setDragId(null)}
                      onClick={()=>setDetailAfspraakId(a.id)}
                      style={{position:"absolute",top:`${top}%`,height:`${height}%`,left:3,right:3,
                        background:dragId===a.id?`${kleur}15`:`${kleur}28`,
                        border:`1px solid ${kleur}80`,borderRadius:4,padding:"4px 6px",
                        overflow:"hidden",cursor:"grab",userSelect:"none",
                        boxShadow:dragId===a.id?"0 2px 8px rgba(0,0,0,0.4)":"none",
                        transition:"opacity 0.1s"}}>
                      <div style={{fontSize:11,fontWeight:700,color:kleur}}>{a.tijd}</div>
                      <div style={{fontSize:10,color:T.text,marginTop:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{displayNaam}</div>
                      {height>8&&a.soort&&<div style={{fontSize:10,color:T.text,fontWeight:500,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{a.soort}</div>}
                      {height>8&&<div style={{fontSize:10,color:T.muted}}>{a.duur}u{!a.soort&&displaySub?` · ${displaySub}`:""}{(a.medewerker_namen||[]).length>0?` · ${a.medewerker_namen.join(", ")}`:""}</div>}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      <div style={{fontSize:11,color:T.muted,marginTop:8}}>💡 Klik een afspraak voor details · Sleep naar een andere dag</div>

      {/* Aanvragen van klanten */}
      {aanvragen.length>0&&(
        <div style={{marginTop:20}}>
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:12}}>
            <div style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:700,fontSize:15,letterSpacing:1,textTransform:"uppercase",color:T.yellow}}>
              Aanvragen klanten
            </div>
            <span style={{...s.badge(T.yellow),fontSize:11}}>{aanvragen.length}</span>
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:8}}>
            {aanvragen.map(a=>{
              const mi=a.motor_id?getMotorInfo(a.motor_id):{label:null,km:null,kenteken:null};
              return(
              <div key={a.id} style={{...s.card,display:"flex",justifyContent:"space-between",alignItems:"center",padding:"12px 16px",border:`1px solid ${T.yellow}35`,background:`${T.yellow}08`}}>
                <div>
                  <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:4}}>
                    <span style={{...s.badge(T.yellow),fontSize:10}}>Aanvraag</span>
                    {a.type&&TYPE_LABEL[a.type]&&<span style={{...s.badge(T.accent),fontSize:10,fontWeight:700}}>{TYPE_LABEL[a.type]}</span>}
                    <span style={{fontSize:13,fontWeight:600}}>{a.klant||"Onbekende klant"}</span>
                    <span style={{fontSize:12,color:T.muted}}>· {a.datum}</span>
                  </div>
                  {(mi.label||mi.kenteken)&&(
                    <div style={{fontSize:12,color:T.text,marginBottom:3,display:"flex",gap:8,alignItems:"center"}}>
                      <span>🏍️</span>
                      <span>{[mi.label,mi.kenteken].filter(Boolean).join(" — ")}</span>
                      {mi.km&&<span style={{color:T.muted}}>· {mi.km.toLocaleString("nl-NL")} km</span>}
                    </div>
                  )}
                  {(a.opmerking||a.omschrijving)&&(
                    <div style={{fontSize:12,color:T.muted}}>{a.opmerking||a.omschrijving}</div>
                  )}
                  {a.soort&&<div style={{fontSize:12,color:T.text,fontWeight:500,marginTop:2}}>{a.soort}</div>}
                </div>
                <div style={{display:"flex",gap:8,flexShrink:0,marginLeft:16}}>
                  <button style={{...s.btn,background:T.accent}} onClick={()=>setEditAfspraak(a)}>
                    Inplannen
                  </button>
                  <button style={{...s.btn,background:T.red}} onClick={()=>onDeleteAfspraak(a.id)}>
                    Afwijzen
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      </div>{/* einde hoofdinhoud */}

      {/* Taken sidebar */}
      <div style={{width:takenOpen?250:36,flexShrink:0,transition:"width 0.15s"}}>
        <div style={{...s.card,padding:0,overflow:"hidden"}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"10px 12px",borderBottom:`1px solid ${T.border}`,minHeight:40}}>
            {takenOpen&&(
              <div style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:700,fontSize:13,letterSpacing:1,color:T.text,display:"flex",alignItems:"center",gap:6}}>
                TAKEN{taken.length>0&&<span style={{fontSize:11,fontWeight:400,color:T.muted}}> ({taken.length})</span>}
              </div>
            )}
            <button onClick={()=>setTakenOpen(p=>!p)}
              style={{background:"none",border:"none",cursor:"pointer",color:T.muted,fontSize:16,padding:"0 2px",lineHeight:1,marginLeft:"auto"}}>
              {takenOpen?"›":"‹"}
            </button>
          </div>
          {takenOpen&&<TakenPanel taken={taken} nieuweTask={nieuweTask} setNieuweTask={setNieuweTask} voegTaakToe={voegTaakToe} verwijderTaak={verwijderTaak}/>}
        </div>
      </div>

      </div>{/* einde flex row */}

      {modal&&<AfspraakModal afspraken={geplandAfspraken} klanten={klanten} geslotenDagen={geslotenDagen} openingstijden={openingstijden} afspraakSoorten={afspraakSoorten} voorraad={voorraad} klussen={klussen} onAddKlus={onAddKlus} medewerkers={medewerkers} afspraakCategorieen={afspraakCategorieen} onSave={a=>{onAddAfspraak(a);setModal(false);}} onClose={()=>setModal(false)}/>}
      {detailAfspraak&&(
        <AfspraakDetailModal
          afspraak={detailAfspraak}
          klanten={klanten}
          voorraad={voorraad}
          klussen={klussen}
          afspraken={afspraken}
          afspraakCategorieen={afspraakCategorieen}
          onClose={()=>setDetailAfspraakId(null)}
          onEdit={()=>{setEditAfspraak(detailAfspraak);setDetailAfspraakId(null);}}
          onDelete={id=>{onDeleteAfspraak(id);setDetailAfspraakId(null);}}
          onDeleteReeks={a=>{onDeleteAfspraakReeks(a);setDetailAfspraakId(null);}}
          onAfwerken={()=>{setAfwerkAfspraakItem(detailAfspraak);setDetailAfspraakId(null);}}
          onSessieToevoegen={(klus,faseNaam)=>{setKlusSessie({...klus,faseNaam});setDetailAfspraakId(null);}}
          onRondKlusAf={onRondKlusAf} onHeropenKlus={onHeropenKlus} onDeleteKlus={onDeleteKlus}
          onVoegFaseToe={onVoegFaseToe} onHernoemFase={onHernoemFase} onVerwijderFase={onVerwijderFase} onRondFaseAf={onRondFaseAf} onHeropenFase={onHeropenFase}/>
      )}
      {klusSessie&&(
        <AfspraakModal afspraken={afspraken||[]} klanten={klanten} voorraad={voorraad}
          initialModus="intern" initialInternMotorId={klusSessie.voorraad_motor_id||klusSessie.motor_id} initialInternMotorType={klusSessie.voorraad_motor_id?"voorraad":"klant"}
          initialInternKlantId={klusSessie.motor_id?(klanten||[]).find(k=>(k.motoren||[]).some(m=>m.id===klusSessie.motor_id))?.id||"":""}
          initialInternKlantNaam={klusSessie.motor_id?(klanten||[]).find(k=>(k.motoren||[]).some(m=>m.id===klusSessie.motor_id))?.naam||"":""}
          initialKlusId={klusSessie.id} initialFaseNaam={klusSessie.faseNaam} initialOmschrijving={klusSessie.titel}
          geslotenDagen={geslotenDagen} openingstijden={openingstijden} afspraakSoorten={afspraakSoorten} klussen={klussen} medewerkers={medewerkers} afspraakCategorieen={afspraakCategorieen}
          onSave={f=>{onAddAfspraak(f);setKlusSessie(null);}} onClose={()=>setKlusSessie(null)}/>
      )}
      {editAfspraak&&(
        <AfspraakEditModal
          afspraak={editAfspraak}
          klanten={klanten}
          voorraad={voorraad}
          afspraakSoorten={afspraakSoorten}
          medewerkers={medewerkers}
          afspraakCategorieen={afspraakCategorieen}
          onSave={a=>{onEditAfspraak(a);setEditAfspraak(null);}}
          onDelete={id=>{onDeleteAfspraak(id);setEditAfspraak(null);}}
          onClose={()=>setEditAfspraak(null)}
          onAfwerken={()=>{setAfwerkAfspraakItem(editAfspraak);setEditAfspraak(null);}}/>
      )}
      {afwerkAfspraakItem&&(
        <AfwerkModal
          afspraak={afwerkAfspraakItem}
          klanten={klanten}
          voorraad={voorraad}
          onSave={onAfwerkAfspraak}
          onClose={()=>setAfwerkAfspraakItem(null)}/>
      )}
    </div>
  );
}

// ── App Root ─────────────────────────────────────────────────────────────────
// ── Instellingen Page ─────────────────────────────────────────────────────────
const DAGEN = ["ma","di","wo","do","vr","za","zo"];
const DAG_LABELS = {ma:"Maandag",di:"Dinsdag",wo:"Woensdag",do:"Donderdag",vr:"Vrijdag",za:"Zaterdag",zo:"Zondag"};
const DEFAULT_TIJDEN = {
  ma:{open:"09:00",sluit:"17:00",gesloten:false}, di:{open:"09:00",sluit:"17:00",gesloten:false},
  wo:{open:"09:00",sluit:"17:00",gesloten:false}, do:{open:"09:00",sluit:"17:00",gesloten:false},
  vr:{open:"09:00",sluit:"17:00",gesloten:false}, za:{open:"10:00",sluit:"15:00",gesloten:false},
  zo:{open:"",sluit:"",gesloten:true}
};

function NieuweGroepRij({onAdd}){
  const [naam,setNaam]=useState("");
  return(
    <div style={{display:"flex",gap:6,alignItems:"center",marginTop:8}}>
      <input style={{...s.input,flex:1,padding:"6px 8px",fontSize:12}} placeholder="Naam nieuwe groep..." value={naam} onChange={e=>setNaam(e.target.value)}/>
      <button style={{...s.btn,padding:"6px 12px",fontSize:12,flexShrink:0}} disabled={!naam.trim()} onClick={()=>{if(naam.trim()){onAdd(naam.trim());setNaam("");}}}>+ Groep</button>
    </div>
  );
}
function NieuweItemRij({onAdd}){
  const [naam,setNaam]=useState("");
  const [duur,setDuur]=useState(1);
  return(
    <div style={{display:"flex",gap:6,alignItems:"center"}}>
      <input style={{...s.input,flex:1,padding:"6px 8px",fontSize:12}} placeholder="Naam werkzaamheid" value={naam} onChange={e=>setNaam(e.target.value)}/>
      <input style={{...s.input,width:52,padding:"6px 8px",fontSize:12,textAlign:"center"}} type="number" min="1" max="8" value={duur} onChange={e=>setDuur(Number(e.target.value))} placeholder="u"/>
      <button style={{...s.btn,padding:"6px 12px",fontSize:12,flexShrink:0}} onClick={()=>{if(naam.trim()){onAdd(naam.trim(),duur||1);setNaam("");setDuur(1);}}} disabled={!naam.trim()}>+</button>
    </div>
  );
}
// Melding onder een lijst die direct wordt opgeslagen
function OpslaanStatus({status}){
  if(!status) return null;
  const kleur=status==="ok"?T.green:status==="bezig"?T.muted:T.red;
  const tekst=status==="ok"?"✓ Opgeslagen":status==="bezig"?"Opslaan…":`⚠ ${status}`;
  return <div style={{fontSize:12,color:kleur,marginTop:8}}>{tekst}</div>;
}

function NieuweNaamRij({onAdd,placeholder="Naam"}){
  const [naam,setNaam]=useState("");
  const voegToe=()=>{if(naam.trim()){onAdd(naam.trim());setNaam("");}};
  return(
    <div style={{display:"flex",gap:6,alignItems:"center",marginTop:8}}>
      <input style={{...s.input,flex:1,padding:"6px 8px",fontSize:12}} placeholder={placeholder} value={naam} onChange={e=>setNaam(e.target.value)} onKeyDown={e=>e.key==="Enter"&&voegToe()}/>
      <button style={{...s.btn,padding:"6px 12px",fontSize:12,flexShrink:0}} disabled={!naam.trim()} onClick={voegToe}>+</button>
    </div>
  );
}
// Instellingen → Onderhoudslijst: welke controlepunten materiaal zijn en met welke tekst ze op
// de factuur komen (sjabloon.materiaal). Direct opgeslagen.
function MateriaalInstellingen({sjabloon, onSave}){
  const [teksten,setTeksten]=useState(sjabloon.materiaal||{});
  const [status,setStatus]=useState(null);
  useEffect(()=>setTeksten(sjabloon.materiaal||{}),[sjabloon.materiaal]);
  const bewaar=async(nieuw)=>{
    const vorige=teksten;
    setTeksten(nieuw); setStatus("bezig");
    try{ await onSave({...sjabloon,materiaal:nieuw}); setStatus("ok"); setTimeout(()=>setStatus(st=>st==="ok"?null:st),2000); }
    catch(e){ setTeksten(vorige); setStatus("Opslaan mislukt: "+(e.message||"onbekende fout")); }
  };
  const zet=(naam,aan)=>{
    const nieuw={...teksten};
    if(aan) nieuw[naam]=naam; else delete nieuw[naam];
    bewaar(nieuw);
  };
  const tekstKlaar=(naam,waarde)=>{
    const t=waarde.trim();
    if(!t||t===(sjabloon.materiaal||{})[naam]){ setTeksten(p=>({...p,[naam]:(sjabloon.materiaal||{})[naam]})); return; }
    bewaar({...teksten,[naam]:t});
  };
  return(
    <>
      {sjabloon.controle.map(naam=>{
        const aan=teksten[naam]!=null;
        return(
          <div key={naam} style={{display:"flex",alignItems:"center",gap:8,padding:"5px 0",borderBottom:`1px solid ${T.border}`,flexWrap:"wrap"}}>
            <label style={{display:"flex",alignItems:"center",gap:8,flex:"1 1 200px",cursor:"pointer",fontSize:13,userSelect:"none"}}>
              <input type="checkbox" checked={aan} onChange={e=>zet(naam,e.target.checked)} disabled={status==="bezig"} style={{accentColor:T.accent,width:15,height:15,flexShrink:0}}/>
              <span style={{color:aan?T.text:T.muted}}>{naam}</span>
            </label>
            {aan&&(
              <input style={{...s.input,flex:"1 1 160px",padding:"5px 8px",fontSize:12}} value={teksten[naam]} aria-label={`Tekst op de factuur voor ${naam}`}
                onChange={e=>setTeksten(p=>({...p,[naam]:e.target.value}))} onBlur={e=>tekstKlaar(naam,e.target.value)}
                onKeyDown={e=>e.key==="Enter"&&e.currentTarget.blur()}/>
            )}
          </div>
        );
      })}
      <OpslaanStatus status={status}/>
    </>
  );
}

// Lijst met namen in Instellingen: toevoegen, wijzigen, verwijderen en verplaatsen; direct
// opgeslagen via onSave(nieuweLijst, info) (gooit bij een fout, dan gaat de lijst terug). Bij een
// naamswijziging is info = { hernoemd: { van, naar } }, zodat de aanroeper ook wat ervan afhangt
// kan bijwerken. Voor extra's bij verkoop, de onderhoudslijst en de vaste factuurregels.
const GEEN_NAMEN=[];
function LijstBeheer({lijst=GEEN_NAMEN, onSave, placeholder="Naam", leeg="Nog niets toegevoegd."}){
  const [items,setItems]=useState(lijst);
  const [status,setStatus]=useState(null);
  const [bewerk,setBewerk]=useState(null); // { i, tekst }
  const annuleer=useRef(false);
  useEffect(()=>setItems(lijst),[lijst]);
  const bewaar=async(nieuw,info)=>{
    const vorige=items;
    setItems(nieuw); setStatus("bezig");
    try{
      await onSave(nieuw,info);
      setStatus("ok"); setTimeout(()=>setStatus(st=>st==="ok"?null:st),2000);
    }catch(e){ setItems(vorige); setStatus("Opslaan mislukt: "+(e.message||"onbekende fout")); }
  };
  const bestaat=(naam,behalve=-1)=>items.some((x,j)=>j!==behalve&&x.trim().toLowerCase()===naam.trim().toLowerCase());
  const voegToe=(naam)=>{
    if(bestaat(naam)){ setStatus(`"${naam}" staat er al.`); return; }
    bewaar([...items,naam]);
  };
  const verplaats=(i,stap)=>{
    const j=i+stap; if(j<0||j>=items.length) return;
    const nieuw=[...items]; [nieuw[i],nieuw[j]]=[nieuw[j],nieuw[i]];
    bewaar(nieuw);
  };
  const begin=(i)=>{ if(status!=="bezig"){ annuleer.current=false; setBewerk({i,tekst:items[i]}); } };
  // Opslaan gebeurt bij het verlaten van het veld (Enter of wegtikken); Escape annuleert
  const klaar=()=>{
    const b=bewerk; setBewerk(null);
    if(!b||annuleer.current) return;
    const van=items[b.i], naar=b.tekst.trim();
    if(!naar||naar===van) return;
    if(bestaat(naar,b.i)){ setStatus(`"${naar}" staat er al.`); return; }
    bewaar(items.map((x,j)=>j===b.i?naar:x),{hernoemd:{van,naar}});
  };
  const pijl=(uit)=>({background:"none",border:"none",cursor:uit?"default":"pointer",color:T.muted,opacity:uit?0.3:1,fontSize:13,padding:"2px 6px"});
  return(
    <>
      <div style={{display:"flex",flexDirection:"column",gap:6,marginBottom:6}}>
        {items.map((naam,i)=>(
          <div key={naam} style={{display:"flex",alignItems:"center",gap:6,padding:"6px 10px",background:T.surf2,border:`1px solid ${bewerk?.i===i?T.accent:T.border}`,borderRadius:6,fontSize:13}}>
            {bewerk?.i===i?(
              <input autoFocus value={bewerk.tekst} aria-label={`Nieuwe naam voor ${naam}`}
                onChange={e=>setBewerk({i,tekst:e.target.value})}
                onKeyDown={e=>{ if(e.key==="Enter") e.currentTarget.blur(); if(e.key==="Escape"){ annuleer.current=true; e.currentTarget.blur(); } }}
                onBlur={klaar}
                style={{...s.input,flex:1,minWidth:0,padding:"4px 8px",fontSize:13}}/>
            ):(
              <span onClick={()=>begin(i)} title="Tik om de naam aan te passen" style={{flex:1,minWidth:0,cursor:"text"}}>{naam}</span>
            )}
            {bewerk?.i!==i&&(
              <button onClick={()=>begin(i)} disabled={status==="bezig"} title="Naam wijzigen" aria-label={`${naam} wijzigen`}
                style={{background:"none",border:"none",cursor:"pointer",color:T.muted,fontSize:13,padding:"2px 6px"}}>✎</button>
            )}
            <button onClick={()=>verplaats(i,-1)} disabled={i===0||status==="bezig"} title="Omhoog" aria-label={`${naam} omhoog`} style={pijl(i===0)}>▲</button>
            <button onClick={()=>verplaats(i,1)} disabled={i===items.length-1||status==="bezig"} title="Omlaag" aria-label={`${naam} omlaag`} style={pijl(i===items.length-1)}>▼</button>
            <button onClick={()=>bewaar(items.filter((_,j)=>j!==i))} disabled={status==="bezig"} title="Verwijderen" aria-label={`${naam} verwijderen`}
              style={{background:"none",border:"none",cursor:"pointer",color:T.muted,fontSize:16,padding:"0 4px",lineHeight:1}}>×</button>
          </div>
        ))}
        {items.length===0&&<div style={{fontSize:12,color:T.muted}}>{leeg}</div>}
      </div>
      <NieuweNaamRij placeholder={placeholder} onAdd={voegToe}/>
      <OpslaanStatus status={status}/>
    </>
  );
}

// Na het hernoemen van een controlepunt: de materiaal-instelling gaat mee naar de nieuwe naam
// (de tekst op de factuur blijft gelijk, zodat de prijs in de prijslijst blijft kloppen). De oude
// naam blijft ook staan, zodat al ingevulde lijsten met die naam het materiaal nog op de factuur
// zetten; in Instellingen zie je alleen de punten die nu in de lijst staan.
const hernoemSleutel=(obj,info)=>{
  const h=info?.hernoemd;
  if(!h||!obj||!(h.van in obj)) return obj;
  const uit={};
  for(const [k,v] of Object.entries(obj)){ if(k===h.van) uit[h.naar]=v; uit[k]=v; }
  return uit;
};

function NieuweCategorieRij({onAdd}){
  const [naam,setNaam]=useState("");
  const [kleur,setKleur]=useState("#3b82f6");
  const voegToe=()=>{if(naam.trim()){onAdd(naam.trim(),kleur);setNaam("");}};
  return(
    <div style={{display:"flex",gap:6,alignItems:"center",marginTop:8}}>
      <input type="color" value={kleur} onChange={e=>setKleur(e.target.value)} style={{width:34,height:32,padding:0,border:`1px solid ${T.border}`,borderRadius:4,cursor:"pointer",flexShrink:0,background:"none"}}/>
      <input style={{...s.input,flex:1,padding:"6px 8px",fontSize:12}} placeholder="Naam categorie (bijv. Werkplaats)" value={naam} onChange={e=>setNaam(e.target.value)} onKeyDown={e=>e.key==="Enter"&&voegToe()}/>
      <button style={{...s.btn,padding:"6px 12px",fontSize:12,flexShrink:0}} disabled={!naam.trim()} onClick={voegToe}>+</button>
    </div>
  );
}

// ── Bedrijfsgegevens (instellingen.bedrijf): naam, adres en contact van de zaak ──
// Gebruikt in de app: logo-tekst, klantportaal (contact, agenda-uitnodigingen), privacybeleid.
const BEDRIJF_VELDEN = [
  { k:"naam", label:"Bedrijfsnaam *", ph:"Bijv. Motorservice De Weg" },
  { k:"kort", label:"Korte naam (logo)", ph:"Bijv. MDW" },
  { k:"straat", label:"Straat en huisnummer", ph:"Bijv. Dorpsstraat 1" },
  { k:"postcode", label:"Postcode", ph:"1234 AB" },
  { k:"plaats", label:"Plaats", ph:"Bijv. Tholen" },
  { k:"telefoon", label:"Telefoon", ph:"06-12345678" },
  { k:"whatsapp", label:"WhatsApp (leeg = telefoon)", ph:"+31612345678" },
  { k:"email", label:"E-mail", ph:"info@…" },
  { k:"website", label:"Website", ph:"https://…" },
  { k:"kvk", label:"KvK-nummer", ph:"" },
  { k:"btw", label:"Btw-nummer", ph:"" },
];
function BedrijfsgegevensKaart(){
  const huidig=useBedrijf();
  const [f,setF]=useState(huidig);
  const [status,setStatus]=useState(null); // null | "bezig" | "ok" | foutmelding
  useEffect(()=>{ setF(huidig); },[huidig]);
  const gewijzigd=BEDRIJF_VELDEN.some(({k})=>(f[k]||"")!==(huidig[k]||""));
  const bewaar=async()=>{
    if(!f.naam?.trim()){ setStatus("Vul een bedrijfsnaam in."); return; }
    setStatus("bezig");
    const waarde=Object.fromEntries(BEDRIJF_VELDEN.map(({k})=>[k,String(f[k]||"").trim()]));
    const sb=(await import("../lib/supabase.js")).supabase;
    const {error}=await sb.from("instellingen").update({bedrijf:waarde}).eq("id",1);
    if(error){ setStatus("Opslaan mislukt: "+error.message); return; }
    zetBedrijf(waarde); setStatus("ok"); setTimeout(()=>setStatus(null),2000);
  };
  return(
    <div style={{...s.card,marginBottom:16}}>
      <div style={s.sectionLabel}>Bedrijfsgegevens</div>
      <div style={{fontSize:12,color:T.muted,marginBottom:12,lineHeight:1.6}}>
        Naam, adres en contactgegevens van de zaak. Ze staan in de app (logo, contactpagina en agenda-uitnodigingen voor klanten, privacybeleid). Lege velden worden niet getoond.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:"0 12px"}}>
        {BEDRIJF_VELDEN.map(({k,label,ph})=>(
          <Field key={k} label={label}>
            <input style={s.input} value={f[k]||""} placeholder={ph} aria-label={label.replace(" *","")}
              onChange={e=>{ const v=e.target.value; setF(p=>({...p,[k]:v})); if(status&&status!=="bezig") setStatus(null); }}/>
          </Field>
        ))}
      </div>
      {status&&status!=="ok"&&status!=="bezig"&&<div style={{fontSize:12,color:T.red,marginBottom:8}}>⚠ {status}</div>}
      <div style={{display:"flex",justifyContent:"flex-end"}}>
        <button style={{...s.btn,background:status==="ok"?T.green:T.accent,width:"auto",padding:"9px 20px"}} disabled={status==="bezig"||(!gewijzigd&&status!=="ok")} onClick={bewaar}>
          {status==="ok"?"✓ Opgeslagen!":status==="bezig"?"Bezig…":"Opslaan"}
        </button>
      </div>
    </div>
  );
}

function InstellingenPage({onOpenWebsite,openingstijden,geslotenDagen,onSaveTijden,onToggleGesloten,onVoegGeslotenToe,opmerking="",onSaveOpmerking,dienstenTarieven={},onSaveDiensten,afspraakSoorten=[],onSaveAfspraakSoorten,medewerkers=[],onSaveMedewerkers,afspraakCategorieen=[],onSaveAfspraakCategorieen,verkoopExtras=[],onSaveVerkoopExtras=async()=>{},onderhoudSjabloon=STANDAARD_SJABLOON,onSaveOnderhoudSjabloon=async()=>{},klanten=[],voorraad=[],onImportKlanten=async()=>{},onImportVooraad=async()=>{},inkoopBewaarDagen=5,onSaveInkoopDagen=async()=>{},maxPerDag=1,onSaveMaxPerDag=async()=>{},inkoopPopulair=[],onAddPopulair=async()=>{},onDeletePopulair=async()=>{}}){
  const [tijden,setTijden]=useState(openingstijden||DEFAULT_TIJDEN);
  const [opgeslagen,setOpgeslagen]=useState(false);
  const [opmTekst,setOpmTekst]=useState(opmerking);
  const [opmOpgeslagen,setOpmOpgeslagen]=useState(false);
  useEffect(()=>{ setOpmTekst(opmerking); },[opmerking]);
  const [periodeVan,setPeriodeVan]=useState("");
  const [periodeTot,setPeriodeTot]=useState("");
  const [tarieven,setTarieven]=useState(dienstenTarieven);
  const [tarievenOk,setTarievenOk]=useState(false);
  useEffect(()=>setTarieven(dienstenTarieven),[dienstenTarieven]);
  const [soorten,setSoorten]=useState(afspraakSoorten.length?afspraakSoorten:DEFAULT_AFSPRAAK_SOORTEN);
  const [soortenOk,setSoortenOk]=useState(false);
  useEffect(()=>setSoorten(afspraakSoorten.length?afspraakSoorten:DEFAULT_AFSPRAAK_SOORTEN),[afspraakSoorten]);
  const [medewerkersLijst,setMedewerkersLijst]=useState(medewerkers);
  const [medewerkersStatus,setMedewerkersStatus]=useState(null); // null | "bezig" | "ok" | foutmelding
  useEffect(()=>setMedewerkersLijst(medewerkers),[medewerkers]);
  const [categorieen,setCategorieen]=useState(afspraakCategorieen);
  const [categorieenStatus,setCategorieenStatus]=useState(null);
  useEffect(()=>setCategorieen(afspraakCategorieen),[afspraakCategorieen]);
  // Medewerkers en kleurcategorieën worden direct opgeslagen bij toevoegen/verwijderen
  // (voorheen pas met een losse knop "Opslaan", die makkelijk werd overgeslagen).
  const bewaarLijst=async(nieuw,vorige,zet,zetStatus,opslaan)=>{
    zet(nieuw); zetStatus("bezig");
    try{
      await opslaan(nieuw);
      zetStatus("ok"); setTimeout(()=>zetStatus(st=>st==="ok"?null:st),2000);
    }catch(e){ zet(vorige); zetStatus("Opslaan mislukt: "+(e.message||"onbekende fout")); }
  };
  const bestaatAl=(lijst,naam)=>lijst.some(x=>(typeof x==="string"?x:x.naam).trim().toLowerCase()===naam.trim().toLowerCase());
  const voegMedewerkerToe=(naam)=>{
    if(bestaatAl(medewerkersLijst,naam)){ setMedewerkersStatus(`"${naam}" staat er al.`); return; }
    bewaarLijst([...medewerkersLijst,naam],medewerkersLijst,setMedewerkersLijst,setMedewerkersStatus,onSaveMedewerkers);
  };
  const verwijderMedewerker=(i)=>bewaarLijst(medewerkersLijst.filter((_,j)=>j!==i),medewerkersLijst,setMedewerkersLijst,setMedewerkersStatus,onSaveMedewerkers);
  const voegCategorieToe=(naam,kleur)=>{
    if(bestaatAl(categorieen,naam)){ setCategorieenStatus(`"${naam}" staat er al.`); return; }
    bewaarLijst([...categorieen,{naam,kleur}],categorieen,setCategorieen,setCategorieenStatus,onSaveAfspraakCategorieen);
  };
  const verwijderCategorie=(i)=>bewaarLijst(categorieen.filter((_,j)=>j!==i),categorieen,setCategorieen,setCategorieenStatus,onSaveAfspraakCategorieen);
  const setT=(key,val)=>setTarieven(p=>({...p,[key]:val}));
  const slaaTarievenOp=async()=>{ await onSaveDiensten(tarieven); setTarievenOk(true); setTimeout(()=>setTarievenOk(false),2000); };
  const [importStatus,setImportStatus]=useState(null);

  // Afspraken per dag
  const [perDag,setPerDag]=useState(maxPerDag);
  const [perDagOk,setPerDagOk]=useState(false);
  const [perDagFout,setPerDagFout]=useState(null);
  useEffect(()=>setPerDag(maxPerDag),[maxPerDag]);
  const slaPerDagOp=async()=>{
    setPerDagFout(null);
    try{ const n=await onSaveMaxPerDag(perDag); setPerDag(n); setPerDagOk(true); setTimeout(()=>setPerDagOk(false),2000); }
    catch(e){ setPerDagFout(e.message); }
  };

  // Inkoop-radar: bewaar-dagen + populaire modellen
  const [dagen,setDagen]=useState(inkoopBewaarDagen);
  const [dagenOk,setDagenOk]=useState(false);
  useEffect(()=>setDagen(inkoopBewaarDagen),[inkoopBewaarDagen]);
  const [nieuwTerm,setNieuwTerm]=useState("");
  const [termBezig,setTermBezig]=useState(false);
  const slaDagenOp=async()=>{ const n=await onSaveInkoopDagen(dagen); if(n) setDagen(n); setDagenOk(true); setTimeout(()=>setDagenOk(false),2000); };
  const voegTermToe=async()=>{ const t=nieuwTerm.trim(); if(!t) return; setTermBezig(true); try{ await onAddPopulair(t); setNieuwTerm(""); } finally { setTermBezig(false); } };

  const exporteerKlanten = async () => {
    const {utils,writeFile} = await import("xlsx");
    const klantenRijen = (klanten||[]).map(k=>({id:k.id,naam:k.naam,email:k.email||"",telefoon:k.telefoon||"",adres:k.adres||"",postcode:k.postcode||"",woonplaats:k.woonplaats||"",status:k.status,aangemeld:(k.created_at||"").split("T")[0]}));
    const motorenRijen = (klanten||[]).flatMap(k=>(k.motoren||[]).map(m=>({id:m.id,klant_id:k.id,klant_naam:k.naam,kenteken:m.kenteken||"",merk:m.merk||"",model:m.model||"",bouwjaar:m.bouwjaar||"",aankoopdatum:m.aankoopdatum||""})));
    const wb = utils.book_new();
    utils.book_append_sheet(wb,utils.json_to_sheet(klantenRijen.length?klantenRijen:[{opmerking:"Geen klanten"}]),"Klanten");
    utils.book_append_sheet(wb,utils.json_to_sheet(motorenRijen.length?motorenRijen:[{opmerking:"Geen motoren"}]),"Motoren");
    writeFile(wb,`klanten_${TODAY}.xlsx`);
  };

  const exporteerVooraad = async () => {
    const {utils,writeFile} = await import("xlsx");
    const rijen = (voorraad||[]).map(m=>({id:m.id,kenteken:m.kenteken,merk:m.merk,model:m.model||"",bouwjaar:m.bouwjaar||"",km:m.km||"",km_eenheid:m.km_eenheid||"km",prijs:m.prijs||"",status:m.status,datum_in:m.datum_in||"",chassis_nummer:m.chassis_nummer||"",verkocht_op:m.verkocht_op||""}));
    const wb = utils.book_new();
    utils.book_append_sheet(wb,utils.json_to_sheet(rijen.length?rijen:[{opmerking:"Geen voorraad"}]),"Voorraad");
    writeFile(wb,`voorraad_${TODAY}.xlsx`);
  };

  const importeerKlanten = async (e) => {
    const file = e.target.files?.[0]; if(!file) return; e.target.value="";
    setImportStatus("Bezig…");
    try {
      const {read,utils} = await import("xlsx");
      const wb = read(await file.arrayBuffer());
      const kl = wb.Sheets["Klanten"] ? utils.sheet_to_json(wb.Sheets["Klanten"]) : [];
      const mo = wb.Sheets["Motoren"] ? utils.sheet_to_json(wb.Sheets["Motoren"]) : [];
      await onImportKlanten(kl,mo);
      setImportStatus(`✓ ${kl.length} klanten + ${mo.length} motoren verwerkt (duplicaten overgeslagen)`);
    } catch(err){ setImportStatus("⚠ Fout: "+err.message); }
  };

  const importeerVooraad = async (e) => {
    const file = e.target.files?.[0]; if(!file) return; e.target.value="";
    setImportStatus("Bezig…");
    try {
      const {read,utils} = await import("xlsx");
      const wb = read(await file.arrayBuffer());
      if(!wb.Sheets["Voorraad"]){ setImportStatus("⚠ Tab 'Voorraad' niet gevonden in bestand."); return; }
      const rijen = utils.sheet_to_json(wb.Sheets["Voorraad"]);
      await onImportVooraad(rijen);
      setImportStatus(`✓ ${rijen.length} motors verwerkt (duplicaten overgeslagen)`);
    } catch(err){ setImportStatus("⚠ Fout: "+err.message); }
  };

  useEffect(()=>{ if(openingstijden) setTijden(openingstijden); },[openingstijden]);

  const setDag=(dag,veld,waarde)=>setTijden(p=>({...p,[dag]:{...p[dag],[veld]:waarde}}));

  const opslaan=async()=>{
    await onSaveTijden(tijden);
    setOpgeslagen(true);
    setTimeout(()=>setOpgeslagen(false),2000);
  };

  // Genereer alle datums in een periode
  const voegPeriodeToe = () => {
    if(!periodeVan||!periodeTot||periodeVan>periodeTot) return;
    const datums = [];
    for(let d=periodeVan; d<=periodeTot && datums.length<400; d=plusDagen(d,1)) datums.push(d);
    onVoegGeslotenToe(datums); // in één keer opslaan (los per dag gaf een race: dagen vielen weg)
    setPeriodeVan(""); setPeriodeTot("");
  };

  const geslotenGesorteeerd = [...geslotenDagen].sort();

  const slaOpmOp = async () => {
    await onSaveOpmerking(opmTekst);
    setOpmOpgeslagen(true);
    setTimeout(()=>setOpmOpgeslagen(false),2000);
  };

  return(
    <div style={{maxWidth:600}}>
      <BedrijfsgegevensKaart/>

      {/* Website aanpassen (teksten, foto's, FAQ, blog, Google-teksten, eigen pagina's) */}
      {onOpenWebsite&&(
        <div style={{...s.card,marginBottom:16}}>
          <div style={s.sectionLabel}>Website</div>
          <div style={{fontSize:13,color:T.muted,marginBottom:12,lineHeight:1.6}}>
            Pas teksten, foto's, veelgestelde vragen, blogartikelen, Google-teksten en eigen dienst- en infopagina's van {new URL(SITE_URL).host} aan. Een wijziging staat direct live.
          </div>
          <button style={{...s.btn,padding:"11px 18px",fontSize:14}} onClick={onOpenWebsite}>Website aanpassen →</button>
        </div>
      )}

      {/* Pushmeldingen op dit apparaat */}
      <PushInstellingen T={T} s={s}/>

      {/* Bericht aan klanten */}
      <div style={{...s.card,marginBottom:16}}>
        <div style={s.sectionLabel}>Bericht aan klanten</div>
        <div style={{fontSize:12,color:T.muted,marginBottom:12}}>
          Dit bericht verschijnt in het rood op de contactpagina van klanten. Leeg laten = geen bericht.
        </div>
        <textarea style={{...s.input,height:80,resize:"vertical",fontFamily:"Barlow, sans-serif"}}
          value={opmTekst} onChange={e=>setOpmTekst(e.target.value)}
          placeholder='Bijv. "Wegens de warmte sluiten wij vandaag om 15:00 uur."'/>
        <div style={{marginTop:10,display:"flex",justifyContent:"flex-end",gap:10}}>
          {opmTekst&&<button style={{...s.btnGhost,width:"auto",padding:"7px 14px"}} onClick={()=>{ setOpmTekst(""); onSaveOpmerking(""); }}>Wissen</button>}
          <button style={{...s.btn,background:opmOpgeslagen?T.green:T.accent,width:"auto",padding:"9px 20px"}} onClick={slaOpmOp}>
            {opmOpgeslagen?"✓ Opgeslagen!":"Opslaan"}
          </button>
        </div>
      </div>

      {/* Openingstijden */}
      <div style={{...s.card,marginBottom:16}}>
        <div style={s.sectionLabel}>Openingstijden</div>
        <div style={{fontSize:12,color:T.muted,marginBottom:16}}>Klanten zien dit bij Contact.</div>
        {DAGEN.map(dag=>(
          <div key={dag} style={{display:"grid",gridTemplateColumns:"120px 1fr",gap:12,alignItems:"center",padding:"10px 0",borderBottom:`1px solid ${T.border}`}}>
            <div style={{fontSize:13,fontWeight:500}}>{DAG_LABELS[dag]}</div>
            <div style={{display:"flex",gap:8,alignItems:"center"}}>
              <label style={{display:"flex",alignItems:"center",gap:6,cursor:"pointer"}}>
                <input type="checkbox" checked={tijden[dag]?.gesloten||false}
                  onChange={e=>setDag(dag,"gesloten",e.target.checked)} style={{accentColor:T.accent}}/>
                <span style={{fontSize:12,color:T.muted}}>Gesloten</span>
              </label>
              {!tijden[dag]?.gesloten&&(
                <>
                  <input style={{...s.input,width:80,padding:"6px 8px",fontSize:13}} type="time"
                    value={tijden[dag]?.open||""} onChange={e=>setDag(dag,"open",e.target.value)}/>
                  <span style={{fontSize:12,color:T.muted}}>–</span>
                  <input style={{...s.input,width:80,padding:"6px 8px",fontSize:13}} type="time"
                    value={tijden[dag]?.sluit||""} onChange={e=>setDag(dag,"sluit",e.target.value)}/>
                </>
              )}
            </div>
          </div>
        ))}
        <div style={{marginTop:16,display:"flex",justifyContent:"flex-end"}}>
          <button style={{...s.btn,background:opgeslagen?T.green:T.accent,width:"auto",padding:"9px 20px"}} onClick={opslaan}>
            {opgeslagen?"✓ Opgeslagen!":"Opslaan"}
          </button>
        </div>
      </div>

      {/* Afspraken per dag */}
      <div style={{...s.card,marginBottom:16}}>
        <div style={s.sectionLabel}>Afspraken per dag</div>
        <div style={{fontSize:12,color:T.muted,marginBottom:12,lineHeight:1.6}}>
          Zoveel afspraken kunnen klanten (portaal en website) per dag aanvragen; daarna staat de dag op "Vol".
          Geannuleerde afspraken en aanvragen zonder gekozen dag tellen niet mee. Jij kunt zelf altijd extra inplannen.
        </div>
        <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
          <input style={{...s.input,width:80,textAlign:"center"}} type="number" min="1" max="20"
            value={perDag} onChange={e=>setPerDag(e.target.value)}/>
          <span style={{fontSize:13,color:T.muted}}>per dag</span>
          <button style={{...s.btn,width:"auto",padding:"9px 18px",background:perDagOk?T.green:T.accent,marginLeft:4}} onClick={slaPerDagOp}>
            {perDagOk?"✓ Opgeslagen":"Opslaan"}
          </button>
        </div>
        {perDagFout&&<div style={{fontSize:12,color:T.red,marginTop:8}}>⚠ {perDagFout}</div>}
      </div>

      {/* Gesloten periodes */}
      <div style={s.card}>
        <div style={s.sectionLabel}>Gesloten periodes</div>
        <div style={{fontSize:12,color:T.muted,marginBottom:16}}>Vakantie, feestdagen, en andere gesloten dagen. Klanten kunnen op deze dagen geen afspraak plannen.</div>

        {/* Bestaande periodes */}
        {geslotenGesorteeerd.length===0 ? (
          <div style={{fontSize:13,color:T.muted,marginBottom:16}}>Nog geen periodes ingesteld.</div>
        ) : geslotenGesorteeerd.map((d,i)=>(
          <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 0",borderBottom:`1px solid ${T.border}`}}>
            <div style={{fontSize:13}}>{fmtDate(d)} — {new Date(d+"T00:00:00").toLocaleDateString("nl-NL",{weekday:"long",day:"numeric",month:"long"})}</div>
            <button onClick={()=>onToggleGesloten(d, false)} style={{background:"none",border:`1px solid ${T.red}`,color:T.red,borderRadius:4,padding:"4px 10px",fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif",flexShrink:0,marginLeft:8}}>
              Verwijder
            </button>
          </div>
        ))}

        {/* Nieuwe periode toevoegen */}
        <div style={{marginTop:16,paddingTop:16,borderTop:`1px solid ${T.border}`}}>
          <div style={{fontSize:12,color:T.muted,marginBottom:10}}>Periode toevoegen</div>
          <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
            <div style={{display:"flex",gap:6,alignItems:"center"}}>
              <span style={{fontSize:12,color:T.muted}}>Van</span>
              <input style={{...s.input,width:140,marginBottom:0,padding:"7px 10px"}} type="date" value={periodeVan} onChange={e=>setPeriodeVan(e.target.value)} min={TODAY}/>
            </div>
            <div style={{display:"flex",gap:6,alignItems:"center"}}>
              <span style={{fontSize:12,color:T.muted}}>t/m</span>
              <input style={{...s.input,width:140,marginBottom:0,padding:"7px 10px"}} type="date" value={periodeTot} onChange={e=>setPeriodeTot(e.target.value)} min={periodeVan||TODAY}/>
            </div>
            <button style={{...s.btn,width:"auto",padding:"8px 16px",background:T.accent}} onClick={voegPeriodeToe}>
              Toevoegen
            </button>
          </div>
        </div>
      </div>

      {/* Diensten tarieven */}
      <div style={{...s.card,marginTop:16}}>
        <div style={s.sectionLabel}>Diensten tarieven</div>
        <div style={{fontSize:12,color:T.muted,marginBottom:16}}>Prijzen zichtbaar voor klanten in de app. Laat leeg om "op aanvraag" te tonen.</div>
        {[
          {label:"Winterstalling",velden:[
            {key:"winterstalling_6mnd",lbl:"6 maanden (okt–mrt)"},
            {key:"winterstalling_extra_mnd",lbl:"Per extra maand"},
            {key:"winterstalling_kleine_beurt",lbl:"Kleine onderhoudsbeurt"},
            {key:"winterstalling_grote_beurt",lbl:"Grote onderhoudsbeurt"},
            {key:"winterstalling_banden",lbl:"Bandenwisselen (voor + achter)"},
            {key:"winterstalling_poetsen",lbl:"Poetsen & bescherming"},
          ]},
          {label:"Seizoensklaarmaak",velden:[{key:"seizoensklaarmaak",lbl:"Vast tarief"}]},
          {label:"Aankoopkeuring",velden:[
            {key:"aankoopkeuring_basis",lbl:"Basis (incl. 20 min enkele reis)"},
            {key:"aankoopkeuring_extra_10min",lbl:"Per extra 10 min rijden"},
          ]},
          {label:"Consignatie",velden:[
            {key:"consignatie_w1_4",lbl:"Week 1–4"},
            {key:"consignatie_w5_12",lbl:"Week 5–12 (verlenging)"},
            {key:"consignatie_w13_26",lbl:"Week 13–26 (verlenging)"},
            {key:"consignatie_platform",lbl:"Extra platform per 4 weken"},
          ]},
          {label:"Zoekopdracht",velden:[{key:"zoekopdracht_bemiddeling",lbl:"Bemiddelingskosten"}]},
        ].map(sectie=>(
          <div key={sectie.label} style={{marginBottom:16,paddingBottom:16,borderBottom:`1px solid ${T.border}`}}>
            <div style={{fontSize:13,fontWeight:600,marginBottom:8,color:T.text}}>{sectie.label}</div>
            {sectie.velden.map(veld=>(
              <div key={veld.key} style={{display:"grid",gridTemplateColumns:"1fr 130px",gap:8,alignItems:"center",marginBottom:8}}>
                <span style={{fontSize:12,color:T.muted}}>{veld.lbl}</span>
                <div style={{position:"relative"}}>
                  <span style={{position:"absolute",left:10,top:"50%",transform:"translateY(-50%)",fontSize:12,color:T.muted}}>€</span>
                  <input
                    style={{...s.input,marginBottom:0,paddingLeft:22,fontSize:13}}
                    type="number"
                    min="0"
                    placeholder="op aanvraag"
                    value={tarieven[veld.key]||""}
                    onChange={e=>setT(veld.key,e.target.value)}
                  />
                </div>
              </div>
            ))}
          </div>
        ))}
        <div style={{display:"flex",justifyContent:"flex-end"}}>
          <button style={{...s.btn,background:tarievenOk?T.green:T.accent,width:"auto",padding:"9px 20px"}} onClick={slaaTarievenOp}>
            {tarievenOk?"✓ Opgeslagen!":"Opslaan"}
          </button>
        </div>
      </div>

      {/* Afspraak soorten */}
      <div style={{...s.card,marginTop:16}}>
        <div style={{fontWeight:700,fontSize:14,marginBottom:4}}>Afspraak soorten</div>
        <div style={{fontSize:12,color:T.muted,marginBottom:16}}>Beheer de soorten afspraken. Wijzigingen zijn direct zichtbaar in het afspraken formulier.</div>

        {/* Klant & admin groepen */}
        <div style={{fontSize:11,color:T.muted,letterSpacing:0.5,textTransform:"uppercase",fontWeight:600,marginBottom:10}}>Zichtbaar voor klant & admin</div>
        {soorten.filter(g=>!g.intern).map((g)=>{
          const gi=soorten.indexOf(g);
          return(
            <div key={gi} style={{marginBottom:14}}>
              <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:6}}>
                <div style={{fontSize:12,fontWeight:600,color:T.text}}>{g.label}</div>
                <button onClick={()=>setSoorten(p=>p.filter((_,i)=>i!==gi))} style={{background:"none",border:"none",cursor:"pointer",color:T.muted,fontSize:12,padding:0}} title="Groep verwijderen">×</button>
              </div>
              <div style={{display:"flex",flexWrap:"wrap",gap:6,marginBottom:6}}>
                {(g.items||[]).map((item,ii)=>(
                  <div key={ii} style={{display:"flex",alignItems:"center",gap:4,padding:"4px 10px",background:T.surf2,border:`1px solid ${T.border}`,borderRadius:20,fontSize:12}}>
                    <span>{item.naam} · {item.duur}u</span>
                    <button onClick={()=>setSoorten(p=>p.map((gr,gri)=>gri!==gi?gr:{...gr,items:gr.items.filter((_,i)=>i!==ii)}))} style={{background:"none",border:"none",cursor:"pointer",color:T.muted,fontSize:14,padding:"0 0 0 4px",lineHeight:1}}>×</button>
                  </div>
                ))}
              </div>
              <NieuweItemRij onAdd={(naam,duur)=>setSoorten(p=>p.map((gr,gri)=>gri!==gi?gr:{...gr,items:[...(gr.items||[]),{naam,duur}]}))}/>
            </div>
          );
        })}
        <NieuweGroepRij onAdd={(label)=>setSoorten(p=>[...p,{label,intern:false,items:[]}])}/>

        <div style={{borderTop:`1px solid ${T.border}`,margin:"18px 0 14px"}}/>

        {/* Intern only groepen */}
        <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:10}}>
          <div style={{fontSize:11,color:T.muted,letterSpacing:0.5,textTransform:"uppercase",fontWeight:600}}>Alleen admin (intern)</div>
          <span style={{...s.badge(T.muted),fontSize:9}}>Niet zichtbaar voor klanten</span>
        </div>
        {soorten.filter(g=>g.intern).map((g)=>{
          const gi=soorten.indexOf(g);
          return(
            <div key={gi} style={{marginBottom:14}}>
              <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:6}}>
                <div style={{fontSize:12,fontWeight:600,color:T.text}}>{g.label}</div>
                <span style={{...s.badge(T.muted),fontSize:9}}>Intern</span>
                <button onClick={()=>setSoorten(p=>p.filter((_,i)=>i!==gi))} style={{background:"none",border:"none",cursor:"pointer",color:T.muted,fontSize:12,padding:0}} title="Groep verwijderen">×</button>
              </div>
              <div style={{display:"flex",flexWrap:"wrap",gap:6,marginBottom:6}}>
                {(g.items||[]).map((item,ii)=>(
                  <div key={ii} style={{display:"flex",alignItems:"center",gap:4,padding:"4px 10px",background:T.surf2,border:`1px solid ${T.border}`,borderRadius:20,fontSize:12}}>
                    <span>{item.naam} · {item.duur}u</span>
                    <button onClick={()=>setSoorten(p=>p.map((gr,gri)=>gri!==gi?gr:{...gr,items:gr.items.filter((_,i)=>i!==ii)}))} style={{background:"none",border:"none",cursor:"pointer",color:T.muted,fontSize:14,padding:"0 0 0 4px",lineHeight:1}}>×</button>
                  </div>
                ))}
              </div>
              <NieuweItemRij onAdd={(naam,duur)=>setSoorten(p=>p.map((gr,gri)=>gri!==gi?gr:{...gr,items:[...(gr.items||[]),{naam,duur}]}))}/>
            </div>
          );
        })}
        <NieuweGroepRij onAdd={(label)=>setSoorten(p=>[...p,{label,intern:true,items:[]}])}/>

        <button style={{...s.btn,background:soortenOk?T.green:T.accent,marginTop:14}} onClick={async()=>{await onSaveAfspraakSoorten(soorten);setSoortenOk(true);setTimeout(()=>setSoortenOk(false),2000);}}>
          {soortenOk?"✓ Opgeslagen":"Opslaan"}
        </button>
      </div>

      {/* Medewerkers */}
      <div style={{...s.card,marginTop:16}}>
        <div style={{fontWeight:700,fontSize:14,marginBottom:4}}>Medewerkers</div>
        <div style={{fontSize:12,color:T.muted,marginBottom:16}}>Namen die je bij een afspraak kunt koppelen. Toevoegen en verwijderen wordt direct opgeslagen.</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:6,marginBottom:6}}>
          {medewerkersLijst.map((naam,i)=>(
            <div key={i} style={{display:"flex",alignItems:"center",gap:4,padding:"4px 10px",background:T.surf2,border:`1px solid ${T.border}`,borderRadius:20,fontSize:12}}>
              <span>{naam}</span>
              <button onClick={()=>verwijderMedewerker(i)} disabled={medewerkersStatus==="bezig"} title="Verwijderen" style={{background:"none",border:"none",cursor:"pointer",color:T.muted,fontSize:14,padding:"0 0 0 4px",lineHeight:1}}>×</button>
            </div>
          ))}
          {medewerkersLijst.length===0&&<div style={{fontSize:12,color:T.muted}}>Nog geen medewerkers toegevoegd</div>}
        </div>
        <NieuweNaamRij placeholder="Naam medewerker" onAdd={voegMedewerkerToe}/>
        <OpslaanStatus status={medewerkersStatus}/>
      </div>

      {/* Extra's bij verkoop */}
      <div style={{...s.card,marginTop:16}}>
        <div style={{fontWeight:700,fontSize:14,marginBottom:4}}>Extra's bij verkoop</div>
        <div style={{fontSize:12,color:T.muted,marginBottom:16,lineHeight:1.6}}>
          Opties die je bij het verkopen van een motor kunt aanbieden (Voorraad → Verkopen). Per voorraadmotor vink je uit wat hij al heeft. "Overige extra's" staat er altijd bij als vrij veld. Toevoegen, wijzigen (✎ of tik op de naam), verwijderen en verplaatsen wordt direct opgeslagen.
        </div>
        <LijstBeheer lijst={verkoopExtras} onSave={onSaveVerkoopExtras} placeholder="Nieuwe extra (bijv. Topkoffer)" leeg="Nog geen extra's. Voeg er hieronder een toe."/>
      </div>

      {/* Onderhoudslijst (sjabloon) */}
      <div style={{...s.card,marginTop:16}}>
        <div style={{fontWeight:700,fontSize:14,marginBottom:4}}>Onderhoudslijst</div>
        <div style={{fontSize:12,color:T.muted,marginBottom:16,lineHeight:1.6}}>
          De lijst die je bij een afspraak afvinkt (afspraak openen → Onderhoudslijst). Toevoegen, wijzigen (✎ of tik op de naam), verwijderen en verplaatsen wordt direct opgeslagen. Al ingevulde lijsten houden hun punten zoals ze waren, ook als je hier iets wijzigt of weghaalt.
        </div>
        <div style={{fontSize:13,fontWeight:600,marginBottom:8}}>Controlepunten <span style={{fontWeight:400,color:T.muted}}>(oké / advies / vervangen / n.v.t.)</span></div>
        <LijstBeheer lijst={onderhoudSjabloon.controle} onSave={(l,info)=>onSaveOnderhoudSjabloon({...onderhoudSjabloon,controle:l,materiaal:hernoemSleutel(onderhoudSjabloon.materiaal,info)})} placeholder="Nieuw controlepunt"/>
        <div style={{borderTop:`1px solid ${T.border}`,margin:"16px 0"}}/>
        <div style={{fontSize:13,fontWeight:600,marginBottom:8}}>Groot onderhoud <span style={{fontWeight:400,color:T.muted}}>(uitgevoerd + type)</span></div>
        <LijstBeheer lijst={onderhoudSjabloon.groot} onSave={l=>onSaveOnderhoudSjabloon({...onderhoudSjabloon,groot:l})} placeholder="Nieuw punt groot onderhoud"/>
        <div style={{borderTop:`1px solid ${T.border}`,margin:"16px 0"}}/>
        <div style={{fontSize:13,fontWeight:600,marginBottom:4}}>Materiaal op de factuur</div>
        <div style={{fontSize:12,color:T.muted,marginBottom:10,lineHeight:1.6}}>
          Aangevinkte controlepunten komen bij Oké of Vervangen automatisch als regel op de factuur, met de tekst rechts (plus wat je bij de toelichting typt, zoals het merk of type). Zet dezelfde tekst in de prijslijst, dan staat de prijs er ook meteen bij. Punten met dezelfde tekst (zoals remvloeistof voor en achter) worden één regel.
        </div>
        <MateriaalInstellingen sjabloon={onderhoudSjabloon} onSave={onSaveOnderhoudSjabloon}/>
      </div>

      {/* Facturen en prijslijst */}
      <FactuurInstellingen sjabloon={onderhoudSjabloon} onSaveSjabloon={onSaveOnderhoudSjabloon}/>

      {/* Kleurcategorieën */}
      <div style={{...s.card,marginTop:16}}>
        <div style={{fontWeight:700,fontSize:14,marginBottom:4}}>Kleurcategorieën</div>
        <div style={{fontSize:12,color:T.muted,marginBottom:16}}>Geef een afspraak een categorie zodat hij een herkenbare kleur krijgt in de agenda (bijv. Werkplaats, Proefritten, of een medewerker naam).</div>
        <div style={{display:"flex",flexDirection:"column",gap:6,marginBottom:6}}>
          {categorieen.map((c,i)=>(
            <div key={i} style={{display:"flex",alignItems:"center",gap:8,padding:"6px 10px",background:T.surf2,border:`1px solid ${T.border}`,borderRadius:6,fontSize:12}}>
              <span style={{width:14,height:14,borderRadius:"50%",background:c.kleur,flexShrink:0}}/>
              <span style={{flex:1}}>{c.naam}</span>
              <button onClick={()=>verwijderCategorie(i)} disabled={categorieenStatus==="bezig"} title="Verwijderen" style={{background:"none",border:"none",cursor:"pointer",color:T.muted,fontSize:14,padding:"0 0 0 4px",lineHeight:1}}>×</button>
            </div>
          ))}
          {categorieen.length===0&&<div style={{fontSize:12,color:T.muted}}>Nog geen categorieën toegevoegd</div>}
        </div>
        <NieuweCategorieRij onAdd={voegCategorieToe}/>
        <OpslaanStatus status={categorieenStatus}/>
      </div>

      {/* Inkoop-radar */}
      <div style={{...s.card,marginTop:16}}>
        <div style={s.sectionLabel}>Inkoop-radar</div>

        {/* Bewaar-dagen */}
        <div style={{marginBottom:22,paddingBottom:22,borderBottom:`1px solid ${T.border}`}}>
          <div style={{fontSize:13,fontWeight:600,marginBottom:6,color:T.text}}>Advertenties bewaren</div>
          <div style={{fontSize:12,color:T.muted,marginBottom:12,lineHeight:1.6}}>
            Advertenties ouder dan dit aantal dagen verdwijnen automatisch uit de inkoop-tab. In de winter kun je dit lager zetten dan in het voorjaar.
          </div>
          <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
            <input style={{...s.input,width:80,textAlign:"center"}} type="number" min="1" max="60"
              value={dagen} onChange={e=>setDagen(e.target.value)}/>
            <span style={{fontSize:13,color:T.muted}}>dagen</span>
            <button style={{...s.btn,width:"auto",padding:"9px 18px",background:dagenOk?T.green:T.accent,marginLeft:4}} onClick={slaDagenOp}>
              {dagenOk?"✓ Opgeslagen":"Opslaan"}
            </button>
          </div>
        </div>

        {/* Populaire modellen */}
        <div>
          <div style={{fontSize:13,fontWeight:600,marginBottom:6,color:T.text}}>🔥 Populaire modellen</div>
          <div style={{fontSize:12,color:T.muted,marginBottom:12,lineHeight:1.6}}>
            Vul de modellen in die op motoroccasion.nl bovenaan "Meest getoond in deze maand" staan — merk + model of los trefwoord (bijv. "Kawasaki Z900", "MT-07"). Leads met dat woord in de titel/omschrijving komen in de inkoop-tab bovenaan met een 🔥-badge. Er is geen limiet; check dit maandelijks even.
          </div>
          <div style={{display:"flex",gap:8,marginBottom:14,flexWrap:"wrap"}}>
            <input style={{...s.input,flex:1,minWidth:180}} value={nieuwTerm} onChange={e=>setNieuwTerm(e.target.value)}
              onKeyDown={e=>e.key==="Enter"&&voegTermToe()} placeholder="bijv. Kawasaki Z900"/>
            <button onClick={voegTermToe} disabled={termBezig||!nieuwTerm.trim()} style={{...s.btn,width:"auto",padding:"9px 18px",opacity:(termBezig||!nieuwTerm.trim())?0.5:1}}>Toevoegen</button>
          </div>
          {inkoopPopulair.length===0
            ? <div style={{fontSize:12,color:T.muted}}>Nog geen populaire modellen ingesteld.</div>
            : <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
                {inkoopPopulair.map((p,i)=>(
                  <span key={p.id} style={{display:"inline-flex",alignItems:"center",gap:7,background:T.surf2,border:`1px solid ${T.border}`,borderRadius:20,padding:"5px 10px 5px 12px",fontSize:13,color:T.text}}>
                    <span style={{color:T.muted,fontSize:11,fontWeight:700}}>{i+1}.</span>
                    {p.term}
                    <button onClick={()=>onDeletePopulair(p.id)} title="Verwijderen"
                      style={{border:"none",background:"transparent",color:T.muted,cursor:"pointer",fontSize:15,lineHeight:1,padding:0}}>×</button>
                  </span>
                ))}
              </div>}
        </div>
      </div>

      {/* Gegevens exporteren / importeren */}
      <div style={{...s.card,marginTop:16}}>
        <div style={s.sectionLabel}>Gegevens exporteren / importeren</div>
        <div style={{fontSize:12,color:T.muted,marginBottom:20}}>Exporteer naar Excel of importeer vanuit een eerder geëxporteerd bestand. Bij import worden bestaande regels (zelfde ID) automatisch overgeslagen.</div>

        <div style={{marginBottom:18,paddingBottom:18,borderBottom:`1px solid ${T.border}`}}>
          <div style={{fontSize:13,fontWeight:600,marginBottom:10,color:T.text}}>Klanten &amp; Motoren</div>
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            <button style={{...s.btn,width:"auto",padding:"9px 18px",background:T.accent}} onClick={exporteerKlanten}>↓ Exporteren</button>
            <label style={{display:"inline-flex",alignItems:"center",padding:"9px 18px",border:`1px solid ${T.border}`,borderRadius:4,fontSize:13,fontWeight:500,cursor:"pointer",color:T.text,fontFamily:"Barlow, sans-serif",background:"transparent"}}>
              ↑ Importeren
              <input type="file" accept=".xlsx,.xls" style={{display:"none"}} onChange={importeerKlanten}/>
            </label>
          </div>
        </div>

        <div>
          <div style={{fontSize:13,fontWeight:600,marginBottom:10,color:T.text}}>Voorraad motoren</div>
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            <button style={{...s.btn,width:"auto",padding:"9px 18px",background:T.accent}} onClick={exporteerVooraad}>↓ Exporteren</button>
            <label style={{display:"inline-flex",alignItems:"center",padding:"9px 18px",border:`1px solid ${T.border}`,borderRadius:4,fontSize:13,fontWeight:500,cursor:"pointer",color:T.text,fontFamily:"Barlow, sans-serif",background:"transparent"}}>
              ↑ Importeren
              <input type="file" accept=".xlsx,.xls" style={{display:"none"}} onChange={importeerVooraad}/>
            </label>
          </div>
        </div>

        {importStatus&&(
          <div style={{marginTop:14,fontSize:12,padding:"8px 12px",borderRadius:4,background:importStatus.startsWith("✓")?`${T.green}15`:`${T.red}15`,color:importStatus.startsWith("✓")?T.green:T.red,border:`1px solid ${importStatus.startsWith("✓")?T.green:T.red}40`}}>
            {importStatus}
          </div>
        )}
      </div>

      {/* Welke versie draait er + handmatig zoeken naar een update */}
      <div style={{...s.card,marginTop:16}}>
        <div style={{fontWeight:700,fontSize:14,marginBottom:8}}>App-versie</div>
        <AppVersie T={T}/>
      </div>
    </div>
  );
}

// ── Winterstalling ───────────────────────────────────────────────────────────
// Eén regel per motor per seizoen (tabel winterstalling, logica in lib/winterstalling.js).
// Aanvragen komen van de website en het klantportaal; de beheerder koppelt ze aan een (nieuwe)
// klant en motor. Doorzetten maakt dezelfde reservering aan voor het volgende seizoen.

// Klant kiezen: zoeken in bestaande klanten, of een nieuwe klant invullen
function KlantKiezer({klanten, klantId, onKies, nieuw, onNieuw, voorstel=[]}){
  const [zoek,setZoek]=useState("");
  const gekozen=klantId?klanten.find(k=>k.id===klantId):null;
  if(gekozen) return(
    <div style={{display:"flex",alignItems:"center",gap:8,padding:"9px 12px",background:T.surf2,border:`1px solid ${T.border}`,borderRadius:4}}>
      <span style={{color:T.green}}>✓</span>
      <span style={{flex:1,minWidth:0,fontSize:13}}><strong>{gekozen.naam}</strong>{[gekozen.telefoon,gekozen.email].filter(Boolean).length?<span style={{color:T.muted}}> · {[gekozen.telefoon,gekozen.email].filter(Boolean).join(" · ")}</span>:null}</span>
      <button type="button" onClick={()=>onKies(null)} style={{background:"none",border:"none",color:T.muted,cursor:"pointer",fontSize:16}} aria-label="Andere klant kiezen">×</button>
    </div>
  );
  const z=zoek.trim().toLowerCase(), zTel=zoek.replace(/\D/g,"");
  const gevonden=z.length<2?[]:klanten.filter(k=>(k.naam||"").toLowerCase().includes(z)||(k.email||"").toLowerCase().includes(z)||(zTel.length>=4&&(k.telefoon||"").replace(/\D/g,"").includes(zTel))).slice(0,6);
  const lijst=[...voorstel.filter(v=>!gevonden.some(g=>g.id===v.id)),...gevonden];
  return(
    <>
      {nieuw==null&&(
        <>
          <input style={s.input} value={zoek} onChange={e=>setZoek(e.target.value)} placeholder="Zoek klant op naam, telefoon of e-mail" aria-label="Klant zoeken"/>
          {lijst.length>0&&(
            <div style={{border:`1px solid ${T.border}`,borderRadius:4,marginTop:4,overflow:"hidden"}}>
              {lijst.map(k=>(
                <button key={k.id} type="button" onClick={()=>{onKies(k.id);setZoek("");}}
                  style={{display:"block",width:"100%",textAlign:"left",padding:"8px 12px",background:voorstel.some(v=>v.id===k.id)?`${T.green}12`:"transparent",border:"none",borderBottom:`1px solid ${T.border}`,cursor:"pointer",fontFamily:"Barlow, sans-serif",color:T.text,fontSize:13}}>
                  {voorstel.some(v=>v.id===k.id)&&<span style={{color:T.green,fontSize:11,fontWeight:700,marginRight:6}}>BESTAANDE KLANT</span>}
                  {k.naam} <span style={{color:T.muted}}>{[k.telefoon,k.email].filter(Boolean).join(" · ")}</span>
                </button>
              ))}
            </div>
          )}
          <button type="button" onClick={()=>onNieuw({naam:zoek.trim(),telefoon:"",email:""})} style={{...s.btnGhost,marginTop:8,fontSize:12,padding:"6px 12px"}}>+ Nieuwe klant</button>
        </>
      )}
      {nieuw!=null&&voorstel.length>0&&(
        <div style={{padding:"8px 12px",background:`${T.green}12`,border:`1px solid ${T.green}55`,borderRadius:4,marginBottom:8,fontSize:12}}>
          <div style={{marginBottom:6}}>Dit lijkt een bestaande klant (zelfde telefoon of e-mail):</div>
          {voorstel.map(k=>(
            <button key={k.id} type="button" onClick={()=>onKies(k.id)} style={{...s.btnGhost,fontSize:12,padding:"5px 10px",marginRight:6,marginBottom:4}}>
              ✓ {k.naam}{k.telefoon?` · ${k.telefoon}`:""} kiezen
            </button>
          ))}
        </div>
      )}
      {nieuw!=null&&(
        <div style={{padding:12,border:`1px dashed ${T.border}`,borderRadius:4}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
            <span style={{fontSize:12,fontWeight:600}}>Nieuwe klant</span>
            <button type="button" onClick={()=>onNieuw(null)} style={{background:"none",border:"none",color:T.muted,cursor:"pointer",fontSize:12}}>Bestaande klant kiezen</button>
          </div>
          <Grid2>
            <Field label="Naam *"><input style={s.input} value={nieuw.naam} onChange={e=>onNieuw({...nieuw,naam:e.target.value})} aria-label="Naam nieuwe klant"/></Field>
            <Field label="Telefoon"><input style={s.input} value={nieuw.telefoon} onChange={e=>onNieuw({...nieuw,telefoon:e.target.value})} aria-label="Telefoon nieuwe klant"/></Field>
          </Grid2>
          <Field label="E-mail (optioneel)"><input style={s.input} value={nieuw.email} onChange={e=>onNieuw({...nieuw,email:e.target.value})} aria-label="E-mail nieuwe klant"/></Field>
        </div>
      )}
    </>
  );
}

function StallingModal({rij, klanten, alle, onBewaar, onVerwijder, onDoorzetten, onAfspraak, onClose}){
  const isAanvraag=rij.status==="aangevraagd";
  const tel=(x)=>(x||"").replace(/\D/g,"");
  // Bij een aanvraag: bestaande klant met hetzelfde telefoonnummer of e-mailadres voorstellen
  const voorstel=!rij.klant_id&&(rij.telefoon||rij.email)
    ?klanten.filter(k=>(tel(rij.telefoon).length>=9&&tel(k.telefoon)===tel(rij.telefoon))||(rij.email&&(k.email||"").toLowerCase()===rij.email.toLowerCase())).slice(0,3):[];
  const [f,setF]=useState(()=>({
    ...rij,
    status:isAanvraag?"gereserveerd":rij.status,
    klantId:rij.klant_id||null,
    nieuweKlant:!rij.klant_id&&rij.naam?{naam:rij.naam||"",telefoon:rij.telefoon||"",email:rij.email||""}:null,
    // bestaande reservering zonder motor: blijft "geen motor" tot er een gekozen wordt
    motorId:rij.motor_id||(rij.klant_id?(rij.id&&!isAanvraag?"geen":""):"nieuw"),
    nieuweMotor:{merk:rij.merk||"",model:rij.model||"",kenteken:rij.kenteken||""},
  }));
  const [bezig,setBezig]=useState(false);
  const [fout,setFout]=useState(null);
  const [bevestig,setBevestig]=useState(false);
  const set=(k,v)=>setF(p=>({...p,[k]:v}));
  const klant=f.klantId?klanten.find(k=>k.id===f.klantId):null;
  const klantMotoren=klant?.motoren||[];
  const zetStatus=(st)=>setF(p=>({...p,status:st,
    binnen_op:st==="binnen"&&!p.binnen_op?TODAY:p.binnen_op,
    opgehaald_op:st==="opgehaald"&&!p.opgehaald_op?TODAY:p.opgehaald_op}));
  const kiesKlant=(id)=>setF(p=>{
    const k=id?klanten.find(x=>x.id===id):null;
    // motor met hetzelfde kenteken, of anders hetzelfde merk en type, alvast kiezen
    const m=k?.motoren?.find(x=>p.nieuweMotor.kenteken&&WS.normKenteken(x.kenteken)===WS.normKenteken(p.nieuweMotor.kenteken))
      ||k?.motoren?.find(x=>p.nieuweMotor.merk&&(x.merk||"").toLowerCase()===p.nieuweMotor.merk.toLowerCase()&&(x.model||"").toLowerCase()===(p.nieuweMotor.model||"").toLowerCase());
    return {...p,klantId:id,nieuweKlant:id?null:p.nieuweKlant,motorId:m?m.id:(k?(k.motoren?.length?"":"nieuw"):"nieuw")};
  });
  const volgendSeizoen=Number(f.seizoen)+1;
  const doorgezet=rij.id&&WS.isDoorgezet(rij,alle);
  const kanBewaren=(f.klantId||f.nieuweKlant?.naam?.trim()||f.naam)&&f.motorId!=="";

  const bewaar=async(extra={})=>{
    if(!kanBewaren){ setFout(f.motorId===""?"Kies een motor (of Nieuwe motor / Geen motor).":"Kies of vul een klant in."); return null; }
    setBezig(true); setFout(null);
    try{ const r=await onBewaar({...f,...extra}); setBezig(false); return r; }
    catch(e){ setBezig(false); setFout(e.message||"Opslaan mislukt"); return null; }
  };
  const titel=!rij.id?"RESERVERING TOEVOEGEN":isAanvraag?"AANVRAAG VERWERKEN":"RESERVERING";
  return(
    <Modal title={titel} onClose={onClose}>
      {isAanvraag&&(
        <div style={{padding:"10px 12px",background:`${T.yellow}15`,border:`1px solid ${T.yellow}55`,borderRadius:4,marginBottom:14,fontSize:12,lineHeight:1.6}}>
          Aanvraag via {rij.bron==="klantportaal"?"het klantportaal":"de website"}{rij.aangemaakt?` op ${new Date(rij.aangemaakt).toLocaleDateString("nl-NL")}`:""}.
          Koppel een klant en motor en sla op: de aanvraag wordt een reservering.
          {rij.pakket&&<><br/>Pakket: <strong>{rij.pakket}</strong></>}
        </div>
      )}
      <div style={s.sectionLabel}>Klant</div>
      <KlantKiezer klanten={klanten} klantId={f.klantId} onKies={kiesKlant} nieuw={f.klantId?null:f.nieuweKlant}
        onNieuw={v=>setF(p=>({...p,nieuweKlant:v,klantId:null,motorId:v?"nieuw":p.motorId}))} voorstel={voorstel}/>

      <div style={{...s.sectionLabel,marginTop:16}}>Motor</div>
      {klant&&(
        <select style={s.input} value={f.motorId} onChange={e=>set("motorId",e.target.value)} aria-label="Motor">
          <option value="">— Kies motor —</option>
          {klantMotoren.map(m=><option key={m.id} value={m.id}>{[m.merk,m.model].filter(Boolean).join(" ")}{m.kenteken?` (${m.kenteken})`:""}</option>)}
          <option value="nieuw">+ Nieuwe motor</option>
          <option value="geen">Geen motor (later invullen)</option>
        </select>
      )}
      {(f.motorId==="nieuw"||!klant)&&f.motorId!=="geen"&&(
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:10,marginTop:klant?10:0}}>
          <Field label="Merk"><input style={s.input} value={f.nieuweMotor.merk} onChange={e=>set("nieuweMotor",{...f.nieuweMotor,merk:e.target.value})} aria-label="Merk" placeholder="Honda"/></Field>
          <Field label="Type"><input style={s.input} value={f.nieuweMotor.model} onChange={e=>set("nieuweMotor",{...f.nieuweMotor,model:e.target.value})} aria-label="Type" placeholder="CBF600"/></Field>
          <Field label="Kenteken"><input style={{...s.input,textTransform:"uppercase"}} value={f.nieuweMotor.kenteken} onChange={e=>set("nieuweMotor",{...f.nieuweMotor,kenteken:e.target.value})} aria-label="Kenteken" placeholder="AB-123-C"/></Field>
        </div>
      )}

      <div style={{...s.sectionLabel,marginTop:16}}>Stalling</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:10}}>
        <Field label="Seizoen">
          <select style={s.input} value={f.seizoen} onChange={e=>set("seizoen",Number(e.target.value))} aria-label="Seizoen">
            {[f.seizoen-1,f.seizoen,f.seizoen+1,f.seizoen+2].map(x=><option key={x} value={x}>{WS.seizoenLabel(x)}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select style={s.input} value={f.status} onChange={e=>zetStatus(e.target.value)} aria-label="Status">
            {WS.STATUSSEN.filter(x=>x.id!=="aangevraagd"||isAanvraag).map(x=><option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </Field>
      </div>
      {(f.status==="binnen"||f.status==="opgehaald"||f.binnen_op)&&(
        <Grid2>
          <Field label="Binnen op"><input style={s.input} type="date" value={f.binnen_op||""} onChange={e=>set("binnen_op",e.target.value||null)} aria-label="Binnen op"/></Field>
          {(f.status==="opgehaald"||f.opgehaald_op)&&<Field label="Opgehaald op"><input style={s.input} type="date" value={f.opgehaald_op||""} onChange={e=>set("opgehaald_op",e.target.value||null)} aria-label="Opgehaald op"/></Field>}
        </Grid2>
      )}
      <Field label="Pakket">
        <input style={s.input} list="stalling-pakketten" value={f.pakket||""} onChange={e=>set("pakket",e.target.value)} placeholder="Bijv. Alleen stalling" aria-label="Pakket"/>
        <datalist id="stalling-pakketten">{WS.PAKKETTEN.map(x=><option key={x} value={x}/>)}</datalist>
      </Field>
      <Field label="Werkzaamheden tijdens de stalling">
        <textarea style={{...s.input,height:64,resize:"vertical",fontFamily:"Barlow, sans-serif"}} value={f.werkzaamheden||""} onChange={e=>set("werkzaamheden",e.target.value)} placeholder="Bijv. kleine beurt, nieuwe voorband" aria-label="Werkzaamheden"/>
      </Field>
      <div style={{display:"flex",gap:12,alignItems:"center",flexWrap:"wrap",marginBottom:14}}>
        <label style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer",fontSize:13,fontWeight:600}}>
          <input type="checkbox" checked={!!f.betaald} onChange={e=>set("betaald",e.target.checked)} style={{accentColor:T.green,width:16,height:16}}/> Betaald
        </label>
        <select style={{...s.input,width:"auto"}} value={f.betaalwijze||""} onChange={e=>set("betaalwijze",e.target.value||null)} aria-label="Betaalwijze">
          <option value="">Betaalwijze…</option>
          {WS.BETAALWIJZEN.map(b=><option key={b.id} value={b.id}>{b.label}</option>)}
        </select>
      </div>
      <Field label="Opmerking (intern)">
        <textarea style={{...s.input,height:54,resize:"vertical",fontFamily:"Barlow, sans-serif"}} value={f.opmerking||""} onChange={e=>set("opmerking",e.target.value)} aria-label="Opmerking"/>
      </Field>

      {fout&&<div style={{fontSize:12,color:T.red,marginBottom:10}}>⚠ {fout}</div>}
      {rij.id&&!isAanvraag&&(
        <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:6}}>
          {doorgezet
            ?<span style={{fontSize:12,color:T.green,padding:"6px 0"}}>✓ Staat al op de lijst van {WS.seizoenLabel(rij.seizoen+1)}</span>
            :<button type="button" style={{...s.btnGhost,fontSize:12,padding:"7px 12px"}} disabled={bezig}
              onClick={async()=>{ const r=await bewaar(); if(r){ const n=await onDoorzetten([r],r.seizoen+1); if(n!=null) onClose(); } }}>
              ➜ Doorzetten naar {WS.seizoenLabel(volgendSeizoen)}</button>}
          {f.klantId&&f.motorId&&!["nieuw","geen"].includes(f.motorId)&&(
            <button type="button" style={{...s.btnGhost,fontSize:12,padding:"7px 12px"}} disabled={bezig}
              onClick={async()=>{ const r=await bewaar(); if(r) onAfspraak(r); }}>🔧 Werkplaats-afspraak</button>
          )}
        </div>
      )}
      <div style={{display:"flex",gap:10,justifyContent:"space-between",marginTop:14,paddingTop:14,borderTop:`1px solid ${T.border}`,flexWrap:"wrap"}}>
        <div>
          {rij.id&&(bevestig
            ?<span style={{display:"inline-flex",gap:6,alignItems:"center",fontSize:12}}>Zeker weten?
              <button type="button" style={{...s.btn,background:T.red,padding:"6px 10px",fontSize:12}} onClick={async()=>{ setBezig(true); try{ await onVerwijder(rij.id); onClose(); }catch(e){ setFout(e.message); setBezig(false); } }}>Ja, verwijderen</button>
              <button type="button" style={{...s.btnGhost,padding:"6px 10px",fontSize:12}} onClick={()=>setBevestig(false)}>Nee</button></span>
            :<button type="button" style={{...s.btnGhost,color:T.red,fontSize:12}} onClick={()=>setBevestig(true)}>{isAanvraag?"Aanvraag afwijzen":"Verwijderen"}</button>)}
        </div>
        <div style={{display:"flex",gap:8}}>
          <button type="button" style={s.btnGhost} onClick={onClose}>Annuleer</button>
          <button type="button" style={s.btn} disabled={bezig} onClick={async()=>{ if(await bewaar()) onClose(); }}>{bezig?"Bezig…":isAanvraag?"Reservering maken":"Opslaan"}</button>
        </div>
      </div>
    </Modal>
  );
}

function WinterstallingPage({stalling:opgeslagen=[], klanten=[], onBewaar, onVerwijder, onDoorzetten, onSnelStatus,
  afspraken=[], onAddAfspraak=()=>{}, geslotenDagen=[], openingstijden=null, afspraakSoorten=[], klussen=[], onAddKlus=async()=>{}, medewerkers=[], afspraakCategorieen=[]}){
  // Gekoppelde klant: altijd de actuele naam en het actuele telefoonnummer tonen (en daarop sorteren),
  // ook als de klant na het opslaan van de reservering is gewijzigd
  const klantVan=new Map(klanten.map(k=>[k.id,k]));
  const stalling=opgeslagen.map(w=>{ const k=w.klant_id&&klantVan.get(w.klant_id); return k?{...w,naam:k.naam||w.naam,telefoon:k.telefoon||w.telefoon}:w; });
  const [seizoen,setSeizoen]=useState(()=>WS.huidigSeizoen());
  const [filter,setFilter]=useState("alle");
  const [zoek,setZoek]=useState("");
  const [sortering,setSorteringState]=useState(()=>{ try{ const v=localStorage.getItem("garagecockpit_stalling_sortering"); return WS.SORTERINGEN.some(x=>x.id===v)?v:"achternaam"; }catch{ return "achternaam"; } });
  const setSortering=(v)=>{ setSorteringState(v); try{ localStorage.setItem("garagecockpit_stalling_sortering",v); }catch{} };
  const [bewerk,setBewerk]=useState(null); // rij | {nieuw}
  const [afspraakVoor,setAfspraakVoor]=useState(null);
  const [doorzetten,setDoorzetten]=useState(false);
  const [melding,setMelding]=useState(null);
  const [plaatsen,setPlaatsen]=useState("");
  const [plaatsenOpgeslagen,setPlaatsenOpgeslagen]=useState(null);
  useEffect(()=>{
    laadBeheerVelden("winterstalling_plaatsen").then(({data})=>{ const n=data?.winterstalling_plaatsen; setPlaatsenOpgeslagen(n??null); setPlaatsen(n==null?"":String(n)); }).catch(()=>{});
  },[]);
  const slaPlaatsenOp=async()=>{
    const n=plaatsen.trim()===""?null:Number(plaatsen);
    if(n===plaatsenOpgeslagen||(n!=null&&!Number.isFinite(n))) return;
    const sb=(await import("../lib/supabase.js")).supabase;
    const {error}=await sb.from("beheer_instellingen").upsert({id:1,winterstalling_plaatsen:n,bijgewerkt_op:new Date().toISOString()});
    if(error) setMelding("Aantal plaatsen opslaan mislukt: "+error.message); else setPlaatsenOpgeslagen(n);
  };

  const vanSeizoen=stalling.filter(w=>w.seizoen===seizoen);
  const aanvragen=vanSeizoen.filter(w=>w.status==="aangevraagd").sort((a,b)=>String(a.aangemaakt).localeCompare(String(b.aangemaakt)));
  const lijst=vanSeizoen.filter(w=>w.status!=="aangevraagd")
    .filter(w=>filter==="alle"||(filter==="onbetaald"?!w.betaald:w.status===filter))
    .filter(w=>WS.past(w,zoek)).sort(WS.sorteerFn(sortering));
  const t=WS.telling(vanSeizoen);
  const seizoenen=[...new Set([...stalling.map(w=>w.seizoen),WS.huidigSeizoen(),seizoen])].sort();
  const teDoorzetten=WS.doorzetRegels(vanSeizoen,seizoen+1,stalling.filter(w=>w.seizoen===seizoen+1));
  const aanvragenAndere=stalling.filter(w=>w.status==="aangevraagd"&&w.seizoen!==seizoen);
  const nieuweRij=()=>({seizoen,status:"gereserveerd",betaald:false});

  const exporteer=async()=>{
    const {utils,writeFile}=await import("xlsx");
    const ws=utils.aoa_to_sheet(WS.excelRijen(vanSeizoen.filter(w=>w.status!=="aangevraagd"),seizoen,sortering));
    ws["!cols"]=[{wch:24},{wch:16},{wch:18},{wch:11},{wch:18},{wch:40},{wch:28},{wch:15},{wch:13},{wch:9},{wch:12},{wch:11},{wch:12},{wch:30}];
    const wb=utils.book_new(); utils.book_append_sheet(wb,ws,`Winterstalling ${seizoen}`);
    writeFile(wb,`Winterstalling ${seizoen}.xlsx`);
  };
  const chip=(id,label,n)=>(
    <button key={id} type="button" onClick={()=>setFilter(id)} aria-pressed={filter===id}
      style={{padding:"5px 11px",borderRadius:20,border:`1px solid ${filter===id?T.accent:T.border}`,background:filter===id?`${T.accent}18`:"transparent",color:filter===id?T.accent:T.muted,fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif",fontWeight:filter===id?600:400}}>
      {label}{n!=null?` (${n})`:""}
    </button>
  );
  return(
    <div>
      <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap",marginBottom:12}}>
        <div style={{display:"flex",alignItems:"center",gap:4}}>
          <button type="button" style={{...s.btnGhost,padding:"6px 10px"}} onClick={()=>setSeizoen(x=>x-1)} aria-label="Vorig seizoen">◀</button>
          <select style={{...s.input,width:"auto",fontWeight:700}} value={seizoen} onChange={e=>setSeizoen(Number(e.target.value))} aria-label="Seizoen kiezen">
            {seizoenen.map(x=><option key={x} value={x}>Winter {WS.seizoenLabel(x)}</option>)}
          </select>
          <button type="button" style={{...s.btnGhost,padding:"6px 10px"}} onClick={()=>setSeizoen(x=>x+1)} aria-label="Volgend seizoen">▶</button>
        </div>
        <div style={{flex:1}}/>
        <button type="button" style={s.btnGhost} onClick={exporteer} disabled={!t.totaal}>⬇ Excel</button>
        <button type="button" style={s.btn} onClick={()=>setBewerk(nieuweRij())}>+ Reservering</button>
      </div>
      <div style={{fontSize:13,color:T.muted,marginBottom:14,display:"flex",gap:14,flexWrap:"wrap",alignItems:"center"}}>
        <span><strong style={{color:T.text}}>{t.totaal}</strong> motoren</span>
        <span>{t.binnen} binnen</span><span>{t.gereserveerd} gereserveerd</span><span>{t.opgehaald} opgehaald</span>
        <span>{t.betaald} betaald</span>
        <span style={{display:"inline-flex",alignItems:"center",gap:6}}>van
          <input style={{...s.input,width:64,padding:"4px 6px",textAlign:"center"}} inputMode="numeric" value={plaatsen} onChange={e=>setPlaatsen(e.target.value.replace(/\D/g,""))} onBlur={slaPlaatsenOp} placeholder="?" aria-label="Aantal plaatsen"/> plaatsen
          {plaatsenOpgeslagen!=null&&t.totaal>plaatsenOpgeslagen&&<span style={{color:T.red,fontWeight:600}}>vol</span>}
        </span>
      </div>
      {melding&&<div style={{fontSize:12,color:melding.startsWith("✓")?T.green:T.red,marginBottom:10}}>{melding}</div>}

      {aanvragen.length>0&&(
        <div style={{...s.card,borderColor:`${T.yellow}88`,marginBottom:14}}>
          <div style={{fontWeight:700,fontSize:14,marginBottom:8}}>Aanvragen ({aanvragen.length})</div>
          {aanvragen.map(w=>(
            <div key={w.id} onClick={()=>setBewerk(w)} role="button" tabIndex={0} onKeyDown={e=>e.key==="Enter"&&setBewerk(w)}
              style={{display:"flex",gap:10,alignItems:"center",padding:"8px 0",borderTop:`1px solid ${T.border}`,cursor:"pointer",flexWrap:"wrap"}}>
              <div style={{flex:"1 1 220px",minWidth:0}}>
                <div style={{fontSize:13,fontWeight:600}}>{w.naam||"Onbekend"} <span style={{fontWeight:400,color:T.muted}}>· {w.bron==="klantportaal"?"klantportaal":"website"} · {new Date(w.aangemaakt).toLocaleDateString("nl-NL")}</span></div>
                <div style={{fontSize:12,color:T.muted}}>{[WS.motorTekst(w),w.pakket,w.telefoon].filter(Boolean).join(" · ")}</div>
                {w.werkzaamheden&&<div style={{fontSize:12,color:T.muted,fontStyle:"italic"}}>{w.werkzaamheden}</div>}
              </div>
              <span style={{...s.btn,padding:"6px 12px",fontSize:12}}>Verwerken →</span>
            </div>
          ))}
        </div>
      )}
      {aanvragenAndere.length>0&&<div style={{fontSize:12,color:T.yellow,marginBottom:10}}>Er {aanvragenAndere.length===1?"staat 1 aanvraag":`staan ${aanvragenAndere.length} aanvragen`} bij een ander seizoen ({[...new Set(aanvragenAndere.map(w=>WS.seizoenLabel(w.seizoen)))].join(", ")}).</div>}

      <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",marginBottom:10}}>
        <input style={{...s.input,flex:"1 1 200px"}} value={zoek} onChange={e=>setZoek(e.target.value)} placeholder="Zoek op naam, motor, kenteken…" aria-label="Zoeken in de stallingslijst"/>
        <label style={{display:"flex",alignItems:"center",gap:6,fontSize:12,color:T.muted,flex:"0 1 auto"}}>Sorteren
          <select style={{...s.input,width:"auto",padding:"7px 8px",fontSize:13}} value={sortering} onChange={e=>setSortering(e.target.value)} aria-label="Sorteren">
            {WS.SORTERINGEN.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </label>
        <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
          {chip("alle","Alle",t.totaal)}{chip("gereserveerd","Gereserveerd",t.gereserveerd)}{chip("binnen","Binnen",t.binnen)}{chip("opgehaald","Opgehaald",t.opgehaald)}{chip("onbetaald","Niet betaald",t.totaal-t.betaald)}
        </div>
      </div>

      {lijst.length===0&&<div style={{color:T.muted,fontSize:13,textAlign:"center",padding:"40px 0"}}>{t.totaal?"Niets gevonden.":`Nog geen motoren in de stalling voor ${WS.seizoenLabel(seizoen)}.`}</div>}
      <div style={{display:"flex",flexDirection:"column",gap:6}}>
        {lijst.map(w=>{
          const st=WS.statusVan(w.status);
          return(
            <div key={w.id} style={{...s.card,padding:"10px 12px",display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",cursor:"pointer",marginBottom:0}}
              onClick={()=>setBewerk(w)} role="button" tabIndex={0} onKeyDown={e=>e.key==="Enter"&&setBewerk(w)} aria-label={`Reservering ${w.naam||""}`}>
              <div style={{flex:"1 1 200px",minWidth:0}}>
                <div style={{fontSize:14,fontWeight:600}}>{w.naam||"Onbekend"}</div>
                <div style={{fontSize:12,color:T.muted}}>{WS.motorTekst(w)||"Motor nog niet bekend"}{w.telefoon?` · ${w.telefoon}`:""}</div>
                {(w.pakket||w.werkzaamheden)&&<div style={{fontSize:12,color:T.text,marginTop:2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{[w.pakket,w.werkzaamheden].filter(Boolean).join(" · ")}</div>}
              </div>
              <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",justifyContent:"flex-end"}} onClick={e=>e.stopPropagation()}>
                {WS.isDoorgezet(w,stalling)&&<span title={`Staat ook op de lijst van ${WS.seizoenLabel(w.seizoen+1)}`} style={{...s.badge(T.muted),fontSize:10}}>✓ {w.seizoen+1}</span>}
                <span style={{...s.badge(w.betaald?T.green:T.muted),fontSize:10}}>{w.betaald?`Betaald${w.betaalwijze?` · ${WS.BETAALWIJZEN.find(b=>b.id===w.betaalwijze)?.label}`:""}`:"Niet betaald"}</span>
                <span style={{...s.badge(st.kleur),fontSize:10}}>{st.label}</span>
                {w.status==="gereserveerd"&&<button type="button" style={{...s.btnGhost,fontSize:11,padding:"4px 8px"}} onClick={()=>onSnelStatus(w,"binnen")}>✓ Binnen</button>}
                {w.status==="binnen"&&<button type="button" style={{...s.btnGhost,fontSize:11,padding:"4px 8px"}} onClick={()=>onSnelStatus(w,"opgehaald")}>Opgehaald</button>}
              </div>
            </div>
          );
        })}
      </div>

      {t.totaal>0&&(
        <div style={{marginTop:18,paddingTop:14,borderTop:`1px solid ${T.border}`,display:"flex",gap:10,alignItems:"center",flexWrap:"wrap"}}>
          {!doorzetten?(
            <button type="button" style={s.btnGhost} disabled={!teDoorzetten.length} onClick={()=>setDoorzetten(true)}>
              ➜ Alles doorzetten naar {WS.seizoenLabel(seizoen+1)}{teDoorzetten.length?` (${teDoorzetten.length})`:""}
            </button>
          ):(
            <div style={{fontSize:13,display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
              {teDoorzetten.length} motor{teDoorzetten.length===1?"":"en"} op de lijst van {WS.seizoenLabel(seizoen+1)} zetten (gereserveerd, niet betaald)?
              <button type="button" style={s.btn} onClick={async()=>{ const n=await onDoorzetten(vanSeizoen,seizoen+1); setDoorzetten(false); if(n!=null) setMelding(`✓ ${n} motor${n===1?"":"en"} doorgezet naar ${WS.seizoenLabel(seizoen+1)}.`); }}>Ja, doorzetten</button>
              <button type="button" style={s.btnGhost} onClick={()=>setDoorzetten(false)}>Annuleer</button>
            </div>
          )}
          {!teDoorzetten.length&&<span style={{fontSize:12,color:T.muted}}>Alles staat al op de lijst van {WS.seizoenLabel(seizoen+1)}.</span>}
        </div>
      )}

      {bewerk&&(
        <StallingModal rij={bewerk} klanten={klanten} alle={stalling} onBewaar={onBewaar} onVerwijder={onVerwijder}
          onDoorzetten={async(r,naar)=>{ const n=await onDoorzetten(r,naar); if(n!=null) setMelding(`✓ Doorgezet naar ${WS.seizoenLabel(naar)}.`); return n; }}
          onAfspraak={r=>{ setBewerk(null); setAfspraakVoor(r); }}
          onClose={()=>setBewerk(null)}/>
      )}
      {afspraakVoor&&(
        <AfspraakModal afspraken={afspraken} klanten={klanten} voorraad={[]}
          initialModus="bestaand" initialSelKlantId={afspraakVoor.klant_id} initialMotorId={afspraakVoor.motor_id} klantVergrendeld
          initialOpmerking={afspraakVoor.werkzaamheden?`Winterstalling: ${afspraakVoor.werkzaamheden}`:"Winterstalling"}
          titel="WERKPLAATS-AFSPRAAK (WINTERSTALLING)"
          geslotenDagen={geslotenDagen} openingstijden={openingstijden} afspraakSoorten={afspraakSoorten} klussen={klussen} onAddKlus={onAddKlus} medewerkers={medewerkers} afspraakCategorieen={afspraakCategorieen}
          onSave={f=>{onAddAfspraak(f);setAfspraakVoor(null);}} onClose={()=>setAfspraakVoor(null)}/>
      )}
    </div>
  );
}

// ── Inkoop-radar ─────────────────────────────────────────────────────────────
// Toont automatisch gevonden particuliere motoradvertenties (via de dagelijkse
// GitHub Actions-job) als inkoop-leads. Alleen zichtbaar in de admin-app.
const LEAD_STATUS = {
  nieuw:       { label:"Nieuw",       kleur:"#E31E24" },
  bekeken:     { label:"Bekeken",     kleur:"#767676" },
  genegeerd:   { label:"Genegeerd",   kleur:"#DC2626" },
  naar_inkoop: { label:"Naar inkoop", kleur:"#16A34A" },
};

// Bepaalt of een lead "van vandaag" is (voor de NIEUW-badge): de advertentie-
// datum als die bekend is, anders wanneer de radar hem vond. Alles ouder dan
// vandaag is niet meer nieuw.
function isVandaag(l){
  const iso=l.advertentie_datum||l.gevonden_op;
  if(!iso) return false;
  const d=new Date(iso);
  if(isNaN(d.getTime())) return false;
  return d.toDateString()===new Date().toDateString();
}

// ── Inkoopadvies (populaire modellen, alleen particulier) ──
// Het verkoopdoel is een bandbreedte die de ophaal-job berekent (zie
// inkoop-radar/prijzen.py): lokprijs (mediaan van dezelfde motoren met
// 20–30.000 km meer — daar zetten we op in) tot marktprijs (gem. van de 3
// goedkoopste met vergelijkbare km). Bieden doen we vanaf de lokprijs.
const OPENINGSBOD_ONDER_DOEL = 1500;
const MAX_ONDER_DOEL = 1000;
const GEEL_BOVEN_MAX = 1000;
const afrondOp50 = (n) => Math.round(n/50)*50;
const euro = (n) => `€${Math.round(n).toLocaleString("nl-NL")}`;

function inkoopAdvies(l){
  const markt=l.mo_verkoopdoel||null, lok=l.mo_lokprijs||null;
  const doel=lok??markt;   // lager verkopen = lager inkopen
  if(!doel) return null;
  const openingsbod=afrondOp50(doel-OPENINGSBOD_ONDER_DOEL);
  const max=doel-MAX_ONDER_DOEL;
  const vraag=l.prijs;
  const kleur = vraag==null ? "grijs" : vraag<=max ? "groen" : vraag<=max+GEEL_BOVEN_MAX ? "geel" : "grijs";
  // Vraagt de verkoper al minder dan ons openingsbod: bied € 500 onder zijn vraagprijs.
  const bod = (vraag!=null && vraag<openingsbod) ? vraag-500 : openingsbod;
  return {doel, lok, markt, openingsbod, max, kleur, bod};
}

function bodTekst(l, model, bod){
  return `Hoi, ik heb interesse in je ${model} (${l.bouwjaar}, ${Number(l.km).toLocaleString("nl-NL")} km). `
    + `Ik bied je ${euro(bod)}. Als dat bespreekbaar is, kom ik hem graag bekijken.\n`
    + `Groet, ${bedrijf().naam}`;
}

async function kopieerNaarKlembord(tekst){
  try{ await navigator.clipboard.writeText(tekst); return true; }
  catch{
    // Fallback voor browsers/webviews zonder Clipboard-API
    const ta=document.createElement("textarea");
    ta.value=tekst; ta.setAttribute("readonly",""); ta.style.position="fixed"; ta.style.opacity="0";
    document.body.appendChild(ta); ta.select();
    let ok=false; try{ ok=document.execCommand("copy"); }catch{}
    document.body.removeChild(ta);
    return ok;
  }
}

function InkoopPrijsBlok({lead, model}){
  const [gekopieerd,setGekopieerd]=useState(false);
  const advies=inkoopAdvies(lead);
  const kleurCode={groen:T.green, geel:T.yellow, grijs:T.muted}[advies?.kleur||"grijs"];
  const vergelijkers=Array.isArray(lead.mo_vergelijkers)?lead.mo_vergelijkers:[];
  const kopieer=async()=>{
    if(await kopieerNaarKlembord(bodTekst(lead, model, advies.bod))){
      setGekopieerd(true); setTimeout(()=>setGekopieerd(false),2000);
    }
  };
  const kolom=(label,waarde,sub)=>(
    <div style={{minWidth:0}}>
      <div style={{fontSize:10,color:T.muted,textTransform:"uppercase",letterSpacing:0.5}}>{label}</div>
      <div style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:700,fontSize:16,color:T.text,lineHeight:1.2}}>{waarde}</div>
      {sub&&<div style={{fontSize:11,color:T.muted}}>{sub}</div>}
    </div>
  );

  return(
    <div style={{marginTop:4,padding:"10px 12px",borderRadius:6,border:`1px solid ${kleurCode}55`,background:`${kleurCode}12`}}>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(110px,1fr))",gap:10,alignItems:"start"}}>
        {kolom("Vraagprijs", lead.prijs!=null?euro(lead.prijs):"n.o.t.k.",
          lead.bouwjaar||lead.km!=null?[lead.bouwjaar, lead.km!=null?`${Number(lead.km).toLocaleString("nl-NL")} km`:null].filter(Boolean).join(" · "):null)}
        {advies
          ? kolom("Verkoopdoel MO",
              advies.lok&&advies.markt&&advies.lok<advies.markt ? `${euro(advies.lok)} – ${euro(advies.markt)}` : euro(advies.doel),
              advies.lok&&advies.markt ? "lokprijs – markt" : advies.lok ? "lokprijs" : "markt (geen lokprijs)")
          : kolom("Verkoopdoel MO", <span style={{fontSize:14,color:T.muted}}>{lead.mo_status==="te_weinig_data"?"te weinig data":lead.mo_status==="fout"?"niet gelukt":"volgt bij volgende run"}</span>,
              lead.mo_toelichting||null)}
        {advies&&kolom("Inkoop", `${euro(advies.openingsbod)} – ${euro(advies.max)}`, "openingsbod – max")}
      </div>
      {!advies&&lead.mo_url&&(
        <a href={veiligeUrl(lead.mo_url)||undefined} target="_blank" rel="noopener noreferrer" style={{display:"inline-block",marginTop:8,fontSize:12,color:T.muted}}>
          Zelf bekijken op Motoroccasion ↗
        </a>
      )}
      {advies&&(
        <div style={{display:"flex",alignItems:"center",gap:10,marginTop:10,flexWrap:"wrap"}}>
          <button onClick={kopieer}
            style={{...s.btn,padding:"7px 14px",fontSize:13,background:gekopieerd?T.green:T.accent}}>
            {gekopieerd?"✓ Gekopieerd":`Kopieer bod (${euro(advies.bod)})`}
          </button>
          {lead.mo_url&&(
            <a href={veiligeUrl(lead.mo_url)||undefined} target="_blank" rel="noopener noreferrer" style={{fontSize:12,color:T.muted}}>
              Motoroccasion ↗
            </a>
          )}
          {vergelijkers.length>0&&(
            <details style={{fontSize:12,color:T.muted}}>
              <summary style={{cursor:"pointer"}}>Vergelijkers bekijken</summary>
              {[["lok","Lokprijs — 20–30.000 km meer"],["markt","Markt — vergelijkbare km"]].map(([groep,titel])=>{
                const lijst=vergelijkers.filter(v=>(v.groep||"markt")===groep);
                if(!lijst.length) return null;
                return(
                  <div key={groep} style={{display:"flex",flexDirection:"column",gap:3,marginTop:6}}>
                    <div style={{fontSize:10,textTransform:"uppercase",letterSpacing:0.5}}>{titel}</div>
                    {lijst.map((v,i)=>(
                      <a key={i} href={veiligeUrl(v.url)||undefined} target="_blank" rel="noopener noreferrer" style={{color:T.text,textDecoration:"none"}}>
                        {euro(v.prijs)} · {v.bouwjaar} · {Number(v.km).toLocaleString("nl-NL")} km{v.titel?` · ${v.titel}`:""} ↗
                      </a>
                    ))}
                  </div>
                );
              })}
            </details>
          )}
        </div>
      )}
    </div>
  );
}

function InkoopRadarPage({leads=[], status=null, populair=[], bewaarDagen=5, onUpdateStatus=()=>{}, onRefresh=async()=>{}}){
  const mob=useIsMobile();
  const [verversen,setVerversen]=useState(false);
  const ververs=async()=>{ setVerversen(true); try{ await onRefresh(); } finally { setVerversen(false); } };
  const [prijsMin,setPrijsMin]=useState("");
  const [prijsMax,setPrijsMax]=useState("");
  const [zoek,setZoek]=useState("");
  const [plaats,setPlaats]=useState("");
  const [toonDealers,setToonDealers]=useState(false);
  const [toonGenegeerd,setToonGenegeerd]=useState(false);
  const [alleenPopulair,setAlleenPopulair]=useState(false);

  const fmt=(iso)=>{ if(!iso) return ""; const d=new Date(iso); return isNaN(d.getTime())?"":d.toLocaleDateString("nl-NL",{day:"numeric",month:"short"}); };
  const fmtDT=(iso)=>{ if(!iso) return "—"; const d=new Date(iso); return isNaN(d.getTime())?"—":d.toLocaleString("nl-NL",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}); };

  // Vangnet: leads ouder dan de ingestelde bewaar-dagen verbergen (de job ruimt
  // ze ook echt op). bewaarDagen wordt op de Instellingen-pagina beheerd.
  const verseGrens=Date.now()-(bewaarDagen>0?bewaarDagen:5)*86400000;

  // Best matchende populaire term (laagste rang wint), of null.
  const populairMatch=(l)=>{
    const hooi=((l.titel||"")+" "+(l.beschrijving||"")).toLowerCase();
    let best=null;
    for(const p of populair){
      const t=(p.term||"").trim().toLowerCase();
      if(t && hooi.includes(t) && (best==null||p.rang<best.rang)) best=p;
    }
    return best;
  };
  const populairRang=(l)=>populairMatch(l)?.rang ?? null;

  const zichtbaar=leads.filter(l=>{
    if(!toonDealers && l.is_particulier===false) return false;
    if(!toonGenegeerd && l.status==="genegeerd") return false;
    // Wat naar de inkoop is gezet blijft altijd zichtbaar.
    if(l.status!=="naar_inkoop" && l.gevonden_op){
      const t=new Date(l.gevonden_op).getTime();
      if(!isNaN(t) && t<verseGrens) return false;
    }
    if(alleenPopulair && populairRang(l)==null) return false;
    if(prijsMin && (l.prijs==null || l.prijs<parseInt(prijsMin))) return false;
    if(prijsMax && (l.prijs==null || l.prijs>parseInt(prijsMax))) return false;
    if(zoek.trim()){ const q=zoek.toLowerCase(); if(!((l.titel||"").toLowerCase().includes(q)||(l.beschrijving||"").toLowerCase().includes(q))) return false; }
    if(plaats.trim() && !((l.plaats||"").toLowerCase().includes(plaats.toLowerCase()))) return false;
    return true;
  }).sort((a,b)=>{
    // Populaire modellen bovenaan (op rang); daarbinnen de bestaande volgorde
    // (gevonden_op aflopend) behouden dankzij stabiele sort.
    const ra=populairRang(a), rb=populairRang(b);
    if(ra==null && rb==null) return 0;
    if(ra==null) return 1;
    if(rb==null) return -1;
    return ra-rb;
  });

  const statusKnop=(lead,key)=>{
    const actief=lead.status===key;
    const c=LEAD_STATUS[key].kleur;
    return(
      <button key={key} onClick={()=>onUpdateStatus(lead.ad_id,key)}
        style={{padding:"5px 10px",borderRadius:4,border:`1px solid ${actief?c:T.border}`,background:actief?`${c}20`:"transparent",color:actief?c:T.muted,cursor:"pointer",fontSize:12,fontWeight:actief?600:400,fontFamily:"Barlow, sans-serif"}}>
        {LEAD_STATUS[key].label}
      </button>
    );
  };

  return(
    <div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      {/* Onderhouds-alarm als het API-schema mogelijk is gewijzigd */}
      {status?.waarschuwing&&(
        <div style={{background:`${T.red}15`,border:`1px solid ${T.red}40`,borderRadius:6,padding:"12px 14px",marginBottom:16,color:T.red,fontSize:13}}>
          ⚠ <strong>Inkoop-radar: onderhoud nodig.</strong> {status.waarschuwing}
          <div style={{color:T.muted,fontSize:11,marginTop:4}}>Laatste run: {fmtDT(status.laatste_run)}. Controleer de GitHub Actions-log van "Inkoop-radar".</div>
        </div>
      )}

      {/* Statusregel */}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:8,marginBottom:16}}>
        <div style={{fontSize:12,color:T.muted}}>
          {leads.filter(l=>l.status==="nieuw"&&isVandaag(l)).length} vandaag nieuw · {zichtbaar.length} getoond · laatst bijgewerkt {fmtDT(status?.laatste_run)}
        </div>
        <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
          <button onClick={()=>setAlleenPopulair(v=>!v)}
            style={{padding:"7px 12px",borderRadius:6,border:`1px solid ${alleenPopulair?T.accent:T.border}`,background:alleenPopulair?`${T.accent}18`:"transparent",color:alleenPopulair?T.accent:T.muted,cursor:"pointer",fontSize:13,fontWeight:alleenPopulair?700:500,fontFamily:"Barlow, sans-serif",display:"flex",alignItems:"center",gap:6}}>
            🔥 {alleenPopulair?"Alleen populair aan":"Alleen populair"}
          </button>
          <button onClick={ververs} disabled={verversen} style={{...s.btnGhost,opacity:verversen?0.6:1,display:"flex",alignItems:"center",gap:7}}>
            <span style={{display:"inline-block",animation:verversen?"spin 0.8s linear infinite":"none"}}>↻</span>
            {verversen?"Verversen…":"Ververs leads"}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div style={{...s.card,marginBottom:16,display:"grid",gridTemplateColumns:mob?"1fr 1fr":"2fr 1fr 1fr 1fr",gap:10,alignItems:"end"}}>
        <div>
          <label style={s.label}>Zoek (titel / merk)</label>
          <input style={s.input} value={zoek} onChange={e=>setZoek(e.target.value)} placeholder="bijv. Honda, Yamaha…"/>
        </div>
        <div>
          <label style={s.label}>Plaats</label>
          <input style={s.input} value={plaats} onChange={e=>setPlaats(e.target.value)} placeholder="Gent…"/>
        </div>
        <div>
          <label style={s.label}>Prijs van (€)</label>
          <input style={s.input} type="number" value={prijsMin} onChange={e=>setPrijsMin(e.target.value)} placeholder="0"/>
        </div>
        <div>
          <label style={s.label}>Prijs tot (€)</label>
          <input style={s.input} type="number" value={prijsMax} onChange={e=>setPrijsMax(e.target.value)} placeholder="8000"/>
        </div>
        <label style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer",fontSize:13,gridColumn:mob?"1 / -1":"auto"}}>
          <input type="checkbox" checked={toonDealers} onChange={e=>setToonDealers(e.target.checked)} style={{accentColor:T.accent,width:15,height:15}}/>
          Toon ook dealers
        </label>
        <label style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer",fontSize:13,gridColumn:mob?"1 / -1":"auto"}}>
          <input type="checkbox" checked={toonGenegeerd} onChange={e=>setToonGenegeerd(e.target.checked)} style={{accentColor:T.accent,width:15,height:15}}/>
          Toon genegeerde
        </label>
      </div>

      {leads.length===0&&(
        <div style={{color:T.muted,fontSize:13,textAlign:"center",marginTop:60,lineHeight:1.7}}>
          Nog geen leads gevonden.<br/>De inkoop-radar draait dagelijks automatisch (of test handmatig via GitHub Actions).
        </div>
      )}
      {leads.length>0&&zichtbaar.length===0&&(
        <div style={{color:T.muted,fontSize:13,textAlign:"center",marginTop:40}}>Geen leads die aan de filters voldoen.</div>
      )}

      <div style={{display:"flex",flexDirection:"column",gap:10}}>
        {zichtbaar.map(l=>{
          const st=LEAD_STATUS[l.status]||LEAD_STATUS.nieuw;
          const match=populairMatch(l);
          const pop=match!=null;
          const nieuwVandaag=l.status==="nieuw"&&isVandaag(l);
          return(
            <div key={l.ad_id} style={{...s.card,padding:0,overflow:"hidden",display:"flex",gap:0,opacity:l.status==="genegeerd"?0.55:1}}>
              <div style={{width:mob?96:140,flexShrink:0,background:T.surf2,display:"flex",alignItems:"center",justifyContent:"center"}}>
                {l.foto_url
                  ? <img src={l.foto_url} alt="" loading="lazy" referrerPolicy="no-referrer" style={{width:"100%",height:"100%",maxHeight:mob?96:120,objectFit:"cover",display:"block"}}/>
                  : <span style={{fontSize:11,color:T.muted,padding:20}}>Geen foto</span>}
              </div>
              <div style={{flex:1,padding:"12px 14px",display:"flex",flexDirection:"column",gap:6,minWidth:0}}>
                <div style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"flex-start"}}>
                  <a href={veiligeUrl(l.url)||undefined} target="_blank" rel="noopener noreferrer"
                    style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:700,fontSize:17,lineHeight:1.2,color:T.text,textDecoration:"none",minWidth:0,overflowWrap:"anywhere"}}>
                    {l.titel} ↗
                  </a>
                  <div style={{display:"flex",gap:6,flexShrink:0,alignItems:"center",flexWrap:"wrap",justifyContent:"flex-end",maxWidth:mob?96:"none"}}>
                    {pop&&<span style={{...s.badge(T.accent),flexShrink:0}}>🔥 Populair</span>}
                    {/* NIEUW alleen voor onbehandelde leads van vandaag; overige
                        statussen (bekeken/genegeerd/naar inkoop) tonen hun label. */}
                    {l.status==="nieuw"
                      ? (nieuwVandaag&&<span style={{...s.badge(T.red),flexShrink:0}}>NIEUW</span>)
                      : <span style={{...s.badge(st.kleur),flexShrink:0}}>{st.label}</span>}
                  </div>
                </div>
                <div style={{display:"flex",gap:12,flexWrap:"wrap",fontSize:12,color:T.muted}}>
                  <span style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:800,fontSize:16,color:T.accent}}>
                    {l.prijs!=null?`€ ${l.prijs.toLocaleString("nl-NL")}`:"n.o.t.k."}
                  </span>
                  {l.plaats&&<span>{l.plaats}</span>}
                  <span>{l.bron}</span>
                  {!l.is_particulier&&<span style={{...s.badge(T.muted),fontSize:10}}>Dealer</span>}
                  <span>Gevonden {fmt(l.gevonden_op)}</span>
                </div>
                {pop&&l.is_particulier!==false&&<InkoopPrijsBlok lead={l} model={l.mo_model||match.term}/>}
                <div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:2}}>
                  {["bekeken","genegeerd","naar_inkoop"].map(k=>statusKnop(l,k))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function AdminApp(){
  const logo = merk(useBedrijf()); // logo-tekst; herrendert als de bedrijfsgegevens wijzigen
  const [themeMode,setThemeMode]=useState(()=>{try{return localStorage.getItem("garagecockpit_admin_theme")||"automatisch"}catch{return"automatisch"}});
  const [sysDark,setSysDark]=useState(()=>typeof window!=="undefined"&&window.matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(()=>{
    const mq=window.matchMedia("(prefers-color-scheme: dark)");
    const h=e=>setSysDark(e.matches);
    mq.addEventListener("change",h);
    return()=>mq.removeEventListener("change",h);
  },[]);
  const setTheme=(mode)=>{setThemeMode(mode);try{localStorage.setItem("garagecockpit_admin_theme",mode)}catch{}};
  const effectiveDark=themeMode==="donker"||(themeMode==="automatisch"&&sysDark);
  Object.assign(T,effectiveDark?T_DARK:T_LIGHT);
  const isMobile=useIsMobile();
  // Startpagina: ?pagina=… (tik op een pushmelding opent de juiste pagina)
  const [page,setPage]=useState(()=>{
    try{
      const p=new URLSearchParams(window.location.search).get("pagina");
      if(p&&ADMIN_PAGINAS.includes(p)){ window.history.replaceState(null,"",window.location.pathname); return p; }
    }catch{ /* geen geldige url */ }
    return "dashboard";
  });
  // Een scherm met niet-opgeslagen wijzigingen (website-beheer) kan het wisselen van tabblad tegenhouden
  const verlaatGuard=useRef(null);
  const zetVerlaatGuard=useRef((fn)=>{ verlaatGuard.current=fn; }).current;
  const gaNaarPagina=(p)=>{
    if(p!==page && verlaatGuard.current && !verlaatGuard.current()) return;
    setPage(p);
  };
  // App stond al open: de service worker vraagt om naar een pagina te gaan
  useEffect(()=>{
    if(!("serviceWorker" in navigator)) return;
    const h=(e)=>{ const p=e.data?.type==="open-pagina"&&e.data.pagina; if(p&&ADMIN_PAGINAS.includes(p)) setPage(p); };
    navigator.serviceWorker.addEventListener("message",h);
    return ()=>navigator.serviceWorker.removeEventListener("message",h);
  },[]);
  const [klanten,setKlanten]=useState([]);
  const [showroom,setShowroom]=useState([]);
  const [producten,setProducten]=useState([]);
  const [afspraken,setAfspraken]=useState([]);
  const [klussen,setKlussen]=useState([]);
  const [inkoopLeads,setInkoopLeads]=useState([]);
  const [inkoopStatus,setInkoopStatus]=useState(null);
  const [inkoopPopulair,setInkoopPopulair]=useState([]);
  const [laden,setLaden]=useState(true);
  // App over middernacht open laten (PWA, of een tabblad op de werkplaats-pc): "vandaag" bijwerken
  const [,setVandaag]=useState(TODAY);
  useEffect(()=>{
    const check=()=>{ if(lokaleDatum()!==TODAY){ TODAY=lokaleDatum(); setVandaag(TODAY); } };
    document.addEventListener("visibilitychange",check);
    const iv=setInterval(check,5*60*1000);
    return ()=>{ document.removeEventListener("visibilitychange",check); clearInterval(iv); };
  },[]);

  // ── Opruimen van verlopen records (30 dagen na verkoop/verwijdering) ──
  // Draait ná het eerste scherm, zodat de gebruiker er nooit op hoeft te wachten.
  const ruimVerlopenOp = async (sb, verlopenVoorraad) => {
    const lijst = verlopenVoorraad||[];
    if(lijst.length){
      // 1. Servicegeschiedenis van verkochte motoren naar de klantmotor kopiëren vóór het verwijderen
      //    (in een paar verzoeken voor alle motoren samen i.p.v. per motor).
      const verkocht = lijst.filter(m=>m.verkocht_aan).map(m=>m.id);
      if(verkocht.length){
        const [{data:klantMotoren}, {data:vs}] = await Promise.all([
          sb.from("motoren").select("id,source_voorraad_id").in("source_voorraad_id",verkocht),
          sb.from("voorraad_service").select("*").in("voorraad_motor_id",verkocht),
        ]);
        const klantMotorVan = new Map((klantMotoren||[]).map(km=>[km.source_voorraad_id,km.id]));
        if(vs?.length && klantMotorVan.size){
          const {data:bestaand} = await sb.from("service_beurten").select("motor_id,datum,omschrijving,km").in("motor_id",[...klantMotorVan.values()]);
          const sleutel = (motorId,x)=>`${motorId}|${x.datum}|${x.omschrijving}|${x.km??""}`;
          const al = new Set((bestaand||[]).map(e=>sleutel(e.motor_id,e)));
          const nieuw = vs.filter(x=>klantMotorVan.has(x.voorraad_motor_id)&&!al.has(sleutel(klantMotorVan.get(x.voorraad_motor_id),x)))
            .map(x=>({motor_id:klantMotorVan.get(x.voorraad_motor_id),datum:x.datum,omschrijving:x.omschrijving,km:x.km,voorband_datum:x.voorband_datum||null,achterband_datum:x.achterband_datum||null}));
          if(nieuw.length){
            const {error} = await sb.from("service_beurten").insert(nieuw);
            if(error){ console.error("Service kopiëren mislukt, opruimen overgeslagen:", error); return; }
          }
        }
      }
      // 2. Verwijderen; foto's pas weg als de rij echt weg is
      let weg = [];
      const {data, error} = await sb.from("voorraad").delete().in("id",lijst.map(m=>m.id)).select("id");
      if(!error) weg = (data||[]).map(r=>r.id);
      else for(const m of lijst){ // één rij die niet weg mag (koppeling) blokkeert dan niet de rest
        const {data:d} = await sb.from("voorraad").delete().eq("id",m.id).select("id");
        if(d?.length) weg.push(m.id);
      }
      const urls = lijst.filter(m=>weg.includes(m.id)).flatMap(m=>(m.fotos||[]).filter(Boolean));
      if(urls.length) sb.functions.invoke("cloudinary-delete",{body:{urls}});
    }
    const {data:verlopenProd} = await sb.from("producten").select("id,fotos").lte("fotos_bewaren_tot",TODAY);
    if(verlopenProd?.length){
      const {data:wegProd} = await sb.from("producten").delete().in("id",verlopenProd.map(p=>p.id)).select("id");
      const wegIds = new Set((wegProd||[]).map(r=>r.id));
      const urls = verlopenProd.filter(p=>wegIds.has(p.id)).flatMap(p=>(p.fotos||[]).filter(Boolean));
      if(urls.length) sb.functions.invoke("cloudinary-delete",{body:{urls}});
    }
  };

  // ── Data ophalen bij laden ──────────────────────────────────
  useEffect(()=>{
    preloadLarsson(); // Larsson-opzoektabel vast op de achtergrond inladen
    const laadAlles = async () => {
      try {
        const sb = (await import("../lib/supabase.js")).supabase;
        // Agenda-venster: vanaf 12 maanden terug — oudere afspraken zijn historie
        // (servicegeschiedenis staat los in service_beurten en blijft volledig)
        const jaarTerug = new Date(); jaarTerug.setFullYear(jaarTerug.getFullYear()-1);
        // Verkochte motoren blijven 30 dagen zichtbaar — op basis van verkocht_op,
        // niet van fotos_bewaren_tot (die kan ontbreken bij foto-loze motoren).
        const grens30 = lokaleDatum(new Date(Date.now()-30*86400000));
        // Alles in één ronde tegelijk ophalen (voorheen drie rondes na elkaar).
        // Motoren/km/service: alles in één keer (admin ziet alles) i.p.v. .in(klant_id, …):
        // bij honderden klanten wordt die URL te lang voor de server.
        const [k, v, a, verlopen, pData, vsData, klusData, chassisData, inkoopRes, inkoopStatusRes, inkoopPopulairRes, vInkoopData, prijscheckData, internData, mot, km, svc, inst, vExtrasData, stallingData] = await Promise.all([
          alleRijen(()=>sb.from("klanten").select("*").order("naam").order("id")),
          sb.from("voorraad").select("*").neq("status","verwijderd").or(`verkocht_op.is.null,verkocht_op.gte.${grens30}`).order("created_at",{ascending:false}),
          alleRijen(()=>sb.from("afspraken").select(AFSPRAAK_VELDEN).gte("datum", lokaleDatum(jaarTerug)).order("datum").order("id")),
          sb.from("voorraad").select("id,fotos,verkocht_aan").or(`fotos_bewaren_tot.lte.${TODAY},verkocht_op.lte.${grens30}`),
          sb.from("producten").select("*").order("created_at",{ascending:false}),
          alleRijen(()=>sb.from("voorraad_service").select("*").order("datum",{ascending:false}).order("id")),
          alleRijen(()=>sb.from("klussen").select("*").order("created_at",{ascending:false}).order("id")),
          sb.from("voorraad_chassis").select("voorraad_id,chassis_nummer"), // aparte tabel: alleen admin leesbaar
          sb.from("inkoop_leads").select("*").order("gevonden_op",{ascending:false}).limit(500),
          sb.from("inkoop_radar_status").select("*").maybeSingle(),
          sb.from("inkoop_populair").select("*").order("rang",{ascending:true}),
          sb.from("voorraad_inkoop").select("voorraad_id,inkoopprijs"),   // aparte tabel: alleen admin leesbaar
          sb.from("voorraad_prijscheck").select("*"),                      // laatste Motoroccasion-check per motor
          sb.from("voorraad_intern").select("voorraad_id,opmerking"),      // interne opmerkingen: alleen admin leesbaar
          // Gerichte kolomselecties: historie-tabellen groeien het hardst.
          alleRijen(()=>sb.from("motoren").select("*").not("klant_id","is",null).order("created_at").order("id")),
          alleRijen(()=>sb.from("km_historie").select("motor_id,datum,km").order("datum").order("id")),
          alleRijen(()=>sb.from("service_beurten").select("id,motor_id,datum,omschrijving,km,klant_invoer,interval_gereset,gezien_admin,voorband_datum,achterband_datum").order("datum",{ascending:false}).order("id")),
          sb.from("instellingen").select("gesloten_dagen,openingstijden,opmerking,diensten_tarieven,afspraak_soorten,medewerkers,afspraak_categorieen,inkoop_bewaar_dagen,max_afspraken_per_dag,verkoop_extras,onderhoudslijst,bedrijf").single(),
          alleRijen(()=>sb.from("motor_verkoop_extras").select("motor_id,extras,overig").order("motor_id")), // extra's bij verkoop: alleen admin leesbaar
          alleRijen(()=>sb.from("winterstalling").select("*").order("seizoen").order("id")),
        ]);
        setInkoopLeads(inkoopRes.data||[]);
        setInkoopStatus(inkoopStatusRes.data||null);
        setInkoopPopulair(inkoopPopulairRes.data||[]);
        const chassisMap = Object.fromEntries((chassisData.data||[]).map(c=>[c.voorraad_id,c.chassis_nummer]));
        const vInkoopMap = Object.fromEntries((vInkoopData.data||[]).map(r=>[r.voorraad_id,r.inkoopprijs]));
        const prijscheckMap = Object.fromEntries((prijscheckData.data||[]).map(r=>[r.voorraad_id,r]));
        const internMap = Object.fromEntries((internData.data||[]).map(r=>[r.voorraad_id,r.opmerking]));
        const extrasMap = new Map((vExtrasData.data||[]).map(r=>[r.motor_id,{extras:r.extras||[],overig:r.overig||""}]));
        // Opruimen op de achtergrond — blokkeert het eerste scherm niet
        ruimVerlopenOp(sb, verlopen.data).catch(e=>console.error("Opruimen mislukt:", e));

        // Eén keer groeperen i.p.v. per klant/motor door alle rijen te zoeken
        const motorenPerKlant = groepeer(mot.data||[], "klant_id");
        const kmPerMotor = groepeer(km.data||[], "motor_id");
        const svcPerMotor = groepeer(svc.data||[], "motor_id");
        const vrdSvcPerMotor = groepeer(vsData.data||[], "voorraad_motor_id");
        const verrijkt = (k.data||[]).map(klant=>({
          ...klant,
          motoren: (motorenPerKlant.get(klant.id)||[]).map(m=>{
            const klantSvc = (svcPerMotor.get(m.id)||[]).map(x=>({id:x.id,datum:x.datum,omschrijving:x.omschrijving,km:x.km,klant_invoer:x.klant_invoer,interval_gereset:x.interval_gereset,gezien_admin:x.gezien_admin,voorband_datum:x.voorband_datum,achterband_datum:x.achterband_datum}));
            // Service uit de voorraadtijd (via source_voorraad_id), zonder wat bij verkoop al is gekopieerd
            const vrdSvc = m.source_voorraad_id
              ? (vrdSvcPerMotor.get(m.source_voorraad_id)||[]).filter(x=>!klantSvc.some(ks=>ks.datum===x.datum&&ks.omschrijving===x.omschrijving&&String(ks.km)===String(x.km))).map(x=>({id:x.id,datum:x.datum,omschrijving:x.omschrijving,km:x.km,klant_invoer:false,interval_gereset:false,gezien_admin:true,van_voorraad:true,voorband_datum:x.voorband_datum,achterband_datum:x.achterband_datum}))
              : [];
            return {
              ...m,
              verkoop_extras: extrasMap.get(m.id)||null,
              kmHistory: (kmPerMotor.get(m.id)||[]).map(x=>({datum:x.datum,km:x.km})),
              service: [...klantSvc,...vrdSvc].sort((a,b)=>(b.datum||"").localeCompare(a.datum||"")),
            };
          })
        }));

        setKlanten(verrijkt);
        setKlussen(klusData.data||[]);
        setStalling(stallingData.data||[]);
        setShowroom((v.data||[]).map(m=>({...m, chassis_nummer: chassisMap[m.id]||null,
          inkoopprijs: vInkoopMap[m.id]??null, prijscheck: prijscheckMap[m.id]||null, interne_opmerking: internMap[m.id]||null,
          service: vrdSvcPerMotor.get(m.id)||[]})));
        setProducten(pData.data||[]);
        const voorraadOpId = new Map((v.data||[]).map(m=>[m.id,m]));
        setAfspraken((a.data||[]).map(x=>{
          const isProefrit=x.type==="proefrit";
          const proefritMotor=isProefrit&&x.voorraad_motor_id?voorraadOpId.get(x.voorraad_motor_id):null;
          return{...x,
            interne_opmerking:internVan(x),
            klant:isProefrit?(x.naam||"Proefrit"):x.type==="intern"?(x.naam||"Intern"):x.klanten?.naam||"Onbekend",
            naam:x.naam||"",
            motorLabel:isProefrit&&proefritMotor?`${proefritMotor.merk} ${proefritMotor.model}`:(x.motoren?[x.motoren.merk,x.motoren.model].filter(Boolean).join(" ")||null:null),
          };
        }));

        // Instellingen
        if(inst.data?.bedrijf) zetBedrijf(inst.data.bedrijf);
        if(inst.data?.gesloten_dagen) setGeslotenDagen(inst.data.gesloten_dagen);
        if(inst.data?.openingstijden) setOpeningstijden(inst.data.openingstijden);
        if(inst.data?.opmerking !== undefined) setOpmerking(inst.data.opmerking || "");
        if(inst.data?.diensten_tarieven) setDienstenTarieven(inst.data.diensten_tarieven);
        if(inst.data?.afspraak_soorten?.length) setAfspraakSoorten(inst.data.afspraak_soorten);
        if(inst.data?.medewerkers) setMedewerkers(inst.data.medewerkers);
        if(inst.data?.afspraak_categorieen) setAfspraakCategorieen(inst.data.afspraak_categorieen);
        if(Array.isArray(inst.data?.verkoop_extras)) setVerkoopExtras(inst.data.verkoop_extras);
        if(inst.data?.onderhoudslijst) setOnderhoudSjabloon(geldigSjabloon(inst.data.onderhoudslijst));
        if(inst.data?.inkoop_bewaar_dagen != null) setInkoopBewaarDagen(inst.data.inkoop_bewaar_dagen);
        if(inst.data?.max_afspraken_per_dag != null) setMaxPerDag(inst.data.max_afspraken_per_dag);

      } catch(e) {
        console.error("Laad fout:", e);
      } finally {
        setLaden(false);
      }
    };

    // Maximaal 10 seconden — daarna toch doorgaan
    const timer = setTimeout(()=>setLaden(false), 10000);
    laadAlles().then(()=>clearTimeout(timer));
  },[]);

  // ── Mutaties ───────────────────────────────────────────────
  // Herlaadt de leads + radarstatus uit de database (toont wat de ophaal-job
  // sinds de vorige keer heeft toegevoegd). Haalt zélf geen nieuwe advertenties
  // op — dat doet de GitHub Actions-job.
  const herlaadInkoop = async () => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const [leadsRes, statusRes, populairRes] = await Promise.all([
      sb.from("inkoop_leads").select("*").order("gevonden_op",{ascending:false}).limit(500),
      sb.from("inkoop_radar_status").select("*").maybeSingle(),
      sb.from("inkoop_populair").select("*").order("rang",{ascending:true}),
    ]);
    // Mislukt ophalen (bv. geen netwerk): de bestaande lijst laten staan i.p.v. leeg maken
    if(!leadsRes.error) setInkoopLeads(leadsRes.data||[]);
    if(!statusRes.error) setInkoopStatus(statusRes.data||null);
    if(!populairRes.error) setInkoopPopulair(populairRes.data||[]);
    const fout = leadsRes.error||statusRes.error||populairRes.error;
    if(fout) console.error("Inkoop herladen mislukt:", fout);
  };

  const updateLeadStatus = async (adId, nieuweStatus) => {
    setInkoopLeads(p=>p.map(l=>l.ad_id===adId?{...l,status:nieuweStatus}:l)); // optimistisch
    const sb = (await import("../lib/supabase.js")).supabase;
    const {error} = await sb.from("inkoop_leads").update({status:nieuweStatus}).eq("ad_id",adId);
    if(error) console.error("Lead-status bijwerken mislukt:", error);
  };

  // Populaire modellen (handmatige top-lijst). Nieuwe term krijgt de hoogste
  // rang zodat de volgorde van toevoegen bewaard blijft.
  const addPopulair = async (term) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const rang = inkoopPopulair.reduce((m,p)=>Math.max(m,p.rang),0)+1;
    const {data,error} = await sb.from("inkoop_populair").insert({term,rang}).select().single();
    if(error){ console.error("Populair toevoegen mislukt:", error); return; }
    setInkoopPopulair(p=>[...p,data]);
  };

  const deletePopulair = async (id) => {
    setInkoopPopulair(p=>p.filter(x=>x.id!==id)); // optimistisch
    const sb = (await import("../lib/supabase.js")).supabase;
    const {error} = await sb.from("inkoop_populair").delete().eq("id",id);
    if(error) console.error("Populair verwijderen mislukt:", error);
  };

  const addKlant = async (f) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const {data:klant, error} = await sb.from("klanten").insert({
      naam:f.naam, email:f.email, telefoon:f.telefoon||"",
      adres:f.adres||"", postcode:f.postcode||"", woonplaats:f.woonplaats||"",
      status:"goedgekeurd", // door de beheerder zelf aangemaakt
    }).select().single();
    if(error||!klant) return {fout: /duplicate|unique/i.test(error?.message||"") ? "Er bestaat al een klant met dit e-mailadres." : "Opslaan mislukt: "+(error?.message||"onbekende fout"), klant:null};
    let melding = null;
    let motoren = [];
    if(f.motor){
      const src = f.motor;
      const {data:motor} = await sb.from("motoren").insert({
        klant_id:klant.id, kenteken:src.kenteken||"", merk:src.merk||"",
        model:src.model||"", bouwjaar:parseInt(src.bouwjaar)||0,
        aankoopdatum:src.aankoopdatum||TODAY,
        chassis_nummer:src.chassis_nummer||null,
      }).select().single();
      if(motor){
        const beginKm = naarBedrag(src.km);
        if(beginKm){ await sb.from("km_historie").insert({motor_id:motor.id,km:beginKm,datum:TODAY}); }
        motoren = [{...motor,kmHistory:beginKm?[{datum:TODAY,km:beginKm}]:[],service:[]}];
      } else melding = "Klant opgeslagen, maar de motor niet. Voeg die bij de klant opnieuw toe.";
    }
    // Realtime kan de nieuwe klant al hebben toegevoegd (kanaal admin-klanten)
    setKlanten(p=>p.some(k=>k.id===klant.id) ? p.map(k=>k.id===klant.id?{...k,...klant,motoren}:k) : [...p,{...klant,motoren}]);
    if(melding) alert(melding);
    return {fout:null, klant};
  };

  const updateKlant = async (u) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    await sb.from("klanten").update({
      naam:u.naam, email:(u.email||"").trim().toLowerCase()||null, telefoon:u.telefoon,
      adres:u.adres, postcode:u.postcode, woonplaats:u.woonplaats,
      status:u.status||"goedgekeurd"
    }).eq("id",u.id);
    setKlanten(p=>p.map(k=>k.id===u.id?u:k));
  };

  const keurGoedKlant = async (klantId) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    await sb.from("klanten").update({ status: "goedgekeurd" }).eq("id", klantId);
    setKlanten(p => p.map(k => k.id === klantId ? { ...k, status: "goedgekeurd" } : k));
  };

  const afwijsKlant = async (klant) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    if (klant.user_id) {
      await sb.rpc("delete_auth_user_by_id", { target_user_id: klant.user_id });
    }
    await sb.from("klanten").delete().eq("id", klant.id);
    setKlanten(p => p.filter(k => k.id !== klant.id));
  };

  const archiveerKlant = async (klant) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    await sb.from("klanten").update({ status: "gearchiveerd" }).eq("id", klant.id);
    setKlanten(p => p.map(k => k.id === klant.id ? { ...k, status: "gearchiveerd" } : k));
  };

  const markeerGezienService = async (klantId, motorId, svcId) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    await sb.from("service_beurten").update({ gezien_admin: true }).eq("id", svcId);
    setKlanten(p => p.map(k => k.id !== klantId ? k : {
      ...k,
      motoren: (k.motoren||[]).map(m => m.id !== motorId ? m : {
        ...m,
        service: (m.service||[]).map(sv => sv.id !== svcId ? sv : { ...sv, gezien_admin: true }),
      }),
    }));
  };

  const addMotorAanKlant = async (klantId, f) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const {data:motor} = await sb.from("motoren").insert({
      klant_id:klantId, kenteken:f.kenteken||"", merk:f.merk||"",
      model:f.model||"", bouwjaar:parseInt(f.bouwjaar)||0,
      aankoopdatum:f.aankoopdatum||TODAY,
      chassis_nummer:f.chassis_nummer||null,
      source_voorraad_id:f.source_voorraad_id||null,
    }).select().single();
    if(!motor) return;
    const beginKm = naarBedrag(f.km);
    if(beginKm){ await sb.from("km_historie").insert({motor_id:motor.id,km:beginKm,datum:TODAY}); }
    const nieuwMotor = {...motor,kmHistory:beginKm?[{datum:TODAY,km:beginKm}]:[],service:[]};
    setKlanten(p=>p.map(k=>k.id===klantId?{...k,motoren:[...k.motoren,nieuwMotor]}:k));
  };

  const addService = async (klantId, motorId, f) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    // Zonder km-stand geen interval-reset — anders wordt last_service_km ten onrechte 0
    const kmVal = naarBedrag(f.km) || null;
    const {data:svc, error} = await sb.from("service_beurten").insert({
      motor_id:motorId, datum:f.datum, omschrijving:f.omschrijving, km:kmVal,
      voorband_datum:f.voorband_datum||null, achterband_datum:f.achterband_datum||null,
    }).select().single();
    if(error||!svc){ alert("Service opslaan mislukt: "+(error?.message||"onbekende fout")); return; }
    if(kmVal){
      await Promise.all([
        sb.from("motoren").update({last_service_km:kmVal}).eq("id",motorId),
        sb.from("km_historie").insert({motor_id:motorId, km:kmVal, datum:f.datum}),
      ]);
    }
    setKlanten(p=>p.map(k=>k.id===klantId?{...k,motoren:k.motoren.map(m=>m.id===motorId?{
      ...m,
      service:[svc,...m.service],
      last_service_km: kmVal ?? m.last_service_km,
      kmHistory: kmVal ? [...(m.kmHistory||[]), {datum:f.datum, km:kmVal}] : m.kmHistory
    }:m)}:k));
  };

  const updateMotorInterval = async (motorId, intervalKm) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    await sb.from("motoren").update({ interval_km: intervalKm }).eq("id", motorId);
    setKlanten(p=>p.map(k=>({...k,motoren:k.motoren.map(m=>m.id===motorId?{...m,interval_km:intervalKm}:m)})));
  };

  const updateMotor = async (motorId, f) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const {verkoop_extras, ...velden} = f;
    await sb.from("motoren").update({
      merk:velden.merk, model:velden.model, kenteken:velden.kenteken,
      bouwjaar:parseInt(velden.bouwjaar)||0, aankoopdatum:velden.aankoopdatum||null,
      voorband_maat:velden.voorband_maat||null, achterband_maat:velden.achterband_maat||null,
      voorband_datum:velden.voorband_datum||null, achterband_datum:velden.achterband_datum||null,
      bijzonderheden:velden.bijzonderheden||null, onderdelen_link:velden.onderdelen_link||null,
      chassis_nummer:velden.chassis_nummer||null,
    }).eq("id", motorId);
    // Extra's bij aankoop alleen wegschrijven als ze echt gewijzigd zijn
    const huidig = klanten.flatMap(k=>k.motoren||[]).find(m=>m.id===motorId)?.verkoop_extras||null;
    const zelfde = (a,b)=>JSON.stringify([a?.extras||[],(a?.overig||"").trim()])===JSON.stringify([b?.extras||[],(b?.overig||"").trim()]);
    let nieuweExtras = huidig;
    if(verkoop_extras!==undefined && !zelfde(huidig, verkoop_extras)){
      const {waarde, error} = await bewaarVerkoopExtras(sb, motorId, verkoop_extras);
      if(error) alert("Extra's bij aankoop opslaan mislukt: "+error.message);
      else nieuweExtras = waarde;
    }
    setKlanten(prev => prev.map(k => ({
      ...k,
      motoren: (k.motoren||[]).map(m => m.id===motorId ? {...m,...velden,bouwjaar:parseInt(velden.bouwjaar)||m.bouwjaar,verkoop_extras:nieuweExtras} : m)
    })));
  };

  const updateService = async (klantId, motorId, svcId, f) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const kmVal = naarBedrag(f.km) || null;
    await sb.from("service_beurten").update({
      datum:f.datum, omschrijving:f.omschrijving, km:kmVal,
      voorband_datum:f.voorband_datum||null, achterband_datum:f.achterband_datum||null,
    }).eq("id",svcId);
    if(kmVal) await sb.from("motoren").update({last_service_km:kmVal}).eq("id",motorId);
    setKlanten(p=>p.map(k=>k.id===klantId?{...k,motoren:k.motoren.map(m=>m.id===motorId?{
      ...m,
      service:m.service.map(sv=>sv.id===svcId?{...sv,datum:f.datum,omschrijving:f.omschrijving,km:kmVal,voorband_datum:f.voorband_datum||null,achterband_datum:f.achterband_datum||null}:sv),
      last_service_km:kmVal||m.last_service_km
    }:m)}:k));
  };

  const deleteService = async (klantId, motorId, svcId) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    await sb.from("service_beurten").delete().eq("id",svcId);
    setKlanten(p=>p.map(k=>k.id===klantId?{...k,motoren:k.motoren.map(m=>m.id===motorId?{...m,service:m.service.filter(sv=>sv.id!==svcId)}:m)}:k));
  };

  const deleteKlant = async (klant) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const motorIds = (klant.motoren||[]).map(m=>m.id);
    // Verwijder in volgorde: service → km → motoren → afspraken → klant
    if(motorIds.length>0){
      await Promise.all([
        sb.from("service_beurten").delete().in("motor_id",motorIds),
        sb.from("km_historie").delete().in("motor_id",motorIds),
      ]);
      await sb.from("motoren").delete().in("id",motorIds);
    }
    await sb.from("afspraken").delete().eq("klant_id",klant.id);
    await sb.from("klanten").delete().eq("id",klant.id);
    setKlanten(p=>p.filter(k=>k.id!==klant.id));
    setAfspraken(p=>p.filter(a=>a.klant_id!==klant.id));
  };

  const verwijderCloudinaryFotos = async (fotos) => {
    const urls = (fotos||[]).filter(Boolean);
    if(!urls.length) return;
    const sb = (await import("../lib/supabase.js")).supabase;
    sb.functions.invoke("cloudinary-delete", { body: { urls } });
  };

  // Chassisnummer staat in een aparte, alleen-admin tabel (afgeschermd voor website/klanten)
  const bewaarChassis = async (sb, voorraadId, chassis) => {
    if(chassis) await sb.from("voorraad_chassis").upsert({voorraad_id:voorraadId, chassis_nummer:chassis});
    else await sb.from("voorraad_chassis").delete().eq("voorraad_id",voorraadId);
  };

  // Inkoopprijs ook apart (publiek leesbare voorraad-tabel mag hem niet bevatten)
  const naarInkoop = (v) => { const n=naarBedrag(v); return n!=null&&n>0 ? n : null; };
  const bewaarInkoop = async (sb, voorraadId, inkoopprijs) => {
    if(inkoopprijs!=null) await sb.from("voorraad_inkoop").upsert({voorraad_id:voorraadId, inkoopprijs});
    else await sb.from("voorraad_inkoop").delete().eq("voorraad_id",voorraadId);
  };

  // Interne opmerking ook apart (alleen admin), leeg = verwijderen
  const bewaarIntern = async (sb, voorraadId, opmerking) => {
    if(opmerking) await sb.from("voorraad_intern").upsert({voorraad_id:voorraadId, opmerking});
    else await sb.from("voorraad_intern").delete().eq("voorraad_id",voorraadId);
  };

  // Prijscheck tegen Motoroccasion voor één motor (knop op de voorraadkaart)
  const checkVoorraadPrijs = async (voorraadId) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const {data, error} = await sb.functions.invoke("voorraad-prijscheck", {body:{voorraad_id:voorraadId}});
    if(error){
      // Toon de melding van de functie zelf (bv. "Geen toegang") i.p.v. de generieke fout
      let melding = error.message||"Prijscheck mislukt";
      try{ const b = await error.context?.json?.(); if(b?.fout) melding = b.fout; }catch{}
      throw new Error(melding);
    }
    const r = (data?.resultaten||[])[0];
    if(!r) throw new Error("Motor niet gevonden (al verkocht?)");
    const {voorraad_id, gecontroleerd_op, status, mo_model, mo_url, concurrenten, zelfde_bouwjaar, toelichting} = r;
    setShowroom(p=>p.map(m=>m.id===voorraadId?{...m, prijscheck:{voorraad_id, gecontroleerd_op, status, mo_model, mo_url, concurrenten, zelfde_bouwjaar, toelichting}}:m));
  };

  const addVoorraadMotor = async (f) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const {data:v, error:insertFout} = await sb.from("voorraad").insert({
      kenteken:f.kenteken, merk:f.merk, model:f.model||"",
      bouwjaar:parseInt(f.bouwjaar)||0, km:naarKm(naarBedrag(f.km)||0, f.km_eenheid), km_eenheid:f.km_eenheid==="mijl"?"mijl":"km",
      prijs:naarBedrag(f.prijs)||0, datum_in:f.datum_in||TODAY,
      fotos:f.fotos||[], voorband_datum:f.voorband_datum||null, achterband_datum:f.achterband_datum||null,
      voorband_maat:f.voorband_maat||null, achterband_maat:f.achterband_maat||null,
      onderdelen_link:f.onderdelen_link||null,
      kleur:f.kleur||null, carrosserietype:f.carrosserietype||null, uitvoering:f.uitvoering||null,
      uitrusting:Array.isArray(f.uitrusting)?f.uitrusting:[], beschrijving:f.beschrijving||null,
      extras_niet_aanbieden:Array.isArray(f.extras_niet_aanbieden)?f.extras_niet_aanbieden:[],
      status: f.op_website===false ? "niet_beschikbaar" : "beschikbaar",
    }).select().single();
    if(insertFout||!v){
      // Niet opgeslagen: de al geüploade foto's weer opruimen
      if((f.fotos||[]).length) verwijderCloudinaryFotos(f.fotos);
      alert("Motor opslaan mislukt: "+(insertFout?.message||"onbekende fout"));
      return;
    }
    {
      if(f.chassis_nummer) await bewaarChassis(sb, v.id, f.chassis_nummer);
      const inkoopprijs = naarInkoop(f.inkoopprijs);
      if(inkoopprijs!=null) await bewaarInkoop(sb, v.id, inkoopprijs);
      const interne_opmerking = (f.interne_opmerking||"").trim() || null;
      if(interne_opmerking) await bewaarIntern(sb, v.id, interne_opmerking);
      setShowroom(p=>[{...v, chassis_nummer:f.chassis_nummer||null, inkoopprijs, prijscheck:null, interne_opmerking},...p]);
    }
  };

  const updateVoorraadMotor = async (id, f, behoudeFotos, nieuweUrls, verwijderdeUrls) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const huidig = showroom.find(m=>m.id===id);
    // Eén keer uitrekenen: dezelfde waarden voor de database, de staat en de vergelijking.
    const waarden = {
      merk:f.merk, model:f.model||"", bouwjaar:parseInt(f.bouwjaar)||0,
      km:naarKm(naarBedrag(f.km)||0, f.km_eenheid), km_eenheid:f.km_eenheid==="mijl"?"mijl":"km",
      prijs:naarBedrag(f.prijs)||0, datum_in:f.datum_in,
      onderdelen_link:f.onderdelen_link||null,
      voorband_datum:f.voorband_datum||null, achterband_datum:f.achterband_datum||null,
      voorband_maat:f.voorband_maat||null, achterband_maat:f.achterband_maat||null,
      kleur:f.kleur||null, carrosserietype:f.carrosserietype||null, uitvoering:f.uitvoering||null,
      uitrusting:Array.isArray(f.uitrusting)?f.uitrusting:[], beschrijving:f.beschrijving||null,
      extras_niet_aanbieden:Array.isArray(f.extras_niet_aanbieden)?f.extras_niet_aanbieden:[],
      fotos:[...behoudeFotos, ...nieuweUrls],
    };
    // Inkoopprijs alleen wegschrijven als hij echt gewijzigd is. Onleesbare invoer
    // (bv. een typfout) of een niet geladen waarde wist nooit de opgeslagen prijs.
    const oudeInkoop = huidig?.inkoopprijs ?? null;
    const inkoopInvoer = String(f.inkoopprijs ?? "").trim();
    const gelezenInkoop = naarInkoop(inkoopInvoer);
    const inkoopprijs = inkoopInvoer && gelezenInkoop==null ? oudeInkoop : gelezenInkoop;
    // Andere merk/model/bouwjaar/km: de vorige prijscheck klopt niet meer — ook
    // als die pas ná het laden van de app is gemaakt (bv. door de maandagcheck).
    const checkVerouderd = !huidig || ["merk","model","bouwjaar","km"].some(k=>String(huidig[k]??"")!==String(waarden[k]));
    const interne_opmerking = (f.interne_opmerking||"").trim() || null;
    // Eerst de motor zelf: lukt dat niet, dan niets anders wijzigen en geen foto's weggooien
    const {error:updateFout} = await sb.from("voorraad").update(waarden).eq("id",id);
    if(updateFout){
      if(nieuweUrls.length) verwijderCloudinaryFotos(nieuweUrls);
      alert("Wijzigingen opslaan mislukt: "+updateFout.message);
      return;
    }
    await Promise.all([
      bewaarChassis(sb, id, f.chassis_nummer||null),
      inkoopprijs!==oudeInkoop ? bewaarInkoop(sb, id, inkoopprijs) : null,
      interne_opmerking!==(huidig?.interne_opmerking??null) ? bewaarIntern(sb, id, interne_opmerking) : null,
      checkVerouderd ? sb.from("voorraad_prijscheck").delete().eq("voorraad_id",id) : null,
    ]);
    setShowroom(p=>p.map(m=>m.id===id?{
      ...m, ...waarden, chassis_nummer:f.chassis_nummer||null, inkoopprijs, interne_opmerking,
      prijscheck:checkVerouderd?null:m.prijscheck,
    }:m));
    if(verwijderdeUrls.length>0) verwijderCloudinaryFotos(verwijderdeUrls);
  };

  // Extra's die de koper erbij nam (tabel motor_verkoop_extras, alleen admin). Niets gekozen
  // en geen "overig": de regel weghalen. Geeft {waarde, error}.
  const bewaarVerkoopExtras = async (sb, motorId, ve) => {
    const extras = Array.isArray(ve?.extras) ? ve.extras : [];
    const overig = (ve?.overig||"").trim();
    if(!extras.length && !overig){
      const {error} = await sb.from("motor_verkoop_extras").delete().eq("motor_id",motorId);
      return {waarde:null, error};
    }
    const {error} = await sb.from("motor_verkoop_extras").upsert({motor_id:motorId, extras, overig:overig||null, bijgewerkt_op:new Date().toISOString()});
    return {waarde:{extras, overig}, error};
  };

  const verkoop = async (motor, klantId, gekozenExtras=null) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    if(!klantId) return null;
    const bewarenStr = plusDagen(TODAY,30);
    const {error:verkoopFout} = await sb.from("voorraad").update({
      verkocht_op:TODAY, verkocht_aan:klantId, status:"verkocht",
      fotos_bewaren_tot:(motor.fotos||[]).length>0 ? bewarenStr : null,
    }).eq("id",motor.id);
    if(verkoopFout){ alert("Verkoop opslaan mislukt: "+verkoopFout.message+". Er is niets gewijzigd."); return null; }
    const {data:nieuwMotor, error:motorFout} = await sb.from("motoren").insert({
      klant_id:klantId,kenteken:motor.kenteken,merk:motor.merk,
      model:motor.model||"",bouwjaar:motor.bouwjaar||0,aankoopdatum:TODAY,
      chassis_nummer:motor.chassis_nummer||null, // koper mag het chassisnummer van zijn eigen motor zien
      source_voorraad_id:motor.id,
    }).select().single();
    if(motorFout) alert("Motor is als verkocht gemarkeerd, maar kon niet aan de klant worden gekoppeld: "+motorFout.message+". Voeg hem bij de klant handmatig toe.");
    let opgeslagenExtras = null;
    if(nieuwMotor && (gekozenExtras?.extras?.length || gekozenExtras?.overig)){
      const {waarde, error:extrasFout} = await bewaarVerkoopExtras(sb, nieuwMotor.id, gekozenExtras);
      if(extrasFout) alert("De motor is verkocht, maar de extra's zijn niet opgeslagen: "+extrasFout.message+". Vul ze in bij de klant via Wijzigen.");
      else opgeslagenExtras = waarde;
    }
    if(nieuwMotor){
      // Kopieer voorraad servicehistorie naar klant motor
      const {data:vs} = await sb.from("voorraad_service").select("*").eq("voorraad_motor_id",motor.id);
      let overgedragenSvc = [];
      if(vs?.length){
        const recs = vs.map(s=>({motor_id:nieuwMotor.id,datum:s.datum,omschrijving:s.omschrijving,km:s.km,voorband_datum:s.voorband_datum,achterband_datum:s.achterband_datum}));
        const {data:inserted} = await sb.from("service_beurten").insert(recs).select();
        overgedragenSvc = inserted||[];
      }
      setKlanten(p=>p.map(k=>k.id===klantId?{...k,motoren:[...k.motoren,{...nieuwMotor,verkoop_extras:opgeslagenExtras,kmHistory:[],service:overgedragenSvc}]}:k));
    }
    setShowroom(p=>p.map(m=>m.id===motor.id?{...m,verkocht_op:TODAY,verkocht_aan:klantId,status:"verkocht",fotos_bewaren_tot:bewarenStr}:m));
    // Foto's worden na 30 dagen verwijderd via fotos_bewaren_tot — NIET direct
    return nieuwMotor||null; // klant-motor teruggeven zodat de verkoop-workflow er afspraken op kan plannen
  };

  // Servicebeurten van een klantmotor naar de voorraad kopiëren (inruil / terugkopen), zodat
  // ze niet verdwijnen als de klantmotor wordt verwijderd (service_beurten gaan dan mee weg).
  // Wat er al staat (bv. van vóór de verkoop) wordt niet dubbel gekopieerd.
  const kopieerServiceNaarVoorraad = async (sb, motorId, voorraadId) => {
    const [{data:svc, error:e1}, {data:al, error:e2}] = await Promise.all([
      sb.from("service_beurten").select("datum,omschrijving,km,voorband_datum,achterband_datum").eq("motor_id",motorId),
      sb.from("voorraad_service").select("datum,omschrijving,km").eq("voorraad_motor_id",voorraadId),
    ]);
    if(e1||e2) return {fout:e1||e2, rijen:[]};
    const sleutel = x=>`${x.datum}|${x.omschrijving}|${x.km??""}`;
    const bestaand = new Set((al||[]).map(sleutel));
    const nieuw = (svc||[]).filter(x=>!bestaand.has(sleutel(x))).map(x=>({voorraad_motor_id:voorraadId,datum:x.datum,omschrijving:x.omschrijving,km:x.km,voorband_datum:x.voorband_datum||null,achterband_datum:x.achterband_datum||null}));
    if(!nieuw.length) return {fout:null, rijen:[]};
    const {data, error} = await sb.from("voorraad_service").insert(nieuw).select();
    return {fout:error, rijen:data||[]};
  };

  const terugkopenMotor = async (motor) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    // De klantmotor die bij deze verkoop is aangemaakt (niet zoeken op kenteken: dat kan leeg of gewijzigd zijn)
    const {data:recs} = motor.verkocht_aan
      ? await sb.from("motoren").select("id").eq("source_voorraad_id",motor.id).eq("klant_id",motor.verkocht_aan)
      : {data:[]};
    const rid = recs?.[0]?.id || null;
    let extraSvc = [];
    if(rid){
      const {fout, rijen} = await kopieerServiceNaarVoorraad(sb, rid, motor.id);
      if(fout){ alert("Terugkopen gestopt: servicehistorie kon niet worden overgezet. Probeer het opnieuw."); return; }
      extraSvc = rijen;
    }
    const {error} = await sb.from("voorraad").update({
      verkocht_op:null, verkocht_aan:null, fotos_bewaren_tot:null, status:"beschikbaar",
    }).eq("id",motor.id);
    if(error){ alert("Terugkopen mislukt: "+error.message); return; }
    if(rid){
      const {error:delErr} = await sb.from("motoren").delete().eq("id",rid);
      if(delErr) console.error("Klantmotor verwijderen mislukt:", delErr);
      else setKlanten(prev=>prev.map(k=>k.id===motor.verkocht_aan?{...k,motoren:k.motoren.filter(m=>m.id!==rid)}:k));
    }
    setShowroom(p=>p.map(m=>m.id===motor.id?{...m,verkocht_op:null,verkocht_aan:null,fotos_bewaren_tot:null,status:"beschikbaar",service:[...extraSvc,...(m.service||[])]}:m));
  };

  const inruilMotorVanKlant = async (klantId, motor) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const latestKm = (motor.kmHistory||[]).reduce((max,k)=>Math.max(max,Number(k.km)||0),0);
    const {data:v, error} = await sb.from("voorraad").insert({
      kenteken: motor.kenteken||"", merk: motor.merk||"", model: motor.model||"",
      bouwjaar: motor.bouwjaar||0, km: latestKm, km_eenheid: "km", prijs: 0,
      datum_in: TODAY, fotos: [], status: "niet_beschikbaar",
      voorband_datum: motor.voorband_datum||null, achterband_datum: motor.achterband_datum||null,
      voorband_maat: motor.voorband_maat||null, achterband_maat: motor.achterband_maat||null,
    }).select().single();
    // Mislukt: de klantmotor NIET verwijderen, anders is hij nergens meer
    if(error||!v){ alert("Inruilen mislukt: "+(error?.message||"onbekende fout")+". Er is niets gewijzigd."); return; }
    if(motor.chassis_nummer) await bewaarChassis(sb, v.id, motor.chassis_nummer);
    const {fout, rijen} = await kopieerServiceNaarVoorraad(sb, motor.id, v.id);
    setShowroom(p=>[{...v, chassis_nummer:motor.chassis_nummer||null, service:rijen},...p]);
    if(fout){ alert("De motor staat in de voorraad, maar de servicehistorie kon niet worden overgezet. De klantmotor is daarom bewaard; verwijder hem later zelf."); return; }
    const {error:delErr} = await sb.from("motoren").delete().eq("id",motor.id);
    if(delErr){ console.error("Klantmotor verwijderen mislukt:", delErr); return; }
    setKlanten(prev=>prev.map(k=>k.id===klantId?{...k,motoren:(k.motoren||[]).filter(m=>m.id!==motor.id)}:k));
  };

  const deleteMotorVanKlant = async (klantId, motor) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    await sb.from("motoren").delete().eq("id", motor.id);
    setKlanten(prev=>prev.map(k=>k.id===klantId?{...k,motoren:(k.motoren||[]).filter(m=>m.id!==motor.id)}:k));
  };

  const deleteVoorraadMotor = async (motor) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const datum = plusDagen(TODAY,30);
    await sb.from("voorraad").update({status:"verwijderd",fotos_bewaren_tot:datum}).eq("id",motor.id);
    setShowroom(p=>p.filter(m=>m.id!==motor.id));
  };

  const addProduct = async (f) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const { data } = await sb.from("producten").insert({
      naam: f.naam, omschrijving: f.omschrijving||null, prijs: f.prijs?naarBedrag(f.prijs):null,
      fotos: f.fotos||[], categorie: f.categorie, actief: true,
    }).select().single();
    if (data) setProducten(p => [data, ...p]);
  };

  const updateProduct = async (id, f) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const { data } = await sb.from("producten").update({
      naam: f.naam, omschrijving: f.omschrijving||null, prijs: f.prijs?naarBedrag(f.prijs):null,
      fotos: f.fotos||[], actief: f.actief !== false,
    }).eq("id", id).select().single();
    if (data) setProducten(p => p.map(x => x.id === id ? data : x));
  };

  const deleteProduct = async (prod) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const datum = plusDagen(TODAY,30);
    await sb.from("producten").update({actief:false, fotos_bewaren_tot:datum}).eq("id",prod.id);
    setProducten(p=>p.map(x=>x.id===prod.id?{...x,actief:false,fotos_bewaren_tot:datum}:x));
  };

  const verkochProduct = async (prod) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const datum = plusDagen(TODAY,30);
    await sb.from("producten").update({verkocht_op:TODAY, fotos_bewaren_tot:datum}).eq("id",prod.id);
    setProducten(p=>p.map(x=>x.id===prod.id?{...x,verkocht_op:TODAY,fotos_bewaren_tot:datum}:x));
  };

  const toggleVoorraadStatus = async (motorId, nieuweStatus) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    await sb.from("voorraad").update({status:nieuweStatus}).eq("id",motorId);
    setShowroom(p=>p.map(m=>m.id===motorId?{...m,status:nieuweStatus}:m));
  };

  const addAfspraak = async (f) => {
    const sb = (await import("../lib/supabase.js")).supabase;

    let klantId = f.klant_id || null;
    let klantNaam = f.klant || "";

    // Nieuwe klant aanmaken als requested
    if(f.nieuweKlant){
      const {data:nieuweK} = await sb.from("klanten").insert({
        naam: f.nieuweKlant.naam,
        email: (f.nieuweKlant.email||"").trim().toLowerCase()||null,
        telefoon: f.nieuweKlant.telefoon||"",
        adres: f.nieuweKlant.adres||"",
        postcode: f.nieuweKlant.postcode||"",
        woonplaats: f.nieuweKlant.woonplaats||"",
      }).select().single();
      if(nieuweK){
        klantId = nieuweK.id;
        klantNaam = nieuweK.naam;
        setKlanten(p=>[...p,{...nieuweK,motoren:[]}]);
      }
    } else if(!klantId && f.klant && f.type!=="proefrit"){
      const k = klanten.find(k=>k.naam===f.klant);
      klantId = k?.id||null;
    }

    const aantal = f.herhalen ? Math.max(1,Math.min(52,parseInt(f.herhaalAantal)||1)) : 1;
    const herhaalGroepId = aantal>1 ? crypto.randomUUID() : null;
    // Datum-string als UTC parsen én als UTC optellen — voorkomt dag-verschuiving in lokale tijdzone
    const basisDatum = new Date(f.datum);
    const nieuweRijen = [];

    const DAGMAP_AA=["zo","ma","di","wo","do","vr","za"];
    for(let i=0;i<aantal;i++){
      const d = new Date(basisDatum);
      d.setUTCDate(d.getUTCDate()+i*7);
      const datumStr = d.toISOString().split("T")[0];
      // Herhalingen (na de eerste) niet op gesloten dagen plannen
      if(i>0){
        const dagGesloten = geslotenDagen.includes(datumStr) || (openingstijden && openingstijden[DAGMAP_AA[d.getUTCDay()]]?.gesloten===true);
        if(dagGesloten) continue;
      }
      const {data:afs, error:afsErr} = await sb.from("afspraken").insert({
        klant_id: klantId,
        datum: datumStr,
        tijd: f.tijd,
        duur: parseInt(f.duur)||1,
        // Intern: de beschrijving staat in naam (titel in de agenda); is er een klant gekozen,
        // dan is die de titel en gaat de beschrijving mee in de opmerking (ging eerder verloren)
        opmerking: f.type==="intern"
          ? [f.naam&&f.naam!=="Intern"&&f.naam!==f.klant?f.naam:null, f.omschrijving].filter(Boolean).join(" — ")
          : (f.omschrijving||""),
        status: "gepland",
        type: f.type||"service",
        naam: f.type==="proefrit"?(f.naam||""):f.type==="intern"?(f.klant||"Intern"):null,
        telefoon: f.telefoon||null,
        email: f.email||null,
        soort: f.soort||null,
        voorraad_motor_id: f.type==="proefrit"?(f.voorraad_motor_id||null):(f.type==="intern"?(f.motor||null):null),
        motor_id: f.type==="intern" ? (f.motor_id||null) : (f.type==="service" ? (f.motor||null) : null),
        klus_id: f.klus_id||null,
        fase_naam: f.fase_naam||null,
        categorie: f.categorie||null,
        medewerker_namen: f.medewerker_namen||[],
        herhaal_groep_id: herhaalGroepId,
      }).select().single();
      if(afsErr){ console.error("Afspraak opslaan mislukt:", afsErr); alert("Kon afspraak niet opslaan: " + afsErr.message); break; }
      if(afs) nieuweRijen.push(afs);
    }

    if(nieuweRijen.length){
      const motor = f.type==="proefrit"&&f.voorraad_motor_id ? showroom.find(m=>m.id===f.voorraad_motor_id) : null;
      const motorLabel = motor ? `${motor.merk} ${motor.model}` : null;
      const displayKlant = f.type==="proefrit" ? (f.naam||"Proefrit") : (klantNaam||f.klant||"");
      // Realtime (kanaal admin-afspraken) kan een deel al hebben toegevoegd: die vervangen, niet verdubbelen
      const nieuweIds = new Set(nieuweRijen.map(r=>r.id));
      setAfspraken(p=>[...p.filter(a=>!nieuweIds.has(a.id)),...nieuweRijen.map(afs=>({...afs,klant:displayKlant,naam:afs.naam,omschrijving:f.omschrijving,motorLabel}))]);
      if(f.type==="proefrit"&&f.voorraad_motor_id){
        await sb.from("voorraad").update({status:"gereserveerd"}).eq("id",f.voorraad_motor_id);
        setShowroom(p=>p.map(m=>m.id===f.voorraad_motor_id?{...m,status:"gereserveerd"}:m));
      }
    }
  };

  const editAfspraak = async (f) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    // Alleen een aanvraag met tijd wordt "gepland" — afgewerkt/geannuleerd blijft zoals het was
    const nieuweStatus = f.status === "aangevraagd" && f.tijd ? "gepland" : (f.status || "gepland");
    const wordtBevestigd = f.status === "aangevraagd" && nieuweStatus === "gepland";
    // Klant-dropdown wijzigt de naam — koppel ook de klant_id, anders staat de afspraak na herladen weer op de oude klant
    const nieuweKlantId = (f.type!=="proefrit" && f.type!=="intern" && f.klant)
      ? (klanten.find(kk=>kk.naam===f.klant)?.id ?? f.klant_id ?? null)
      : (f.klant_id ?? null);
    const { error } = await sb.from("afspraken").update({
      datum:f.datum, tijd:f.tijd||null, duur:parseInt(f.duur)||1,
      opmerking:f.omschrijving||f.opmerking||"", status:nieuweStatus,
      soort:f.soort||null, naam:f.naam||null, voorraad_motor_id:f.voorraad_motor_id||null,
      klant_id:nieuweKlantId,
      medewerker_namen:f.medewerker_namen||[], categorie:f.categorie||null,
      ...(wordtBevestigd ? { melding_gezien: false } : {}),
    }).eq("id",f.id);
    if(error){ alert("Wijzigen mislukt: "+error.message); return; }
    setAfspraken(p=>p.map(a=>a.id===f.id?{...a,...f,klant_id:nieuweKlantId,opmerking:f.omschrijving||f.opmerking||"",status:nieuweStatus}:a));
  };

  const afwerkAfspraak = async (f) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    // Interne opmerking apart (alleen beheerder), daarna de status
    const opm = (f.interne_opmerking||"").trim();
    await (opm
      ? sb.from("afspraken_intern").upsert({ afspraak_id: f.afspraakId, opmerking: opm })
      : sb.from("afspraken_intern").delete().eq("afspraak_id", f.afspraakId));
    const { data: updatedAfs, error: afwerkFout } = await sb.from("afspraken").update({
      status: "afgewerkt",
    }).eq("id", f.afspraakId).select(AFSPRAAK_VELDEN).single();
    if(afwerkFout){ alert("Afwerken mislukt: "+afwerkFout.message); return; }
    if(updatedAfs) setAfspraken(p => p.map(a => a.id===f.afspraakId ? {...updatedAfs, interne_opmerking: internVan(updatedAfs), klant: klantLabel(updatedAfs), naam: updatedAfs.naam||"", motorLabel: updatedAfs.motoren?[updatedAfs.motoren.merk,updatedAfs.motoren.model].filter(Boolean).join(" ")||null:(a.motorLabel||null)} : a));

    // Service registreren bij klant motor
    if(f.motorId){
      const svcData = {
        motor_id: f.motorId,
        datum: f.datum,
        omschrijving: f.omschrijving,
        km: naarBedrag(f.km) || null,
        voorband_datum: f.voorband_datum||null,
        achterband_datum: f.achterband_datum||null,
      };
      const { data: svc, error: svcFout } = await sb.from("service_beurten").insert(svcData).select().single();
      if(svcFout) alert("Afspraak is afgewerkt, maar de servicebeurt kon niet worden opgeslagen: "+svcFout.message+". Voeg hem bij de klant handmatig toe.");
      if(svc){
        // Net als "Service toevoegen": km-stand en interval bijwerken
        const kmVal = svcData.km;
        if(kmVal){
          await Promise.all([
            sb.from("motoren").update({last_service_km:kmVal}).eq("id",f.motorId),
            sb.from("km_historie").insert({motor_id:f.motorId, km:kmVal, datum:f.datum}),
          ]);
        }
        setKlanten(prev => prev.map(k => ({
          ...k,
          motoren: (k.motoren||[]).map(m => {
            if(m.id !== f.motorId) return m;
            const updated = {...m, service:[svc,...(m.service||[])]}; // nieuwste eerst, zoals bij laden
            if(kmVal){ updated.last_service_km = kmVal; updated.kmHistory = [...(m.kmHistory||[]), {datum:f.datum, km:kmVal}]; }
            if(f.voorband_datum) updated.voorband_datum = f.voorband_datum;
            if(f.achterband_datum) updated.achterband_datum = f.achterband_datum;
            return updated;
          })
        })));
        if(f.voorband_datum||f.achterband_datum){
          const upd = {};
          if(f.voorband_datum) upd.voorband_datum = f.voorband_datum;
          if(f.achterband_datum) upd.achterband_datum = f.achterband_datum;
          await sb.from("motoren").update(upd).eq("id", f.motorId);
        }
      }
    }

    // Service registreren bij voorraad motor
    if(f.voorraadMotorId){
      const svcData = {
        voorraad_motor_id: f.voorraadMotorId,
        datum: f.datum,
        omschrijving: f.omschrijving,
        km: naarBedrag(f.km) || null,
        voorband_datum: f.voorband_datum||null,
        achterband_datum: f.achterband_datum||null,
      };
      const { data: svc, error: svcFout } = await sb.from("voorraad_service").insert(svcData).select().single();
      if(svcFout) alert("Afspraak is afgewerkt, maar de servicebeurt kon niet worden opgeslagen: "+svcFout.message);
      if(svc){
        setShowroom(p=>p.map(m=>m.id===f.voorraadMotorId?{...m,service:[svc,...(m.service||[])]}:m));
        // Als de voorraad motor is verkocht, ook zichtbaar maken bij de gekoppelde klant motor
        const svcEntry={id:svc.id,datum:svc.datum,omschrijving:svc.omschrijving,km:svc.km,klant_invoer:false,interval_gereset:false,gezien_admin:true,van_voorraad:true,voorband_datum:svc.voorband_datum,achterband_datum:svc.achterband_datum};
        setKlanten(prev=>prev.map(k=>({...k,motoren:(k.motoren||[]).map(m=>m.source_voorraad_id===f.voorraadMotorId?{...m,service:[svcEntry,...(m.service||[])]}:m)})));
        if(f.voorband_datum||f.achterband_datum){
          const upd = {};
          if(f.voorband_datum) upd.voorband_datum = f.voorband_datum;
          if(f.achterband_datum) upd.achterband_datum = f.achterband_datum;
          await sb.from("voorraad").update(upd).eq("id", f.voorraadMotorId);
          setShowroom(p=>p.map(m=>m.id===f.voorraadMotorId?{...m,...upd}:m));
        }
      }
    }
  };

  const addKlus = async (motorRef, titel, geschatteUren, faseNamen) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const fases = (faseNamen||[]).filter(n=>n.trim()).map(naam=>({naam:naam.trim(),status:"bezig",klant_akkoord_op:null,notitie:null}));
    const { data: klus } = await sb.from("klussen").insert({
      voorraad_motor_id: motorRef.voorraad_motor_id||null,
      motor_id: motorRef.motor_id||null,
      titel,
      geschatte_uren: geschatteUren ? parseInt(geschatteUren) : null,
      fases,
    }).select().single();
    if(klus) setKlussen(p=>[klus,...p]);
    return klus;
  };

  const rondKlusAf = async (klusId) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const klus = klussen.find(k=>k.id===klusId);
    await sb.from("klussen").update({status:"afgerond"}).eq("id",klusId);
    setKlussen(p=>p.map(k=>k.id===klusId?{...k,status:"afgerond"}:k));
    // Nog geplande sessies van deze klus zijn nu ook gedaan → niet als openstaand laten staan
    await sb.from("afspraken").update({status:"afgewerkt"}).eq("klus_id",klusId).eq("status","gepland");
    setAfspraken(p=>p.map(a=>a.klus_id===klusId&&a.status==="gepland"?{...a,status:"afgewerkt"}:a));
    if(!klus) return;
    // Afgeronde klus als servicebeurt vastleggen in de historie van de motor
    const oms = klus.titel;
    if(klus.voorraad_motor_id){
      const {data:svc} = await sb.from("voorraad_service").insert({voorraad_motor_id:klus.voorraad_motor_id, datum:TODAY, omschrijving:oms}).select().single();
      if(svc) setShowroom(p=>p.map(m=>m.id===klus.voorraad_motor_id?{...m,service:[...(m.service||[]),svc]}:m));
      // Al verkocht aan een klant? Dan ook op de klant-motor registreren
      const {data:km} = await sb.from("motoren").select("id,klant_id").eq("source_voorraad_id",klus.voorraad_motor_id).maybeSingle();
      if(km){
        const {data:kb} = await sb.from("service_beurten").insert({motor_id:km.id, datum:TODAY, omschrijving:oms}).select().single();
        if(kb) setKlanten(prev=>prev.map(k=>k.id===km.klant_id?{...k,motoren:(k.motoren||[]).map(m=>m.id===km.id?{...m,service:[{id:kb.id,datum:kb.datum,omschrijving:kb.omschrijving,km:kb.km,klant_invoer:false,interval_gereset:false,gezien_admin:false},...(m.service||[])]}:m)}:k));
      }
    } else if(klus.motor_id){
      const {data:kb} = await sb.from("service_beurten").insert({motor_id:klus.motor_id, datum:TODAY, omschrijving:oms}).select().single();
      if(kb) setKlanten(prev=>prev.map(k=>({...k,motoren:(k.motoren||[]).map(m=>m.id===klus.motor_id?{...m,service:[{id:kb.id,datum:kb.datum,omschrijving:kb.omschrijving,km:kb.km,klant_invoer:false,interval_gereset:false,gezien_admin:false},...(m.service||[])]}:m)})));
    }
  };

  const heropenKlus = async (klusId) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    await sb.from("klussen").update({status:"open"}).eq("id",klusId);
    setKlussen(p=>p.map(k=>k.id===klusId?{...k,status:"open"}:k));
  };

  const verwijderKlus = async (klusId) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    await sb.from("klussen").delete().eq("id",klusId);
    setKlussen(p=>p.filter(k=>k.id!==klusId));
  };

  const voegFaseToe = async (klusId, naam) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const klus = klussen.find(k=>k.id===klusId);
    if(!klus) return;
    const nieuweFases = [...(klus.fases||[]), {naam,status:"bezig",klant_akkoord_op:null,notitie:null}];
    await sb.from("klussen").update({fases:nieuweFases}).eq("id",klusId);
    setKlussen(p=>p.map(k=>k.id===klusId?{...k,fases:nieuweFases}:k));
  };

  const hernoemFase = async (klusId, oudeNaam, nieuweNaam) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const klus = klussen.find(k=>k.id===klusId);
    if(!klus||oudeNaam===nieuweNaam) return;
    const nieuweFases = (klus.fases||[]).map(f=>f.naam===oudeNaam?{...f,naam:nieuweNaam}:f);
    await sb.from("klussen").update({fases:nieuweFases}).eq("id",klusId);
    await sb.from("afspraken").update({fase_naam:nieuweNaam}).eq("klus_id",klusId).eq("fase_naam",oudeNaam);
    setKlussen(p=>p.map(k=>k.id===klusId?{...k,fases:nieuweFases}:k));
    setAfspraken(p=>p.map(a=>a.klus_id===klusId&&a.fase_naam===oudeNaam?{...a,fase_naam:nieuweNaam}:a));
  };

  const verwijderFase = async (klusId, naam) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const klus = klussen.find(k=>k.id===klusId);
    if(!klus) return;
    const nieuweFases = (klus.fases||[]).filter(f=>f.naam!==naam);
    await sb.from("klussen").update({fases:nieuweFases}).eq("id",klusId);
    setKlussen(p=>p.map(k=>k.id===klusId?{...k,fases:nieuweFases}:k));
  };

  const rondFaseAf = async (klusId, naam, notitie) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const klus = klussen.find(k=>k.id===klusId);
    if(!klus) return;
    const vandaag = lokaleDatum();
    const nieuweFases = (klus.fases||[]).map(f=>f.naam===naam?{...f,status:"klaar",klant_akkoord_op:vandaag,notitie:notitie||null}:f);
    await sb.from("klussen").update({fases:nieuweFases}).eq("id",klusId);
    setKlussen(p=>p.map(k=>k.id===klusId?{...k,fases:nieuweFases}:k));
  };

  const heropenFase = async (klusId, naam) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const klus = klussen.find(k=>k.id===klusId);
    if(!klus) return;
    const nieuweFases = (klus.fases||[]).map(f=>f.naam===naam?{...f,status:"bezig"}:f);
    await sb.from("klussen").update({fases:nieuweFases}).eq("id",klusId);
    setKlussen(p=>p.map(k=>k.id===klusId?{...k,fases:nieuweFases}:k));
  };

  const deleteAfspraak = async (id) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const afs = afspraken.find(a=>a.id===id);
    await sb.from("afspraken").delete().eq("id",id);
    setAfspraken(p=>p.filter(a=>a.id!==id));
    if(afs?.type==="proefrit"&&afs?.voorraad_motor_id){
      const motor = showroom.find(m=>m.id===afs.voorraad_motor_id);
      if(motor?.status==="gereserveerd"){
        await sb.from("voorraad").update({status:"beschikbaar"}).eq("id",afs.voorraad_motor_id);
        setShowroom(p=>p.map(m=>m.id===afs.voorraad_motor_id?{...m,status:"beschikbaar"}:m));
      }
    }
  };

  const deleteAfspraakReeks = async (afspraak) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    await sb.from("afspraken").delete().eq("herhaal_groep_id",afspraak.herhaal_groep_id).gte("datum",afspraak.datum);
    setAfspraken(p=>p.filter(a=>!(a.herhaal_groep_id===afspraak.herhaal_groep_id&&a.datum>=afspraak.datum)));
  };

  // Gesloten dagen: lees-wijzig-schrijf op de actuele lijst in de database. Een periode gaat
  // in één keer (voorheen per dag tegelijk: die overschreven elkaar en dagen vielen weg).
  const wijzigGeslotenDagen = async (erbij=[], eraf=[]) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const { data: inst, error: leesFout } = await sb.from("instellingen").select("gesloten_dagen").single();
    if(leesFout){ alert("Gesloten dagen ophalen mislukt: "+leesFout.message); return; }
    const weg = new Set(eraf);
    const nieuw = [...new Set([...(inst?.gesloten_dagen||[]), ...erbij])].filter(d=>!weg.has(d)).sort();
    const { error } = await sb.from("instellingen").update({ gesloten_dagen: nieuw }).eq("id", 1);
    if(error){ alert("Opslaan mislukt: "+error.message); return; }
    setGeslotenDagen(nieuw);
  };
  const toggleGeslotenDag = (datum, blokkeer) => blokkeer ? wijzigGeslotenDagen([datum]) : wijzigGeslotenDagen([], [datum]);
  const voegGeslotenDagenToe = (datums) => wijzigGeslotenDagen(datums);

  const [geslotenDagen, setGeslotenDagen] = useState([]);
  const [openingstijden, setOpeningstijden] = useState(null);
  const [opmerking, setOpmerking] = useState("");
  const [dienstenTarieven, setDienstenTarieven] = useState({});
  const [afspraakSoorten, setAfspraakSoorten] = useState([]);
  const [medewerkers, setMedewerkers] = useState([]);
  const [verkoopExtras, setVerkoopExtras] = useState(DEFAULT_VERKOOP_EXTRAS);
  const [onderhoudSjabloon, setOnderhoudSjabloon] = useState(STANDAARD_SJABLOON);
  const [stalling, setStalling] = useState([]); // winterstalling, alle seizoenen
  const [afspraakCategorieen, setAfspraakCategorieen] = useState([]);
  const [inkoopBewaarDagen, setInkoopBewaarDagen] = useState(5);
  // Dagcapaciteit voor klantportaal en website (de database bewaakt hem, zie supabase/dagcapaciteit.sql)
  const [maxPerDag, setMaxPerDag] = useState(1);
  const slaMaxPerDagOp = async (aantal) => {
    const n = Math.max(1, Math.min(20, parseInt(aantal)||1));
    const sb = (await import("../lib/supabase.js")).supabase;
    const { error } = await sb.from("instellingen").update({ max_afspraken_per_dag: n }).eq("id", 1);
    if (error) throw new Error(error.message);
    setMaxPerDag(n);
    return n;
  };

  const slaInkoopDagenOp = async (dagen) => {
    const n = Math.max(1, Math.min(60, parseInt(dagen)||5));
    const sb = (await import("../lib/supabase.js")).supabase;
    const { error } = await sb.from("instellingen").update({ inkoop_bewaar_dagen: n }).eq("id", 1);
    if (error) { alert("Opslaan mislukt: " + error.message); throw new Error(error.message); }
    setInkoopBewaarDagen(n);
    return n;
  };

  const slaOpeningstijdenOp = async (tijden) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const { error } = await sb.from("instellingen").update({ openingstijden: tijden }).eq("id", 1);
    if (error) { alert("Opslaan mislukt: " + error.message); throw new Error(error.message); }
    setOpeningstijden(tijden);
  };

  const slaOpmerkingOp = async (tekst) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const { error } = await sb.from("instellingen").update({ opmerking: tekst }).eq("id", 1);
    if (error) { alert("Opslaan mislukt: " + error.message); throw new Error(error.message); }
    setOpmerking(tekst);
  };

  const slaDienstenTarievenOp = async (tarieven) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const { error } = await sb.from("instellingen").update({ diensten_tarieven: tarieven }).eq("id", 1);
    if (error) { alert("Opslaan mislukt: " + error.message); throw new Error(error.message); }
    setDienstenTarieven(tarieven);
  };

  const slaAfspraakSoortenOp = async (soorten) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const { error } = await sb.from("instellingen").update({ afspraak_soorten: soorten }).eq("id", 1);
    if (error) { alert("Opslaan mislukt: " + error.message); throw new Error(error.message); }
    setAfspraakSoorten(soorten);
  };

  const slaMedewerkersOp = async (namen) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const { error } = await sb.from("instellingen").update({ medewerkers: namen }).eq("id", 1);
    if (error) throw new Error(error.message);
    setMedewerkers(namen);
  };

  const slaVerkoopExtrasOp = async (namen, info) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const { error } = await sb.from("instellingen").update({ verkoop_extras: namen }).eq("id", 1);
    if (error) throw new Error(error.message);
    setVerkoopExtras(namen);
    // Extra hernoemd: bij voorraadmotoren waar hij was uitgevinkt ("heeft hij al") de nieuwe naam
    // zetten, anders wordt hij daar opeens weer aangeboden
    const h = info?.hernoemd;
    if (!h) return;
    const vervang = (lijst) => [...new Set((lijst||[]).map(x => x === h.van ? h.naar : x))];
    const raak = showroom.filter(m => (m.extras_niet_aanbieden||[]).includes(h.van));
    const mislukt = [];
    for (const m of raak) {
      const { error: e } = await sb.from("voorraad").update({ extras_niet_aanbieden: vervang(m.extras_niet_aanbieden) }).eq("id", m.id);
      if (e) mislukt.push(`${m.merk} ${m.model}`.trim());
    }
    setShowroom(p => p.map(m => (m.extras_niet_aanbieden||[]).includes(h.van) && !mislukt.includes(`${m.merk} ${m.model}`.trim()) ? { ...m, extras_niet_aanbieden: vervang(m.extras_niet_aanbieden) } : m));
    if (mislukt.length) alert(`De naam is gewijzigd, maar bij ${mislukt.join(", ")} kon "${h.naar}" niet als "heeft hij al" worden bijgewerkt. Controleer die motor(en) via Wijzigen.`);
  };

  // ── Winterstalling ──
  // Opslaan van een reservering, met zo nodig eerst een nieuwe klant en/of motor
  const bewaarStalling = async (f) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    let klantId = f.klantId || null;
    let klant = klantId ? klanten.find(k => k.id === klantId) : null;
    const nk = f.nieuweKlant;
    if (!klantId && nk?.naam?.trim()) {
      const { data, error } = await sb.from("klanten").insert({
        naam: nk.naam.trim(), telefoon: nk.telefoon?.trim() || null,
        email: nk.email?.trim().toLowerCase() || null, status: "goedgekeurd",
      }).select().single();
      if (error) throw new Error(/duplicate|unique/i.test(error.message) ? "Er bestaat al een klant met dit e-mailadres. Kies die klant in de lijst." : "Klant opslaan mislukt: " + error.message);
      klant = { ...data, motoren: [] }; klantId = data.id;
      setKlanten(p => p.some(k => k.id === data.id) ? p : [...p, klant]);
    }
    let motorId = f.motorId && !["nieuw", "geen"].includes(f.motorId) ? f.motorId : null;
    let motor = motorId ? (klant?.motoren || []).find(m => m.id === motorId) : null;
    const nm = f.nieuweMotor || {};
    if (!motorId && klantId && f.motorId !== "geen" && nm.merk?.trim()) {
      const { data, error } = await sb.from("motoren").insert({
        klant_id: klantId, merk: nm.merk.trim(), model: nm.model?.trim() || null, kenteken: WS.normKenteken(nm.kenteken),
      }).select().single();
      if (error) throw new Error("Motor opslaan mislukt: " + error.message);
      motor = data; motorId = data.id;
      setKlanten(p => p.map(k => k.id === klantId ? { ...k, motoren: [...(k.motoren || []), { ...data, kmHistory: [], service: [] }] } : k));
    }
    const rij = {
      seizoen: Number(f.seizoen), status: f.status,
      klant_id: klantId, motor_id: motorId,
      naam: klant?.naam || nk?.naam?.trim() || f.naam || null,
      telefoon: klant ? (klant.telefoon || null) : (nk?.telefoon?.trim() || f.telefoon || null),
      email: klant ? (klant.email || null) : (nk?.email?.trim().toLowerCase() || f.email || null),
      merk: motor ? motor.merk : (nm.merk?.trim() || null), model: motor ? (motor.model || null) : (nm.model?.trim() || null),
      kenteken: motor ? (motor.kenteken || null) : (WS.normKenteken(nm.kenteken) || null),
      pakket: f.pakket?.trim() || null, werkzaamheden: f.werkzaamheden?.trim() || null, opmerking: f.opmerking?.trim() || null,
      betaald: !!f.betaald, betaalwijze: f.betaalwijze || null,
      binnen_op: f.binnen_op || null, opgehaald_op: f.opgehaald_op || null, bijgewerkt_op: new Date().toISOString(),
    };
    const fout = (e) => new Error(e.code === "23505" ? `Deze motor staat al op de lijst van ${WS.seizoenLabel(rij.seizoen)}.` : "Opslaan mislukt: " + e.message);
    if (f.id) {
      const { data, error } = await sb.from("winterstalling").update(rij).eq("id", f.id).select().single();
      if (error) throw fout(error);
      setStalling(p => p.map(w => w.id === f.id ? data : w));
      return data;
    }
    const { data, error } = await sb.from("winterstalling").insert({ ...rij, bron: "beheer" }).select().single();
    if (error) throw fout(error);
    setStalling(p => [...p, data]);
    return data;
  };
  const verwijderStalling = async (id) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const { error } = await sb.from("winterstalling").delete().eq("id", id);
    if (error) throw new Error("Verwijderen mislukt: " + error.message);
    setStalling(p => p.filter(w => w.id !== id));
  };
  // Doorzetten naar een volgend seizoen; geeft het aantal (null bij een fout)
  const zetStallingDoor = async (rijen, naar) => {
    const nieuw = WS.doorzetRegels(rijen, naar, stalling.filter(w => w.seizoen === naar));
    if (!nieuw.length) return 0;
    const sb = (await import("../lib/supabase.js")).supabase;
    const { data, error } = await sb.from("winterstalling").insert(nieuw).select();
    if (error) { alert("Doorzetten mislukt: " + (error.code === "23505" ? "een van de motoren staat al op die lijst." : error.message)); return null; }
    setStalling(p => [...p, ...(data || [])]);
    return (data || []).length;
  };
  const snelStallingStatus = async (w, status) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const wijziging = { status, bijgewerkt_op: new Date().toISOString(),
      ...(status === "binnen" && !w.binnen_op ? { binnen_op: TODAY } : {}),
      ...(status === "opgehaald" && !w.opgehaald_op ? { opgehaald_op: TODAY } : {}) };
    const { error } = await sb.from("winterstalling").update(wijziging).eq("id", w.id);
    if (error) { alert("Status wijzigen mislukt: " + error.message); return; }
    setStalling(p => p.map(x => x.id === w.id ? { ...x, ...wijziging } : x));
  };

  const slaOnderhoudSjabloonOp = async (sjabloon) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const schoon = geldigSjabloon(sjabloon);
    const { error } = await sb.from("instellingen").update({ onderhoudslijst: schoon }).eq("id", 1);
    if (error) throw new Error(error.message);
    setOnderhoudSjabloon(schoon);
  };

  const slaAfspraakCategorieenOp = async (categorieen) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const { error } = await sb.from("instellingen").update({ afspraak_categorieen: categorieen }).eq("id", 1);
    if (error) throw new Error(error.message);
    setAfspraakCategorieen(categorieen);
  };

  const importKlantenData = async (klantenRijen, motorenRijen) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const geldigeKlanten = klantenRijen.filter(r=>r.id);
    if(geldigeKlanten.length){
      await sb.from("klanten").upsert(
        geldigeKlanten.map(r=>({id:String(r.id),naam:r.naam||"",email:r.email||null,telefoon:r.telefoon||null,adres:r.adres||null,postcode:r.postcode||null,woonplaats:r.woonplaats||null,status:r.status||"goedgekeurd"})),
        {onConflict:"id",ignoreDuplicates:true}
      );
    }
    const geldigeMotoren = motorenRijen.filter(r=>r.id&&r.klant_id);
    if(geldigeMotoren.length){
      await sb.from("motoren").upsert(
        geldigeMotoren.map(r=>({id:String(r.id),klant_id:String(r.klant_id),kenteken:r.kenteken||null,merk:r.merk||null,model:r.model||null,bouwjaar:r.bouwjaar||null,aankoopdatum:r.aankoopdatum||null})),
        {onConflict:"id",ignoreDuplicates:true}
      );
    }
    const {data} = await alleRijen(()=>sb.from("klanten").select("*").order("naam").order("id"));
    if(data) setKlanten(prev=>{
      const map = new Map(prev.map(k=>[k.id,k]));
      return data.map(d=>({...(map.get(d.id)||{motoren:[]}), ...d}));
    });
  };

  const importVooraadData = async (rijen) => {
    const sb = (await import("../lib/supabase.js")).supabase;
    const geldig = rijen.filter(r=>r.id);
    if(geldig.length){
      await sb.from("voorraad").upsert(
        geldig.map(r=>({id:String(r.id),kenteken:r.kenteken||null,merk:r.merk||null,model:r.model||null,bouwjaar:r.bouwjaar||null,km:r.km||0,km_eenheid:r.km_eenheid==="mijl"?"mijl":"km",prijs:r.prijs||0,status:r.status||"beschikbaar",datum_in:r.datum_in||null})),
        {onConflict:"id",ignoreDuplicates:true}
      );
      // Chassisnummers apart opslaan (afgeschermde tabel)
      const metChassis = geldig.filter(r=>r.chassis_nummer);
      if(metChassis.length){
        await sb.from("voorraad_chassis").upsert(
          metChassis.map(r=>({voorraad_id:String(r.id), chassis_nummer:String(r.chassis_nummer)})),
          {onConflict:"voorraad_id",ignoreDuplicates:true}
        );
      }
    }
    // Zelfde selectie als bij het opstarten: geen verwijderde en geen lang geleden verkochte motoren
    const grens30 = plusDagen(TODAY,-30);
    const [{data}, {data:chassisData}] = await Promise.all([
      sb.from("voorraad").select("*").neq("status","verwijderd").or(`verkocht_op.is.null,verkocht_op.gte.${grens30}`).order("created_at",{ascending:false}),
      sb.from("voorraad_chassis").select("voorraad_id,chassis_nummer"),
    ]);
    if(data){
      const cMap = Object.fromEntries((chassisData||[]).map(c=>[c.voorraad_id,c.chassis_nummer]));
      // Inkoopprijs, prijscheck, opmerking en service staan in eigen tabellen; behoud wat we al hadden.
      setShowroom(p=>{
        const oudOpId = new Map(p.map(x=>[x.id,x]));
        return data.map(m=>{
          const oud=oudOpId.get(m.id);
          return {...m, chassis_nummer:cMap[m.id]||null, inkoopprijs:oud?.inkoopprijs??null, prijscheck:oud?.prijscheck||null, interne_opmerking:oud?.interne_opmerking??null, service:oud?.service||[]};
        });
      });
    }
  };

  // Realtime: nieuwe/gewijzigde/verwijderde afspraken van klanten
  useEffect(() => {
    let sub, gestopt = false;
    import("../lib/supabase.js").then(({ supabase: sb }) => {
      sub = sb.channel("admin-afspraken")
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "afspraken" }, ({ new: n }) => {
          sb.from("afspraken").select(AFSPRAAK_VELDEN).eq("id", n.id).single()
            .then(({ data }) => {
              if(!data) return;
              setAfspraken(p => {
                if(p.some(a => a.id === data.id)) return p; // al toegevoegd door addAfspraak direct
                const isProefrit=data.type==="proefrit";
                const isIntern=data.type==="intern";
                return [...p, { ...data,
                  interne_opmerking: internVan(data),
                  klant: isProefrit?(data.naam||"Proefrit"):isIntern?(data.naam||"Intern"):data.klanten?.naam||"Onbekend",
                  naam: data.naam||"",
                  motorLabel: data.motoren?[data.motoren.merk,data.motoren.model].filter(Boolean).join(" ")||null:null,
                }];
              });
            });
        })
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "afspraken" }, ({ new: n }) => {
          sb.from("afspraken").select(AFSPRAAK_VELDEN).eq("id", n.id).single()
            .then(({ data }) => {
              if(data) setAfspraken(p => p.map(a => a.id === data.id ? { ...data, interne_opmerking: internVan(data), klant: data.type==="proefrit"?(data.naam||"Proefrit"):data.type==="intern"?(data.naam||"Intern"):data.klanten?.naam||"Onbekend", motorLabel: data.motoren?[data.motoren.merk,data.motoren.model].filter(Boolean).join(" ")||null:null } : a));
            });
        })
        .on("postgres_changes", { event: "DELETE", schema: "public", table: "afspraken" }, ({ old: o }) => {
          setAfspraken(p => p.filter(a => a.id !== o.id));
        })
        .subscribe();
      if(gestopt) sb.removeChannel(sub);
    });
    return () => { gestopt = true; if(sub) import("../lib/supabase.js").then(({ supabase: sb }) => sb.removeChannel(sub)); };
  }, []);

  // Realtime: nieuwe klant-aanmeldingen (via trigger bij auth signup)
  useEffect(() => {
    let sub, gestopt = false;
    import("../lib/supabase.js").then(({ supabase: sb }) => {
      sub = sb.channel("admin-klanten")
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "klanten" }, ({ new: n }) => {
          setKlanten(p => p.some(k => k.id === n.id) ? p : [...p, { ...n, motoren: [] }]);
        })
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "klanten" }, ({ new: n }) => {
          setKlanten(p => p.map(k => k.id === n.id ? { ...k, ...n } : k));
        })
        // Nieuwe stallingsaanvraag (website/klantportaal) of wat de app zelf net toevoegde
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "winterstalling" }, ({ new: n }) => {
          setStalling(p => p.some(w => w.id === n.id) ? p : [...p, n]);
        })
        .subscribe();
      if(gestopt) sb.removeChannel(sub);
    });
    return () => { gestopt = true; if(sub) import("../lib/supabase.js").then(({ supabase: sb }) => sb.removeChannel(sub)); };
  }, []);

  // Website aanpassen hoort bij Instellingen (geen eigen knop in de navigatie)
  const navActief = page==="website" ? "instellingen" : page;
  const nav=[
    {id:"dashboard",icon:"◈",label:"Dashboard"},
    {id:"klanten",icon:"◎",label:"Klanten"},
    {id:"voorraad",icon:"◧",label:"Voorraad"},
    {id:"stalling",icon:"❄",label:"Stalling",teller:stalling.filter(w=>w.status==="aangevraagd").length},
    {id:"agenda",icon:"◫",label:"Agenda"},
    {id:"inkoop",icon:"⌖",label:"Inkoop"},
    {id:"instellingen",icon:"◉",label:"Instellingen"},
  ];

  const paginaTitel = page==="website" ? "WEBSITE AANPASSEN" : page==="stalling" ? "WINTERSTALLING" : nav.find(n=>n.id===page)?.label.toUpperCase();

  if(laden) return(
    <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100dvh",background:T.bg,color:T.accent,fontFamily:"Barlow, sans-serif",fontSize:14,gap:10}}>
      <div style={{width:16,height:16,border:`2px solid ${T.accent}`,borderTopColor:"transparent",borderRadius:"50%",animation:"spin 0.8s linear infinite"}}/>
      Laden...
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  // Context: het sjabloon van de onderhoudslijst voor de afspraakschermen (zie OnderhoudslijstModal)
  const pageContent = (
    <OnderhoudSjabloonContext.Provider value={onderhoudSjabloon}>
      {page==="dashboard"&&<Dashboard klanten={klanten} showroom={showroom} afspraken={afspraken} onNav={setPage} onEditAfspraak={editAfspraak} onDeleteAfspraak={deleteAfspraak} onDeleteAfspraakReeks={deleteAfspraakReeks} onAfwerkAfspraak={afwerkAfspraak} klussen={klussen} afspraakCategorieen={afspraakCategorieen} afspraakSoorten={afspraakSoorten} medewerkers={medewerkers} onRondKlusAf={rondKlusAf} onHeropenKlus={heropenKlus} onDeleteKlus={verwijderKlus} onVoegFaseToe={voegFaseToe} onHernoemFase={hernoemFase} onVerwijderFase={verwijderFase} onRondFaseAf={rondFaseAf} onHeropenFase={heropenFase}/>}
      {page==="klanten"&&<KlantenPage klanten={klanten} onAddKlant={addKlant} onUpdateKlant={updateKlant} onAfwijsKlant={afwijsKlant} onArchiveerKlant={archiveerKlant} onAddMotor={addMotorAanKlant} onAddService={addService} onUpdateService={updateService} onDeleteService={deleteService} onDeleteKlant={deleteKlant} onUpdateMotorInterval={updateMotorInterval} onUpdateMotor={updateMotor} voorraad={showroom} onKeurGoed={keurGoedKlant} onMarkeerGezien={markeerGezienService} onInruil={inruilMotorVanKlant} onDeleteMotor={deleteMotorVanKlant} klussen={klussen} afspraken={afspraken} onAddAfspraak={addAfspraak} onAddKlus={addKlus} onRondKlusAf={rondKlusAf} onHeropenKlus={heropenKlus} onDeleteKlus={verwijderKlus} onVoegFaseToe={voegFaseToe} onHernoemFase={hernoemFase} onVerwijderFase={verwijderFase} onRondFaseAf={rondFaseAf} onHeropenFase={heropenFase} geslotenDagen={geslotenDagen} openingstijden={openingstijden} afspraakSoorten={afspraakSoorten} medewerkers={medewerkers} afspraakCategorieen={afspraakCategorieen} verkoopExtras={verkoopExtras} onVerkoop={verkoop} stalling={stalling}/>}
      {page==="voorraad"&&<VoorraadPage showroom={showroom} onAddMotor={addVoorraadMotor} onEditMotor={updateVoorraadMotor} klanten={klanten} onVerkoop={verkoop} onDelete={deleteVoorraadMotor} onToggleStatus={toggleVoorraadStatus} onCheckPrijs={checkVoorraadPrijs} onTerugkopen={terugkopenMotor} afspraken={afspraken} onAddAfspraak={addAfspraak} onDeleteAfspraak={deleteAfspraak} geslotenDagen={geslotenDagen} openingstijden={openingstijden} producten={producten} onAddProduct={addProduct} onUpdateProduct={updateProduct} onDeleteProduct={deleteProduct} onVerkocht={verkochProduct} afspraakSoorten={afspraakSoorten} klussen={klussen} onAddKlus={addKlus} medewerkers={medewerkers} afspraakCategorieen={afspraakCategorieen} verkoopExtras={verkoopExtras}/>}
      {page==="stalling"&&<WinterstallingPage stalling={stalling} klanten={klanten} onBewaar={bewaarStalling} onVerwijder={verwijderStalling}
        onDoorzetten={zetStallingDoor} onSnelStatus={snelStallingStatus} afspraken={afspraken} onAddAfspraak={addAfspraak}
        geslotenDagen={geslotenDagen} openingstijden={openingstijden} afspraakSoorten={afspraakSoorten} klussen={klussen} onAddKlus={addKlus}
        medewerkers={medewerkers} afspraakCategorieen={afspraakCategorieen}/>}
      {page==="agenda"&&<AgendaPage afspraken={afspraken} klanten={klanten} voorraad={showroom} onAddAfspraak={addAfspraak} onEditAfspraak={editAfspraak} onDeleteAfspraak={deleteAfspraak} onDeleteAfspraakReeks={deleteAfspraakReeks} onAfwerkAfspraak={afwerkAfspraak} geslotenDagen={geslotenDagen} onToggleGesloten={toggleGeslotenDag} openingstijden={openingstijden} afspraakSoorten={afspraakSoorten} klussen={klussen} medewerkers={medewerkers} afspraakCategorieen={afspraakCategorieen} onAddKlus={addKlus} onRondKlusAf={rondKlusAf} onHeropenKlus={heropenKlus} onDeleteKlus={verwijderKlus} onVoegFaseToe={voegFaseToe} onHernoemFase={hernoemFase} onVerwijderFase={verwijderFase} onRondFaseAf={rondFaseAf} onHeropenFase={heropenFase}/>}
      {page==="inkoop"&&<InkoopRadarPage leads={inkoopLeads} status={inkoopStatus} populair={inkoopPopulair} bewaarDagen={inkoopBewaarDagen} onUpdateStatus={updateLeadStatus} onRefresh={herlaadInkoop}/>}
      {page==="website"&&(
        <Suspense fallback={<div style={{color:T.muted,fontSize:13,padding:10}}>Laden…</div>}>
          <WebsiteBeheer T={T} s={s} dienstenTarieven={dienstenTarieven} afspraakSoorten={afspraakSoorten}
            zetVerlaatGuard={zetVerlaatGuard} onTerug={()=>setPage("instellingen")}/>
        </Suspense>
      )}
      {page==="instellingen"&&<InstellingenPage onOpenWebsite={()=>setPage("website")} openingstijden={openingstijden} geslotenDagen={geslotenDagen} onSaveTijden={slaOpeningstijdenOp} onToggleGesloten={toggleGeslotenDag} onVoegGeslotenToe={voegGeslotenDagenToe} opmerking={opmerking} onSaveOpmerking={slaOpmerkingOp} dienstenTarieven={dienstenTarieven} onSaveDiensten={slaDienstenTarievenOp} afspraakSoorten={afspraakSoorten} onSaveAfspraakSoorten={slaAfspraakSoortenOp} medewerkers={medewerkers} onSaveMedewerkers={slaMedewerkersOp} afspraakCategorieen={afspraakCategorieen} onSaveAfspraakCategorieen={slaAfspraakCategorieenOp} verkoopExtras={verkoopExtras} onSaveVerkoopExtras={slaVerkoopExtrasOp} onderhoudSjabloon={onderhoudSjabloon} onSaveOnderhoudSjabloon={slaOnderhoudSjabloonOp} klanten={klanten} voorraad={showroom} onImportKlanten={importKlantenData} onImportVooraad={importVooraadData} inkoopBewaarDagen={inkoopBewaarDagen} onSaveInkoopDagen={slaInkoopDagenOp} maxPerDag={maxPerDag} onSaveMaxPerDag={slaMaxPerDagOp} inkoopPopulair={inkoopPopulair} onAddPopulair={addPopulair} onDeletePopulair={deletePopulair}/>}
    </OnderhoudSjabloonContext.Provider>
  );

  if(isMobile){
    return(
      <div style={{display:"flex",flexDirection:"column",height:"100dvh",background:T.bg,fontFamily:"Barlow, sans-serif",color:T.text}}>
        {/* Mobile header */}
        <div style={{padding:"10px 14px",borderBottom:`1px solid ${T.border}`,display:"flex",justifyContent:"space-between",alignItems:"center",flexShrink:0,background:T.surf}}>
          <div>
            <div style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:900,fontSize:16,letterSpacing:2,color:T.text}}>{logo.boven}</div>
            {logo.onder&&<div style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:600,fontSize:10,letterSpacing:logo.onder.length>14?2:4,color:T.accent}}>{logo.onder}</div>}
          </div>
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            <div style={{display:"flex",gap:1,background:T.surf2,borderRadius:5,padding:2,border:`1px solid ${T.border}`}}>
              {[["licht","☀"],["automatisch","◑"],["donker","☾"]].map(([m,ic])=>(
                <button key={m} onClick={()=>setTheme(m)} title={m.charAt(0).toUpperCase()+m.slice(1)} style={{padding:"3px 7px",background:themeMode===m?T.surf:"transparent",border:"none",borderRadius:3,color:themeMode===m?T.text:T.muted,fontSize:12,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>{ic}</button>
              ))}
            </div>
            <button onClick={()=>import("../lib/supabase.js").then(m=>m.uitloggen())} style={{padding:"5px 10px",background:"transparent",border:`1px solid ${T.border}`,borderRadius:4,color:T.muted,fontSize:11,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>Uit</button>
          </div>
        </div>
        {/* Page title */}
        <div style={{padding:"10px 14px 2px",flexShrink:0}}>
          <div style={{fontFamily:"Barlow Condensed, sans-serif",fontWeight:800,fontSize:20,letterSpacing:1}}>{paginaTitel}</div>
        </div>
        {/* Content */}
        <div style={{flex:1,overflowY:"auto",padding:"8px 14px 14px"}}>
          {pageContent}
        </div>
        {/* Bottom nav */}
        <div style={{display:"flex",borderTop:`1px solid ${T.border}`,background:T.surf,flexShrink:0,paddingBottom:"env(safe-area-inset-bottom)"}}>
          {nav.map(n=>(
            <button key={n.id} onClick={()=>gaNaarPagina(n.id)} style={{position:"relative",flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:2,padding:"8px 4px 10px",background:"none",border:"none",borderTop:`2px solid ${navActief===n.id?T.accent:"transparent"}`,color:navActief===n.id?T.accent:T.muted,cursor:"pointer",fontFamily:"Barlow, sans-serif",fontSize:9,fontWeight:navActief===n.id?600:400}}>
              <span style={{fontSize:15}}>{n.icon}</span>
              <span>{n.label}</span>
              {n.teller>0&&<span aria-label={`${n.teller} nieuw`} style={{position:"absolute",top:4,right:"calc(50% - 20px)",minWidth:16,height:16,borderRadius:8,background:T.accent,color:"#fff",fontSize:10,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",padding:"0 4px"}}>{n.teller}</span>}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return(
    <div style={s.app}>
      <div style={s.sidebar}>
        <div style={s.logo}>
          <div style={s.logoTop}>{logo.boven}</div>
          {logo.onder&&<div style={{...s.logoSub,...(logo.onder.length>14?{fontSize:11,letterSpacing:2}:{})}}>{logo.onder}</div>}
        </div>
        <nav style={{padding:"10px 0",flex:1}}>
          {nav.map(n=>(
            <div key={n.id} style={s.navItem(navActief===n.id)} onClick={()=>gaNaarPagina(n.id)}>
              <span style={{fontSize:13,width:16,textAlign:"center"}}>{n.icon}</span>
              <span>{n.label}</span>
              {n.teller>0&&<span style={{marginLeft:"auto",minWidth:18,height:18,borderRadius:9,background:T.accent,color:"#fff",fontSize:11,fontWeight:700,display:"inline-flex",alignItems:"center",justifyContent:"center",padding:"0 5px"}}>{n.teller}</span>}
            </div>
          ))}
        </nav>
        <div style={{padding:"14px 20px",borderTop:`1px solid ${T.border}`,fontSize:11,color:T.muted,lineHeight:1.6}}>
          Admin<br/>{bedrijf().naam}
        </div>
      </div>
      <div style={s.main}>
        <div style={s.header}>
          <div style={s.headerTitle}>{paginaTitel}</div>
          <div style={{display:"flex",gap:10,alignItems:"center"}}>
            <div style={{display:"flex",gap:1,background:T.surf2,borderRadius:5,padding:2,border:`1px solid ${T.border}`}}>
              {[["licht","☀"],["automatisch","◑"],["donker","☾"]].map(([m,ic])=>(
                <button key={m} onClick={()=>setTheme(m)} title={m.charAt(0).toUpperCase()+m.slice(1)} style={{padding:"3px 8px",background:themeMode===m?T.surf:"transparent",border:"none",borderRadius:3,color:themeMode===m?T.text:T.muted,fontSize:13,cursor:"pointer",fontFamily:"Barlow, sans-serif",transition:"all 0.1s"}}>{ic}</button>
              ))}
            </div>
            <div style={{fontSize:12,color:T.muted}}>{new Date().toLocaleDateString("nl-NL",{weekday:"short",day:"numeric",month:"long",year:"numeric"})}</div>
            <button onClick={()=>import("../lib/supabase.js").then(m=>m.uitloggen())} style={{padding:"5px 12px",background:"transparent",border:`1px solid ${T.border}`,borderRadius:4,color:T.muted,fontSize:11,cursor:"pointer",fontFamily:"Barlow, sans-serif"}}>Uitloggen</button>
          </div>
        </div>
        <div style={s.content}>
          {pageContent}
        </div>
      </div>
    </div>
  );
}
