# Výrobní systém – elektronická průvodka

Samostatná mobilní aplikace pro evidenci montážních operací. České rozhraní, Next.js App Router, TypeScript strict, React, Tailwind, shadcn/ui Button, Supabase Auth + PostgreSQL, Zod a React Hook Form. Neobsahuje sledování zaměstnanců ani offline frontu zápisů.

## Co je implementováno

- Přihlášení osobním číslem a heslem; účty zakládá administrátor. HttpOnly relace, odhlášení, distribuované omezení přihlašování, deaktivace a administrátorský reset hesla.
- Role WORKER / SUPERVISOR / ADMIN v API **i v databázi**. Klient nemá právo přímo zapisovat do tabulek.
- Vyhledávání a filtry automatů, pozice, sekce, jednotlivé listy, odvozený průběh povinných listů, autoři a časy.
- Atomické potvrzení a historická událost, ochrana před souběžným přepsáním, opravy vedoucím s důvodem, úplná historie.
- Předávání směn, volitelně ručně vybraná směna, závady s příčinou a nápravou, historie řešení pro vedoucí.
- Správa automatů, archivace/obnova; výrobní stav se automaticky odvozuje z listů. Nelze ručně označit nehotový automat jako hotový.
- Editor návrhů šablon, import CSV s validací a náhledem, zveřejnění, kopie do nové verze. Použitá verze zůstává neměnná.
- Přehled výroby, historie filtrovaná automatem, pozicí, konkrétním listem, pracovníkem a pražským kalendářním obdobím.
- Export CSV (UTF-8 BOM, středník, ochrana před formula injection) a PDF s vloženým českým fontem. Export pro vedoucí a administrátory.
- PWA manifest, ikony, standalone, bezpečná stránka při výpadku internetu. Přihlášené obrazovky a data se neukládají do service-worker cache.
- Konfigurace názvů směn a retenční lhůty; audit správy účtů, šablon, automatů, závad a nastavení.

Na tomto Macu s již nainstalovanými závislostmi lze otevřít `Spustit-lokalne.command` a zobrazit aplikaci na `http://localhost:3000`. Skript využije dostupný Node.js nebo bundled runtime Codexu. Tento pracovní adresář už má připojený samostatný testovací Supabase; při nové instalaci postupujte podle konfigurace níže.

## Prohlédnutí hlavní stránky bez databáze

Po spuštění `pnpm dev` nebo `Spustit-lokalne.command` otevřete **http://localhost:3000/nahled**. Jde o označený náhled s fiktivními daty: funguje navigace, vyhledávání, průvodky a historie. Výrobní zápisy jsou vypnuté, nevytváří se relace ani se nevolá výrobní API. V produkčním režimu (`pnpm start`) vrací tato cesta 404. Skutečná evidence na `/` stále vyžaduje přihlášení a Supabase.

## Rychlé spuštění – úplně lokálně

Potřebujete Node.js 22 nebo novější, pnpm 11.25.0 a běžící Docker Desktop nebo kompatibilní Docker engine. Závislosti jsou přesně verzované a lockfile je součástí projektu.

```sh
cd vyrobni-system
corepack enable
corepack prepare pnpm@11.25.0 --activate
pnpm install --frozen-lockfile
pnpm db:start
```

`pnpm db:start` spustí lokální Supabase. Pokud migrace nebyla aplikována při prvním startu, na **prázdném lokálním projektu** spusťte `pnpm db:reset`. Reset smaže lokální databázi; nikdy jej nespouštějte nad daty, která chcete zachovat.

```sh
cp .env.example .env.local
pnpm exec supabase status
```

Do `.env.local` vložte URL, anon key a service_role key z **vlastního lokálního** Supabase. Soubor nikam neposílejte a necommitujte. Nastavte:

| Proměnná | Použití |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Například `http://127.0.0.1:54321` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Veřejný projektový klíč, oprávnění omezují JWT a RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Pouze server a lokální správcovské skripty |
| `AUTH_MAPPING_SECRET` | Náhodné tajemství alespoň 32 znaků pro HMAC mapování osobních čísel |
| `APP_ORIGIN` | Přesný původ aplikace, pro návod `http://localhost:3000` |

Náhodné tajemství vygenerujete příkazem `openssl rand -hex 32`. Jeho změna zneplatní mapování přihlašovacích jmen; uchovávejte zálohu v trezoru tajemství. Nepřepínejte bez migrace Auth identit.

