-- GarageCockpit: de app neutraal en per motorzaak instelbaar (december 2026).
-- Toegepast op Supabase als migraties "motorapp_bedrijfsgegevens" en "motorapp_neutrale_meldingen".
-- Herhaalbaar.

-- 1. Bedrijfsgegevens in de instellingen (Instellingen → Bedrijfsgegevens in de beheer-app).
--    Voor iedereen leesbaar (zoals de rest van instellingen): het zijn de openbare gegevens
--    van de zaak (naam, adres, telefoon), nodig voor het inlogscherm en het klantportaal.
ALTER TABLE public.instellingen
  ADD COLUMN IF NOT EXISTS bedrijf jsonb NOT NULL DEFAULT '{}'::jsonb;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'instellingen_bedrijf_object') THEN
    ALTER TABLE public.instellingen ADD CONSTRAINT instellingen_bedrijf_object
      CHECK (jsonb_typeof(bedrijf) = 'object' AND length(bedrijf::text) <= 4000);
  END IF;
END $$;
COMMENT ON COLUMN public.instellingen.bedrijf IS
  'Bedrijfsgegevens voor app en website: naam, kort, straat, postcode, plaats, telefoon, whatsapp, email, website, kvk, btw';
UPDATE public.instellingen SET bedrijf = jsonb_build_object(
  'naam', 'MST Motor Service Tholen', 'kort', 'MST',
  'straat', 'Voorstraat 26', 'postcode', '', 'plaats', 'Sint Philipsland',
  'telefoon', '06-24182627', 'whatsapp', '+31624182627', 'email', '', 'website', '', 'kvk', '', 'btw', '')
WHERE id = 1 AND bedrijf = '{}'::jsonb;

-- 2. Foutmeldingen in databasefuncties zonder naam en telefoonnummer van een specifieke zaak
--    ("Bel ons." in plaats van een vast nummer; "alleen door de zaak gewijzigd"). Toegepast als
--    migratie "motorapp_neutrale_meldingen"; de bestanden beveiliging.sql, dagcapaciteit.sql,
--    website_koppeling.sql, links_en_registratie.sql en winterstalling.sql bevatten de nieuwe teksten.
