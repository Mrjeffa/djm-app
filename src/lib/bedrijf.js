// Bedrijfsgegevens van de motorzaak die de app gebruikt (naam, adres, telefoon, e-mail).
// Ze staan in instellingen.bedrijf (Instellingen → Bedrijfsgegevens) zodat de app per zaak in te
// stellen is; STANDAARD geldt tot ze geladen zijn, en voor velden die ontbreken.
import { useEffect, useState } from "react";

export const STANDAARD = {
  naam: "MST Motor Service Tholen",
  kort: "MST",
  straat: "Voorstraat 26",
  postcode: "",
  plaats: "Sint Philipsland",
  telefoon: "06-24182627",
  whatsapp: "+31624182627",
  email: "",
  website: "",
  kvk: "",
  btw: "",
};
export const VELDEN = Object.keys(STANDAARD);

let huidig = { ...STANDAARD };
const luisteraars = new Set();

// Alleen bekende velden, als tekst; ontbrekende velden uit STANDAARD
export function zetBedrijf(b) {
  const bron = b && typeof b === "object" && !Array.isArray(b) ? b : {};
  const nieuw = { ...STANDAARD };
  for (const k of VELDEN) if (typeof bron[k] === "string") nieuw[k] = bron[k].trim();
  if (!nieuw.naam) nieuw.naam = STANDAARD.naam;
  if (!nieuw.kort) nieuw.kort = nieuw.naam;
  huidig = nieuw;
  luisteraars.forEach((f) => f(huidig));
}
export const bedrijf = () => huidig;

// React: herrendert als de gegevens geladen of gewijzigd zijn
export function useBedrijf() {
  const [b, setB] = useState(huidig);
  useEffect(() => { luisteraars.add(setB); setB(huidig); return () => { luisteraars.delete(setB); }; }, []);
  return b;
}

// Eén keer laden bij het openen (instellingen zijn voor iedereen leesbaar, ook voor het inlogscherm)
export async function laadBedrijf() {
  try {
    const { supabase } = await import("./supabase.js");
    const { data } = await supabase.from("instellingen").select("bedrijf").eq("id", 1).maybeSingle();
    if (data?.bedrijf) zetBedrijf(data.bedrijf);
  } catch { /* standaardgegevens blijven staan */ }
}

// ── Afgeleide teksten en links ──────────────────────────────────────────────
// Logo in tekst: "MST" groot en "MOTOR SERVICE THOLEN" klein (de naam zonder de korte naam)
export function merk(b = huidig) {
  const boven = (b.kort || b.naam).toUpperCase();
  const rest = b.naam.replace(new RegExp(`^${b.kort.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*[-–]?\\s*`, "i"), "").trim();
  return { boven, onder: rest && rest.toUpperCase() !== boven ? rest.toUpperCase() : "" };
}
export const adresRegel = (b = huidig) =>
  [b.straat, [b.postcode, b.plaats].filter(Boolean).join(" ")].filter(Boolean).join(", ");
// "06-24182627" → "+31624182627"
export function e164(nummer) {
  const cijfers = String(nummer || "").replace(/[^\d+]/g, "");
  if (!cijfers) return "";
  if (cijfers.startsWith("+")) return cijfers;
  if (cijfers.startsWith("00")) return "+" + cijfers.slice(2);
  return cijfers.startsWith("0") ? "+31" + cijfers.slice(1) : cijfers;
}
export const telLink = (b = huidig) => (b.telefoon ? `tel:${e164(b.telefoon)}` : "");
export const whatsappLink = (b = huidig, tekst = "") => {
  const nr = e164(b.whatsapp || b.telefoon).replace("+", "");
  if (!nr) return "";
  return `https://wa.me/${nr}${tekst ? `?text=${encodeURIComponent(tekst)}` : ""}`;
};
export const mailLink = (b = huidig) => (b.email ? `mailto:${b.email}` : "");
// Voor bestandsnamen: "MST Motor Service Tholen" → "mst-motor-service-tholen"
export const slugNaam = (b = huidig) =>
  b.naam.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "motorzaak";
