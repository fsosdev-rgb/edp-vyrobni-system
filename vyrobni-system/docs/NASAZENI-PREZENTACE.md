# Nasazení prezentačního prostředí

Plná aplikace: Vercel + samostatný Supabase projekt `edp`. Používat pouze fiktivní data. Založení účtů samo o sobě neznamená hotové nasazení ani ověřenou autentizaci.

## Aktuální stav – 21. 11. 2026

Plná aplikace běží na https://edp-vyrobni-system.vercel.app. Nejdříve je potřeba přihlásit vlastníka Vercel, potom zadat osobní číslo a heslo aplikace. Údaje pro prezentaci jsou pouze v lokálním ignorovaném souboru `output/PRISTUP-K-PREZENTACI.txt`.

Migrace, fiktivní seed, serverové proměnné a sestavení jsou dokončené. Živé Supabase testy a HTTP smoke test prošly; přímo na hostingu byly ověřeny přihlášení, uložení a obnovení stavu, archivace, PDF/CSV a odhlášení. Podrobný rozsah je v `OVERENI.md`. Dočasný testovací přístup byl odvolán, ochrana všech nasazení zůstává zapnutá. Žádná skutečná zaměstnanecká data nejsou součástí ukázky.

Před firemním pilotem zbývá potvrdit originální výrobní plány a provozní pravidla, vyzkoušet fyzické telefony, reset/deaktivaci se skutečnou relací a obnovu databáze ze zálohy.

## Postup pro nové prostředí

1. Supabase: dokončit vytvoření projektu v Evropě. Aplikovat `supabase/migrations/202611190001_core.sql`. V Auth vypnout veřejnou registraci; povolit pouze přihlášení heslem.
2. Lokálně doplnit ignorovaný `.env.local`: URL, anon/publishable klíč, serverový service-role/secret klíč, náhodné `AUTH_MAPPING_SECRET` a vlastní `DEMO_PASSWORD`. Tajemství nezapisovat do dokumentace ani repozitáře.
3. Na prázdném izolovaném projektu spustit seed s výslovným `ALLOW_REMOTE_DEMO_SEED=yes`. Nevytvářet předtím bootstrap účet; jde o alternativní postupy.
4. Ověřit živou databázi: nastavit `RUN_SUPABASE_TESTS=1` a `DISPOSABLE_SUPABASE_TEST_URL` na přesnou URL tohoto testovacího projektu. Spustit `tests/live-supabase.test.ts`. Test vytvoří další účty a záznamy `TEST-`; nic nemaže.
5. Vercel: nahrát projekt `vyrobni-system`, Next.js build `pnpm build`. Nastavit serverové proměnné a `APP_ORIGIN` přesně na finální HTTPS původ. Bootstrap a demo hesla do hostingu nepatří. `.vercelignore` vylučuje lokální tajemství, cache a snímky obrazovky.
6. Na cílovém hostingu ověřit přihlášení dvou pracovníků, potvrzení, historii, zamítnutí neoprávněné opravy, opravu vedoucím, CSV/PDF a odhlášení. Ověřit též mobilní zobrazení.
7. Teprve po výsledku testů uvést, co skutečně funguje. Firemní pilot vyžaduje schválené plány a provozní pravidla; veřejně nesdílet skutečná zaměstnanecká data.

## Záložní ukázka bez databáze

Soukromý statický náhled je nasazený na https://vyrobni-pruvodka-demo-dk.resolutesalamander8.chatgpt.site přes Sites. Obsahuje fiktivní data a zakázané zápisy. Zdroj je v sousedním projektu `prezentace-vyroby`. Je vhodný k předvedení rozhraní, nikoli jako důkaz ověřené živé evidence.

Ověřeno 20. 11. 2026: statický build, TypeScript a prohlížení v desktop Chrome a mobilním WebKitu; žádné výrobní API požadavky. Nasazení Sites vrátilo `succeeded`. Přístup pouze vlastníka.