### Varianta A: fiktivní testovací výroba

Na prázdné databázi nastavte vlastní `DEMO_PASSWORD` (alespoň 12 znaků), potom:

```sh
pnpm seed
pnpm dev
```

Otevřete **http://localhost:3000**. Použijte stejné `DEMO_PASSWORD` a některé z čísel:

| Číslo | Role |
| --- | --- |
| 9000 | Demo administrátor |
| 9001 | Demo vedoucí |
| 1024 | Demo pracovník A |
| 1057 | Demo pracovník B |
| 1068 | Demo pracovník C |

Seed založí 3 fiktivní automaty (rozpracovaný, čekající a dokončený), 4 pozice, 9 sekcí, 23 listů, potvrzení dvou pracovníků, poznámku a závadu. Nejde o přepis skutečných výkresů. Skript je standardně omezený na localhost, stávající výrobu nemaže a při opakovaném spuštění ji odmítne přepsat. Při částečném selhání použijte nový prázdný lokální projekt nebo záměrný lokální reset.

### Varianta B: prázdná evidence

Namísto seedu nastavte `BOOTSTRAP_EMPLOYEE_NUMBER` a vlastní `BOOTSTRAP_PASSWORD` (min. 12 znaků):

```sh
pnpm bootstrap
pnpm dev
```

Bootstrap funguje jen bez existujících profilů. Potom účty vytvářejte v administraci. `BOOTSTRAP_PASSWORD` odstraňte z `.env.local`. **Bootstrap a demo seed jsou alternativy, nespouštějte je za sebou.**

Aplikace bez Supabase konfigurace funguje jako informační přihlašovací obrazovka a jasně uvádí, co chybí. Nevytváří lokální náhražku databáze ani smyšlené přihlášení. Pro plné používání je připojení nezbytné.

## Připojení k vlastnímu hostovanému Supabase

1. Založte samostatný prázdný projekt. Do databáze aplikujte `supabase/migrations/202611190001_core.sql` přes SQL editor nebo standardní Supabase migrace.
2. V Auth nastavení **vypněte veřejnou registraci** a nepovolujte další přihlašovací providery. Lokální `config.toml` to již obsahuje; hostovaný projekt jeho nastavení automaticky nepřebírá.
3. Nastavte serverové proměnné. `APP_ORIGIN` musí přesně odpovídat původu, odkud aplikaci otevíráte. `localhost` a `127.0.0.1` jsou různé původy.
4. Bootstrapem vytvořte prvního administrátora. Demo seed na vzdáleném projektu je záměrně vypnutý; případné `ALLOW_REMOTE_DEMO_SEED=yes` používejte výhradně v izolovaném testovacím projektu.
5. Před pilotem proveďte integrační a bezpečnostní ověření, nastavte zálohy, interní přístup přes HTTPS a pravidla zpracování údajů.

