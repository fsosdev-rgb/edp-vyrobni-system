# Předání projektu – 28. 11. 2026

## Kontext

Uživatel Daniel navrhl elektronickou evidenci montáže podle papírových výrobních plánů. Firma aplikaci nepřijala; projekt je nyní určený pro učení a portfolio. Baví ho především návrh chování aplikace a rozcházení technických věcí. Komunikujte česky, vysvětlujte konkrétně a nepovažujte prezentační prostředí za schválený ostrý provoz.

## Struktura a první čtení

Hlavní aplikace je `vyrobni-system/`, samostatná statická ukázka `prezentace-vyroby/`. Obě jsou v repozitáři jako skutečné soubory, nikoli submoduly. Před úpravami hlavní aplikace přečtěte její `AGENTS.md`, `README.md` a `docs/ARCHITEKTURA.md`. Výsledky testů: `docs/OVERENI.md`; nasazení: `docs/NASAZENI-PREZENTACE.md`; nejasnosti originálních plánů: `docs/VYROBNI-PLANY.md`.

Next.js App Router + TypeScript strict + React, Supabase Auth/Postgres/RLS. Přesné verze v package.json a lockfile; neaktualizujte je bez důvodu. Role WORKER/SUPERVISOR/ADMIN se vynucují v serverovém API i SQL. Osobní číslo se mapuje přes HMAC na interní Auth adresu. Zápisy probíhají přes transakční RPC; stav a neměnná historie vznikají současně. Zveřejněné výrobní šablony jsou verzované a neměnné.

## Spuštění a ověření

Z adresáře `vyrobni-system`: `pnpm install --frozen-lockfile`, `pnpm dev`. Náhled bez databáze: `/nahled`, v produkci 404. Plné prostředí vyžaduje vlastní `.env.local` podle `.env.example` a aplikovanou SQL migraci. Postup seedu/bootstrappingu je v README; neresetujte existující databázi.

Běžné kontroly: `pnpm typecheck`, `pnpm test`, `pnpm build`. Browser testy: `pnpm test:e2e` po instalaci příslušných Playwright browserů. Živé testy jsou opt-in, vytvářejí testovací účty/data; spouštět pouze na izolovaném projektu s výslovně nastavenou DISPOSABLE_SUPABASE_TEST_URL. Nejde o běžný test proti ostré výrobě.

Doložené výsledky (19.–21. 11. 2026): 25 unit/databázových/exportních testů, 4 živé Supabase testy, 24 browser testů a 3 testy náhledu; build a strict TypeScript prošly. Online login, potvrzení, obnovení stavu, archivace, PDF/CSV a logout byly ověřené. Mockované browser testy nejsou důkazem skutečné Auth. Tyto výsledky se po změnách musí přiměřeně ověřit znovu.

## Hostování a tajemství

Aplikace: https://edp-vyrobni-system.vercel.app . Vercel tým `edp17`, projekt `edp-vyrobni-system`; Supabase projekt `edp`. Online prostředí obsahuje fiktivní data, registrace je vypnutá. Posledně ověřená ochrana Vercel platí pro všechna nasazení. Jiný Vercel účet uvidí žádost o přístup; není to chyba aplikace. Dočasný automatizační bypass byl odvolán.

Tajemství nejsou v Gitu. Na původním Macu zůstává `vyrobni-system/.env.local` a ignorovaný `vyrobni-system/output/PRISTUP-K-PREZENTACI.txt`. Nevypisujte jejich obsah do chatu/logů ani jej necommitujte. AUTH_MAPPING_SECRET je součást mapování účtů; neměnit bez migrace identit. Přenos kódu není přenos databáze nebo účtů Vercel/Supabase. Lokální propojení Vercel a přihlášení CLI se obnovují zvlášť.

## Známé hranice

- Není dokončen nezávislý bezpečnostní audit/pentest. CSP ještě povoluje inline skripty; vhodné zpřísnění pomocí nonce vyžaduje ověření s daným Next.js.
- Před skutečným provozem ověřit reset/deaktivaci pomocí živé Auth relace, zálohu/obnovu, fyzický iPhone/Android a správu individuálních hesel a MFA správců.
- Pracovníci vidí společný výrobní přehled; nejde o vícefiremní systém s izolací organizací.
- Retence je konfigurace, automatické mazání historie není implementované. Offline potvrzování ani přílohy nejsou součástí první verze.
- Dodané obrázky plánů mají nejasné identifikátory. Fiktivní seed má 23 listů; orientační přepis obrázků 62 řádků, které nejsou automaticky schválenou výrobní šablonou.
- Přehled načítá všechny dostupné záznamy; pro větší provoz bude třeba stránkování/filtry. Globální login limit 100 pokusů za 15 minut je nutné posoudit pro reálnou velikost provozu.

Pokračujte podle nového požadavku uživatele. Není domluvené automatické nasazování, zpoplatnění hostingu ani zveřejnění repozitáře.
