-- Demo-gegevens voor GarageCockpit (december 2026).
-- Alles is verzonnen: namen, 06-nummers in de reeks 06-0000xxxx (bestaat niet), e-mailadressen op
-- example.com en kentekens met klinkers (worden in Nederland nooit uitgegeven).
-- Herhaalbaar: vaste id's (md5 van een sleutel) met ON CONFLICT DO NOTHING; datums ten opzichte
-- van vandaag. Pushmeldingen en de dagcapaciteit staan tijdens het vullen uit.
-- Draaien: Supabase → SQL Editor → plak dit bestand → Run (als eigenaar van de database).

BEGIN;
ALTER TABLE public.afspraken DISABLE TRIGGER push_nieuwe_afspraak;
ALTER TABLE public.afspraken DISABLE TRIGGER afspraken_dagcapaciteit;
ALTER TABLE public.motoren DISABLE TRIGGER push_motor_toegevoegd;
ALTER TABLE public.service_beurten DISABLE TRIGGER push_onderhoud_klant;
ALTER TABLE public.winterstalling DISABLE TRIGGER push_winterstalling;
ALTER TABLE public.inkoop_aanvragen DISABLE TRIGGER push_inkoop_aanvraag;

-- Vast id uit een sleutel
CREATE OR REPLACE FUNCTION pg_temp.did(sleutel text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT md5('motorapp-demo-' || sleutel)::uuid $$;

-- ── Klanten ─────────────────────────────────────────────────────────────────
INSERT INTO public.klanten (id, naam, email, telefoon, woonplaats, status, created_at)
SELECT pg_temp.did('k' || n), naam, email, tel, plaats, 'goedgekeurd', now() - (dagen || ' days')::interval
FROM (VALUES
  (1, 'Mark de Vries', 'mark.devries@example.com', '06-00000101', 'Tholen', 420),
  (2, 'Sanne Bakker', 'sanne.bakker@example.com', '06-00000102', 'Bergen op Zoom', 390),
  (3, 'Erik Jansen', NULL, '06-00000103', 'Sint-Maartensdijk', 360),
  (4, 'Linda Visser', 'linda.visser@example.com', '06-00000104', 'Halsteren', 300),
  (5, 'Bas Smit', NULL, '06-00000105', 'Oud-Vossemeer', 280),
  (6, 'Kevin Mulder', 'kevin.mulder@example.com', '06-00000106', 'Steenbergen', 240),
  (7, 'Peter de Graaf', NULL, '06-00000107', 'Sint Philipsland', 220),
  (8, 'Ruud Hendriks', 'ruud.hendriks@example.com', '06-00000108', 'Poortvliet', 200),
  (9, 'Anja van Dijk', 'anja.vandijk@example.com', '06-00000109', 'Stavenisse', 180),
  (10, 'Tom Willems', 'tom.willems@example.com', '06-00000110', 'Roosendaal', 150),
  (11, 'Johan Bos', NULL, '06-00000111', 'Scherpenisse', 120),
  (12, 'Marieke Kok', 'marieke.kok@example.com', '06-00000112', 'Tholen', 90),
  (13, 'Stefan Verhoeven', NULL, '06-00000113', 'Woensdrecht', 60),
  (14, 'Rick de Wit', 'rick.dewit@example.com', '06-00000114', 'Bergen op Zoom', 30)
) AS v(n, naam, email, tel, plaats, dagen)
ON CONFLICT (id) DO NOTHING;

-- ── Motoren van klanten ─────────────────────────────────────────────────────
INSERT INTO public.motoren (id, klant_id, kenteken, merk, model, bouwjaar, interval_km, last_service_km, created_at)
SELECT pg_temp.did('m' || m), pg_temp.did('k' || k), kenteken, merk, model, bouwjaar, 6000, laatste, now() - '200 days'::interval
FROM (VALUES
  (1, 1, 'MA101B', 'Honda', 'CB650R', 2021, 18000),
  (2, 2, 'MA102D', 'Yamaha', 'MT-07', 2019, 24000),
  (3, 3, 'ME103F', 'BMW', 'R 1250 GS', 2020, 36000),
  (4, 4, 'ME104G', 'Kawasaki', 'Z650', 2022, 6000),
  (5, 5, 'MI105H', 'Triumph', 'Street Triple RS', 2018, 30000),
  (6, 6, 'MI106J', 'KTM', '790 Duke', 2019, 18000),
  (7, 7, 'MO107K', 'Harley-Davidson', 'Sportster S', 2022, 6000),
  (8, 7, 'MO108L', 'Honda', 'CBF600', 2008, 54000),
  (9, 8, 'MO109N', 'Suzuki', 'V-Strom 650', 2017, 42000),
  (10, 9, 'MU110P', 'Honda', 'NC750X', 2020, 24000),
  (11, 10, 'MU111R', 'Ducati', 'Monster', 2021, 12000),
  (12, 11, 'MA112S', 'BMW', 'R nineT', 2016, 30000),
  (13, 12, 'MA113T', 'Yamaha', 'Tracer 9 GT', 2022, 12000),
  (14, 13, 'ME114V', 'Kawasaki', 'Versys 650', 2015, 48000),
  (15, 14, 'ME115X', 'Moto Guzzi', 'V85 TT', 2020, 18000)
) AS v(m, k, kenteken, merk, model, bouwjaar, laatste)
ON CONFLICT (id) DO NOTHING;

-- Km-standen (laatste stand iets boven de laatste beurt)
INSERT INTO public.km_historie (id, motor_id, datum, km)
SELECT pg_temp.did('km' || m || '-' || nr), pg_temp.did('m' || m), current_date - dagen, km
FROM (VALUES
  (1, 1, 300, 16200), (1, 2, 60, 20150), (2, 1, 240, 23800), (3, 1, 90, 38900), (4, 1, 30, 7400),
  (5, 1, 120, 31200), (6, 1, 75, 19400), (7, 1, 45, 6900), (8, 1, 200, 55100), (9, 1, 100, 44800),
  (10, 1, 50, 25600), (11, 1, 20, 13100), (12, 1, 150, 31700), (13, 1, 40, 13400), (14, 1, 180, 49900),
  (15, 1, 25, 19600)
) AS v(m, nr, dagen, km)
ON CONFLICT (id) DO NOTHING;

-- Onderhoudshistorie
INSERT INTO public.service_beurten (id, motor_id, datum, omschrijving, km, klant_invoer, gezien_admin)
SELECT pg_temp.did('s' || m || '-' || nr), pg_temp.did('m' || m), current_date - dagen, oms, km, false, true
FROM (VALUES
  (1, 1, 300, 'Grote beurt', 18000), (1, 2, 60, 'Nieuwe achterband', 20100),
  (2, 1, 240, 'Kleine beurt', 24000), (3, 1, 90, 'Grote beurt + cardanolie', 36000),
  (5, 1, 120, 'Kleine beurt', 30000), (6, 1, 75, 'Ketting en tandwielen vervangen', 18000),
  (8, 1, 200, 'Grote beurt', 54000), (9, 1, 100, 'Kleine beurt', 42000),
  (10, 1, 50, 'Remvloeistof vervangen', 24000), (12, 1, 150, 'Grote beurt', 30000),
  (14, 1, 180, 'Kleine beurt', 48000)
) AS v(m, nr, dagen, oms, km)
ON CONFLICT (id) DO NOTHING;

-- ── Voorraad (zonder foto's; voeg die toe via Voorraad → Wijzigen) ───────────
INSERT INTO public.voorraad (id, kenteken, merk, model, bouwjaar, km, km_eenheid, prijs, datum_in, status, verkocht_op, fotos,
  kleur, carrosserietype, beschrijving)
SELECT pg_temp.did('v' || n), kenteken, merk, model, bouwjaar, km, 'km', prijs, current_date - binnen, status,
  CASE WHEN status = 'verkocht' THEN current_date - 6 END, '[]'::jsonb, kleur, soort, tekst
FROM (VALUES
  (1, 'MU201B', 'Honda', 'CB500F', 2019, 18400, 5450, 40, 'beschikbaar', 'Rood', 'Naked',
   'Nette CB500F, A2-geschikt. Grote beurt gehad, nieuwe banden. Rijklaar met onderhoudsboekje.'),
  (2, 'MU202D', 'Yamaha', 'MT-09', 2020, 22100, 7950, 25, 'beschikbaar', 'Grijs', 'Naked',
   'Krachtige driecilinder met quickshifter. Dealeronderhouden, 1e eigenaar.'),
  (3, 'MA203F', 'BMW', 'F 900 R', 2021, 9800, 8950, 18, 'beschikbaar', 'Wit', 'Naked',
   'Lage kilometerstand, rijmodi Pro, verwarmde handvatten. Als nieuw.'),
  (4, 'MA204G', 'Kawasaki', 'Z900', 2018, 31500, 6450, 60, 'gereserveerd', 'Groen', 'Naked',
   'Z900 met akrapovic-demper (origineel erbij). Kettingset vorig jaar vervangen.'),
  (5, 'ME205H', 'Suzuki', 'SV650', 2017, 27300, 4750, 33, 'beschikbaar', 'Blauw', 'Naked',
   'Betrouwbare V-twin, ideaal voor beginners. Inclusief valblokken.'),
  (6, 'ME206J', 'Triumph', 'Bonneville T100', 2019, 12600, 8450, 80, 'verkocht', 'Zwart', 'Classic',
   'Klassieke Bonneville, spaakwielen, in topstaat.')
) AS v(n, kenteken, merk, model, bouwjaar, km, prijs, binnen, status, kleur, soort, tekst)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.voorraad_inkoop (voorraad_id, inkoopprijs)
SELECT pg_temp.did('v' || n), prijs FROM (VALUES (1, 4300), (2, 6600), (3, 7600), (4, 5200), (5, 3700), (6, 7100)) AS v(n, prijs)
ON CONFLICT DO NOTHING;

INSERT INTO public.producten (id, naam, omschrijving, prijs, fotos, categorie, actief)
SELECT pg_temp.did('p' || n), naam, oms, prijs, '[]'::jsonb, cat, true
FROM (VALUES
  (1, 'Kettingspray 400 ml', 'Smeermiddel voor O-, X- en Z-ring kettingen.', 12, 'onderdelen'),
  (2, 'Telefoonhouder voor het stuur', 'Universele houder met trillingsdemper, past op 22–32 mm stuur.', 39, 'accessoires'),
  (3, 'Motorhoes binnen', 'Ademende stofhoes voor in de garage, maat L.', 45, 'accessoires')
) AS v(n, naam, oms, prijs, cat)
ON CONFLICT (id) DO NOTHING;

-- ── Afspraken ────────────────────────────────────────────────────────────────
INSERT INTO public.afspraken (id, klant_id, motor_id, voorraad_motor_id, datum, tijd, duur, type, soort, status, categorie,
  medewerker_namen, naam, telefoon, opmerking, dag_gekozen, melding_gezien, created_at)
SELECT pg_temp.did('a' || n),
  CASE WHEN k IS NULL THEN NULL ELSE pg_temp.did('k' || k) END,
  CASE WHEN m IS NULL THEN NULL ELSE pg_temp.did('m' || m) END,
  CASE WHEN v IS NULL THEN NULL ELSE pg_temp.did('v' || v) END,
  current_date + dag, tijd, duur, soort_type, soort, status, cat, mw, naam, tel, opm, true, true, now() - '3 days'::interval
FROM (VALUES
  (1, 1, 1, NULL, -14, '09:00', 3, 'service', 'Grote beurt', 'afgewerkt', 'Werkplaats', ARRAY['Jeffrey'], NULL, NULL, NULL),
  (2, 6, 6, NULL, -9, '10:00', 2, 'service', 'Ketting en tandwielen vervangen', 'afgewerkt', 'Werkplaats', ARRAY['Monteur'], NULL, NULL, NULL),
  (3, 4, 4, NULL, -3, '13:00', 1, 'service', 'Olie- en filterwissel', 'afgewerkt', 'Werkplaats', ARRAY['Jeffrey'], NULL, NULL, NULL),
  (4, 2, 2, NULL, 0, '09:00', 2, 'service', 'Kleine beurt', 'gepland', 'Werkplaats', ARRAY['Jeffrey'], NULL, NULL, 'Klant wacht niet, ophalen na 16:00'),
  (5, 10, 11, NULL, 0, '13:30', 1, 'service', 'Achterband vervangen', 'gepland', 'Werkplaats', ARRAY['Monteur'], NULL, NULL, NULL),
  (6, NULL, NULL, 2, 1, '11:00', 1, 'proefrit', 'Proefrit', 'gepland', 'Proefritten', ARRAY['Jeffrey'], 'Daan Verbeek', '06-00000121', 'Rijbewijs A sinds 2019'),
  (7, 8, 9, NULL, 2, '09:30', 3, 'service', 'Grote beurt', 'gepland', 'Werkplaats', ARRAY['Jeffrey'], NULL, NULL, NULL),
  (8, 3, 3, NULL, 4, '10:00', 1, 'service', 'Remmen vervangen/controleren', 'gepland', 'Werkplaats', ARRAY['Monteur'], NULL, NULL, 'Voorremblokken piepen'),
  (9, NULL, NULL, 4, 5, '15:00', 1, 'service', 'Afleveren', 'gepland', 'Afhaal/Aflevering', ARRAY['Jeffrey'], 'Lotte Hermans', '06-00000122', 'Kawasaki Z900 afleveren, rest betalen per pin'),
  (10, 13, 14, NULL, 6, '09:00', 2, 'service', 'Winterklaar maken', 'gepland', 'Winterstalling', ARRAY['Jeffrey'], NULL, NULL, NULL),
  (11, 12, 13, NULL, 8, '10:30', 1, 'service', 'Jaarlijkse inspectie', 'gepland', 'Werkplaats', ARRAY['Monteur'], NULL, NULL, NULL),
  (12, 5, 5, NULL, 12, '09:00', 2, 'service', 'Accessoires monteren', 'gepland', 'Werkplaats', ARRAY['Jeffrey'], NULL, NULL, 'Valbeugels en LED-knipperlichten')
) AS v(n, k, m, v, dag, tijd, duur, soort_type, soort, status, cat, mw, naam, tel, opm)
ON CONFLICT (id) DO NOTHING;
-- Twee nieuwe aanvragen: via de website (zonder klant) en via het klantportaal
INSERT INTO public.afspraken (id, klant_id, motor_id, datum, type, soort, status, naam, telefoon, opmerking, dag_gekozen, melding_gezien, created_at)
VALUES
  (pg_temp.did('a13'), NULL, NULL, current_date + 7, 'service', 'Kleine beurt', 'aangevraagd', 'Henk Groen', '06-00000123',
   'Motor/kenteken: Honda Africa Twin' || chr(10) || 'Toelichting: graag ook de ketting nakijken', true, false, now() - '2 hours'::interval),
  (pg_temp.did('a14'), pg_temp.did('k9'), pg_temp.did('m10'), current_date, 'service', 'Diagnose bij storingen', 'aangevraagd', 'Anja van Dijk', '06-00000109',
   'Motorlampje brandt sinds gisteren', false, false, now() - '30 minutes'::interval)
ON CONFLICT (id) DO NOTHING;

-- ── Winterstalling (seizoen = jaar waarin de winter begint) ─────────────────
INSERT INTO public.winterstalling (id, seizoen, status, klant_id, motor_id, naam, telefoon, email, merk, model, kenteken,
  pakket, werkzaamheden, opmerking, betaald, betaalwijze, binnen_op, bron, aangemaakt)
SELECT pg_temp.did('w' || n),
  extract(year FROM current_date)::int - CASE WHEN extract(month FROM current_date) < 4 THEN 1 ELSE 0 END,
  v.status, k.id, mo.id, k.naam, k.telefoon, k.email, mo.merk, mo.model, mo.kenteken,
  v.pakket, v.werk, v.opm, v.betaald, v.wijze, CASE WHEN v.status = 'binnen' THEN current_date - v.binnen END, 'beheer',
  now() - (v.binnen || ' days')::interval
FROM (VALUES
  (1, 1, 1, 'binnen', 'Met poetsbeurt', NULL, NULL, true, 'pin', 45),
  (2, 3, 3, 'binnen', 'Met kleine beurt', 'Kleine beurt en nieuwe achterband', NULL, true, 'bank', 42),
  (3, 5, 5, 'binnen', 'Alleen stalling', NULL, NULL, false, NULL, 40),
  (4, 7, 8, 'binnen', 'Alleen stalling', NULL, NULL, true, 'contant', 38),
  (5, 8, 9, 'binnen', 'Met grote beurt', 'Grote beurt, remvloeistof en bougies', NULL, false, NULL, 35),
  (6, 11, 12, 'binnen', 'Met poetsbeurt', NULL, NULL, true, 'pin', 33),
  (7, 13, 14, 'binnen', 'Alleen stalling', NULL, 'Acculader aangesloten', true, 'contant', 30),
  (8, 12, 13, 'binnen', 'Met kleine beurt', NULL, NULL, false, NULL, 21),
  (9, 10, 11, 'gereserveerd', 'Alleen stalling', 'Brengt de motor na de laatste rit van het jaar', NULL, false, NULL, 14),
  (10, 14, 15, 'gereserveerd', 'Met poetsbeurt', NULL, NULL, false, NULL, 7)
) AS v(n, kn, mn, status, pakket, werk, opm, betaald, wijze, binnen)
JOIN public.klanten k ON k.id = pg_temp.did('k' || kn)
JOIN public.motoren mo ON mo.id = pg_temp.did('m' || mn)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.winterstalling (id, seizoen, status, naam, telefoon, merk, model, kenteken, pakket, werkzaamheden, bron, aangemaakt)
VALUES (pg_temp.did('w11'), extract(year FROM current_date)::int - CASE WHEN extract(month FROM current_date) < 4 THEN 1 ELSE 0 END,
  'aangevraagd', 'Henk Groen', '06-00000123', 'Honda', 'Africa Twin', 'MI301K', 'Met kleine beurt', 'Wil de motor brengen: na de kerst', 'website', now() - '1 day'::interval)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.winterstalling (id, seizoen, status, klant_id, motor_id, naam, telefoon, email, merk, model, kenteken, pakket, werkzaamheden, bron, aangemaakt)
SELECT pg_temp.did('w12'), extract(year FROM current_date)::int - CASE WHEN extract(month FROM current_date) < 4 THEN 1 ELSE 0 END,
  'aangevraagd', k.id, mo.id, k.naam, k.telefoon, k.email, mo.merk, mo.model, mo.kenteken, 'Alleen stalling',
  'Voorkeursdatum brengen: ' || to_char(current_date + 9, 'DD-MM-YYYY'), 'klantportaal', now() - '3 hours'::interval
FROM public.klanten k JOIN public.motoren mo ON mo.klant_id = k.id
WHERE k.id = pg_temp.did('k9') AND mo.id = pg_temp.did('m10')
ON CONFLICT (id) DO NOTHING;

-- ── Inkoop-aanvraag via de website ──────────────────────────────────────────
INSERT INTO public.inkoop_aanvragen (id, naam, telefoon, merk, model, bouwjaar, km, created_at)
VALUES (pg_temp.did('i1'), 'Wouter Peters', '06-00000131', 'Yamaha', 'Ténéré 700', 2021, 14000, now() - '5 hours'::interval)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.afspraken ENABLE TRIGGER push_nieuwe_afspraak;
ALTER TABLE public.afspraken ENABLE TRIGGER afspraken_dagcapaciteit;
ALTER TABLE public.motoren ENABLE TRIGGER push_motor_toegevoegd;
ALTER TABLE public.service_beurten ENABLE TRIGGER push_onderhoud_klant;
ALTER TABLE public.winterstalling ENABLE TRIGGER push_winterstalling;
ALTER TABLE public.inkoop_aanvragen ENABLE TRIGGER push_inkoop_aanvraag;
COMMIT;