K 21. 11. 2026 je aplikace nasazená na [edp-vyrobni-system.vercel.app](https://edp-vyrobni-system.vercel.app) a připojená k oddělenému Supabase projektu `edp` v Evropě. Obsahuje výhradně fiktivní účty a výrobu. Přístup vyžaduje přihlášení vlastníka Vercel a následně účet aplikace; lokální přístupové údaje jsou v ignorovaném `output/PRISTUP-K-PREZENTACI.txt`. Prošly také 4 živé Supabase testy, HTTP ověření aplikace a online PDF/CSV. Podrobnosti a hranice ověření jsou v `docs/OVERENI.md`.

## Architektura a bezpečnostní hranice

```text
Prohlížeč / PWA
  └── Next.js Route Handlers (HttpOnly session, Origin check, Zod)
        ├── Supabase Auth (getUser, server-side cookies)
        └── Supabase PostgREST + uživatelský JWT
              ├── RLS: čtení pouze aktivní ověřenou relací
              └── SECURITY DEFINER RPC: role + validace + transakce
                    ├── machine_item_state
                    └── completion_events (append-only)
```

Frontend se nepřipojuje přímo k Supabase a nemá Auth tokeny v JavaScriptu. `@supabase/ssr` obnovuje cookies v Route Handlerech; serverové komponenty zde přihlášená data nenačítají, takže není potřeba samostatný Proxy obnovovač. Každý chráněný endpoint používá `auth.getUser()` a databázový `current_actor()`.

Osobní číslo se na serveru převádí HMAC-SHA256 na interní adresu `@employees.invalid`. E-mail se nepoužívá k doručování ani veřejnému seznamu zaměstnanců. Přihlášení má společnou chybovou zprávu a databázově sdílený limit 10 pokusů / účet / 15 minut a 100 pokusů / instalaci / 15 minut; navíc platí limit Supabase Auth. Neukládají se IP adresy ani otisky zařízení. Při větším počtu pracovníků musí správce přiměřeně upravit globální limit.

Deaktivace se ověřuje v API i při každém RLS/RPC přístupu. Reset hesla zneplatní staré JWT a také původní `auth.sessions.created_at`; obnovení access tokenu staré relace nepomůže. Po resetu nebo reaktivaci se uživatel přihlásí znovu. Kvůli sekundovému rozlišení `iat` může bezprostřední přihlášení ve stejné sekundě vyžadovat zopakování. Auth password reset a databázový audit jsou dvě služby: při selhání změny hesla po zneplatnění relace UI jasně řekne, že reset je potřeba zopakovat.

`record_completion` zamyká řádek automatu, ověří členství listu v jeho neměnné šabloně, zkontroluje stav, zapíše aktuální potvrzení i historickou událost a přepočítá stav. Vše ve stejné transakci. Zámek automatu serializuje i potvrzování různých listů stejného automatu – jednoduchá a spolehlivá volba pro ruční montáž. Nové údaje se zobrazí až po odpovědi serveru a následném načtení. Při neurčitém síťovém výsledku UI požaduje obnovu přehledu; automaticky neopakuje mutace.

Klient neposílá autora, identita se odvozuje z `auth.uid()`. Tabulky nemají zápisová práva pro `anon` ani `authenticated`; mutace procházejí rolově kontrolovanými funkcemi s pevným `search_path`. Historické tabulky navíc chrání triggery proti UPDATE/DELETE. Zveřejněné šablony mají databázovou ochranu proti změnám. Service-role klíč slouží jen k Auth Admin API a login limiteru; běžné výrobní operace ho nepoužívají.

Provozní komunikace musí používat HTTPS. CSP, zákaz iframe a omezení citlivých browser oprávnění jsou v `next.config.ts`. Inline skripty Next.js jsou povoleny; před vyšší úrovní zabezpečení lze přejít na nonce CSP. Není zde analytika ani geolokace. Přístup serverového správce/PostgreSQL vlastníka je mimo ochranu proti běžným uživatelům; ten dokáže změnit samotnou databázi a musí podléhat interním pravidlům.

## Výrobní plány a CSV

Postup v `docs/VYROBNI-PLANY.md`. Názvy a listy nejsou pevně ve frontendu: čtou se z databáze. Čísla listů a výkresů jsou text. Interní UUID rozlišuje stejné číslo listu v různých sekcích. `scripts/demo-plan.ts` slouží výhradně k fiktivnímu seedu a testům.

V administraci můžete přidávat/editovat řádky, nahrát CSV, prohlédnout náhled a teprve potom import použít. Uložení vytváří návrh, zveřejnění je samostatný krok. Nová verze se vytvoří kopií; historické automaty se nepřevazují. Nejvýše 2000 listů / verze, CSV nejvýše 1 MB. Čísla ukládejte v tabulkovém editoru jako **text**, jinak může již editor odstranit úvodní nuly.

## Testování

Bez Supabase a Dockeru:

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium webkit
pnpm test:e2e
```

Vitest spouští skutečnou migraci nad PostgreSQL WASM (PGlite), nikoli přepsanou JS imitaci pravidel. PGlite nemá nezávislá souběžná databázová spojení; proto je skutečný víceklientský souběh v dodatečné opt-in sadě.

Playwright testuje desktop Chromium, Pixel 7/Chromium a iPhone 13/WebKit. Výrobní UI testy záměrně mockují API odpovědi a blokují service worker, aby zachycení požadavků bylo deterministické. Samostatný PWA test service worker povoluje a ověřuje offline stránku. V žádném případě nejde o náhradu testu živé autentizace.

Na **izolovaném testovacím Supabase** s aplikovanou migrací (pro vzdálený projekt navíc nastavte `DISPOSABLE_SUPABASE_TEST_URL` přesně na jeho URL):

```sh
RUN_SUPABASE_TESTS=1 node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/live-supabase.test.ts
```

Tato sada zakládá fiktivní účty a záznamy s náhodným prefixem `TEST-`. Ověří Supabase Auth, PostgREST, worker oprávnění, opravy a závod dvou nezávislých HTTP spojení. Záznamy záměrně nemaže, protože historie je neměnná; pro čistý další běh použijte nový lokální projekt nebo záměrný reset.

`CHROME_PATH` volitelně nastaví konkrétní lokální Chrome. `PLAYWRIGHT_BROWSERS_PATH` lze použít pro projektovou cache. Testy potřebují volný port 3000. Při běžícím vlastním serveru se ujistěte, že je to testovací instance; pro deterministický samostatný start nastavte `CI=1`.

## Provoz, PWA a nasazení

Postup pro oddělené online testovací prostředí a záložní prezentační ukázku je v [docs/NASAZENI-PREZENTACE.md](docs/NASAZENI-PREZENTACE.md).

```sh
pnpm build
pnpm start
```

Build používá standardní Next.js webpack režim; ten byl ověřen i v omezeném prostředí, kde Turbopack nemohl otevřít interní pomocný port. Server je standardně vázaný na `127.0.0.1`, před něj patří HTTPS reverzní proxy v interní síti. Pro test na telefonu použijte zabezpečený interní HTTPS původ s odpovídajícím `APP_ORIGIN`; service worker vyžaduje secure context. Na iOS: Safari → Sdílet → Přidat na plochu. Na Androidu: nabídka prohlížeče → instalace aplikace.

Nedochází k veřejnému nasazení ani automatickému zřízení skutečných zaměstnanců. Zálohujte databázi i mapovací tajemství; otestujte obnovu. Povinné schválení firemního používání, informování zaměstnanců a konkrétní retenční politika jsou předmětem interního zavedení.

## Známá omezení a zbývající provozní ověření

- Testovací Supabase je připojený; živé přihlášení a víceklientský souběh jsou ověřené. Před firemním pilotem zbývají schválené originální výrobní plány, ruční ověření resetu/deaktivace skutečnou Auth relací a obnova ze zálohy. Reset/deaktivace jsou zatím ověřené databázovými testy.
- Není implementováno offline potvrzování, fotografie ani přílohy. Jsou mimo rozsah první verze.
- Retenční lhůta je uložená a auditovaná konfigurace. Automatické mazání historických záznamů není zapnuté; retenční job musí vzniknout podle schválených pravidel včetně záloh a zákazu ztráty dohledatelnosti.
- Verze 1 načítá přehled v dávkách všech dostupných záznamů, obnovuje jej po zápisu, po návratu do okna a každých 30 sekund. Pro rozsáhlý provoz přidejte serverové filtry/paginaci a realtime; exporty a přehled nejsou jedním izolovaným databázovým snapshotem.
- PDF zobrazuje aktuální stav, historii potvrzení/oprav, poznámky a aktuální řešení závad. Historie změn řešení závad je navíc v UI/auditu. CSV je export úplné historie potvrzení a oprav, nikoli celá záloha databáze.
- Reset hesla nepředává heslo e-mailem a nevyžaduje jeho změnu při příštím přihlášení. Správce předává nové heslo ověřenému uživateli interně. MFA/SSO není součást první verze.
- Ověřeny jsou emulované velikosti a browser engines; instalaci a ergonomii potvrďte také na fyzickém iPhonu a Androidu.

## Soubory a dokumentace

- `src/app/api/` – chráněné endpointy, login/logout, exporty
- `src/components/` – pracovní přehled, průvodka, administrace
- `src/lib/` – validace, CSV/PDF, výpočty, serverová integrace Supabase
- `supabase/migrations/` – schéma, RLS, transakční funkce a triggery
- `scripts/` – první administrátor a fiktivní testovací data
- `tests/` – unit, databázové, opt-in živé a browser testy
- `docs/OVERENI.md` – skutečně provedené kontroly a jejich hranice
- `docs/VYROBNI-PLANY.md` – práce s dodanými obrázky a doplnění ověřených plánů
- `docs/ARCHITEKTURA.md` – databázové vazby a rozhodnutí

Oficiální dokumentace ověřená při implementaci: [Next.js instalace](https://nextjs.org/docs/app/getting-started/installation), [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs), [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Next.js PWA](https://nextjs.org/docs/app/guides/progressive-web-apps). Verze použitých balíčků jsou v `package.json` a `pnpm-lock.yaml`. Noto Sans je distribuován s OFL licencí v `public/fonts/OFL.txt`.
