# Ověření implementace

Aktualizace ověření: 21. listopadu 2026, Europe/Prague. Implementace a první kontrola proběhly 19. listopadu 2026. Aplikace je nyní nasazená na Vercelu, připojená k samostatnému Supabase projektu `edp` a chráněná přihlášením vlastníka Vercel. Všechny výrobní záznamy a účty jsou fiktivní; nejde o spuštěný firemní provoz.

## Provedené kontroly

| Kontrola | Výsledek | Skutečný rozsah |
| --- | --- | --- |
| TypeScript strict (`pnpm typecheck`) | Prošlo | Aplikace, skripty, testy |
| Vitest (`pnpm test`) | 25 prošlo | PostgreSQL/PGlite migrace + unit + PDF; 4 opt-in živé testy prošly samostatně |
| Produkční build (`pnpm build`) | Prošlo | Next.js 16.4.6, webpack |
| Playwright | 24 / 24 prošlo | 8 scénářů × desktop Chromium, mobilní Chromium (Pixel 7), mobilní WebKit (iPhone 13) |
| PDF vizuální kontrola | Prošlo | Český font, delší důvod opravy, 3 stránky, zalomení a číslování |
| Produkční závislosti (`pnpm audit --prod --audit-level high`) | Bez známých zranitelností | Kontrola registru 19. 11. 2026, nikoli náhrada bezpečnostního auditu |
| Skutečný Supabase Auth / PostgREST | 4 / 4 prošlo | Hostovaný testovací projekt, role, opravy a souběh nezávislých spojení |
| Lokální Next.js + hostovaný Supabase | Prošlo | Skutečné HTTP přihlášení čtyř relací, předání mezi pracovníky, konflikt, oprava, exporty a odhlášení |
| Hostovaný Vercel + Supabase | Prošlo | Přihlášení, potvrzení a zachování po obnovení, archivace, PDF/CSV, odhlášení a následné 401 |
| Fyzický iPhone / Android a instalace na plochu | Neprovedeno | Ověřeny browser engines a emulované velikosti, nikoli fyzický hardware |

## Povinné scénáře A–H

| Scénář | Důkaz a hranice |
| --- | --- |
| A – dvě směny | Databázový test používá dva odlišné ověřené testovací Auth kontexty a ověřuje autora i směnu listů 3–7. Browser historie ukazuje oba autory. Skutečná přihlášení a předání mezi pracovníky ověřila živá sada a HTTP smoke test. |
| B – dva automaty | SQL test ověřuje, že potvrzení AUTO-001 nemění stav AUTO-002. |
| C – neoprávněná oprava | RPC volané jako WORKER vrací SQLSTATE 42501. |
| D – oprava vedoucím | Bez důvodu zamítnuto; s důvodem vzniká REOPEN, původní COMPLETE zůstává, následné potvrzení přidá další událost. |
| E – souběh | PGlite ověřuje dva konkurenčně odeslané, uvnitř jednoho enginu serializované požadavky: jedna úspěšná událost, jedna duplicita. Skutečný závod dvou nezávislých PostgREST spojení následně prošel v `live-supabase.test.ts`; HTTP smoke test aplikace ověřil odpovědi 200/409. |
| F – výpadek připojení | Ve všech třech browser projektech přerušený mutační požadavek nezmění list na hotový. Samostatný test ověřuje offline navigaci přes skutečný service worker. |
| G – ochrana administrace | WORKER nemůže zapisovat přímo do chráněných tabulek ani volat administrátorské RPC; UI nemá administrační ovládání. Skutečný Next.js endpoint odmítá cizí Origin. |
| H – verze plánu | Zveřejněná verze a její listy odmítají změny; nová verze nezmění template_id původního automatu, cizí list nelze potvrdit. |

Dále: atomický rollback stavu při selhání zápisu události, archivace a obnova, neaktivní/anon přístup, validita vazeb poznámek a závad, audit řešení závad, odvození dokončení a completed_at, append-only události, limiter, odmítnutí staré relace po resetu i s obnoveným JWT, audit při zneplatnění vlastní admin relace, ochrana CSV exportu, duplicitní importy, textová čísla listů a odmítnutí podvrženého actor ID.

## Jak fungují testy

`tests/database.test.ts` načte **produkční SQL migraci** do PGlite. Vytvoří pouze testovací náhradu schématu `auth` s uživateli, sessions a funkcemi pro JWT claims. SQL se provádí pod skutečnou PostgreSQL rolí `authenticated`; pravidla nejsou přepsaná do JavaScriptu. Jde o důkladné ověření databázových pravidel, nikoli celého Supabase serveru.

`tests/e2e/workflow.spec.ts` používá odpovědi API pod kontrolou testu. Tím lze přesně simulovat chybu spojení, konflikt a odpověď po úspěšném zápisu. Service worker je pro tyto mockované testy blokován, aby zejména WebKit neobešel interceptory. `pwa.spec.ts` ho naopak povoluje a testuje skutečný síťový fallback.

`tests/live-supabase.test.ts` je opt-in sada pro skutečné Auth, PostgREST a více spojení. Vyžaduje Supabase s aplikovanou migrací a `RUN_SUPABASE_TESTS=1`. Vzdálený testovací projekt navíc vyžaduje shodnou hodnotu `DISPOSABLE_SUPABASE_TEST_URL`. Čtyři testy prošly samostatně nad hostovaným testovacím projektem; při běžném `pnpm test` zůstávají opt-in.

## Opravy z ověřování

- Pro sestavení byl zvolen webpack režim, protože sandbox bránil Turbopacku v otevření pomocného portu.
- Síťové chyby jsou v češtině sjednocené pro Chromium i WebKit; rozhraní neoznamuje neuložené potvrzení jako hotové.
- Pozdní čtecí odpovědi nemohou přepsat novější data po mutaci nebo odhlášení.
- Chyby formulářů jsou viditelné i uvnitř otevřeného modálního dialogu.
- Reset přístupu kontroluje původní Auth session, nikoli jen čas posledního JWT.
- Audit resetu vlastního administrátorského účtu se zapisuje pod již ověřeným autorem ve stejné transakci.
- PDF má dostatečný odstup titulku od hlavičky a nadpis závad drží s navazujícím obsahem.
- CSV zachovává označení automatu a verzi plánu i před první výrobní událostí.
- Sekce ukazují počet hotových povinných listů; formulář řešení závady ověřuje povolený stav i na klientovi.

## Ukázky

`docs/screenshots/desktop-demo.png` a `docs/screenshots/iphone-demo.png` zachycují skutečně vykreslenou aplikaci s testovacími API odpověďmi. Neprokazují připojení k Supabase. PDF vzorek vzniká při `pnpm test` v `output/pdf/demo-pruvodka.pdf`.

Před pilotem zbývá ruční ověření administrátorského resetu a deaktivace se skutečnou Auth relací, záloha/obnova a kontrola instalace na skutečných telefonech. Živá sada a přihlášení/odhlášení již prošly. Dodat se musí ověřené originální výrobní plány a interně schválená konfigurace.

## Doplnění: lokální náhled hlavní stránky (20. 11. 2026)

Na žádost o prohlédnutí hlavní stránky byla přidána vývojová cesta `/nahled` s fiktivními daty. Výrobní API ani autentizaci nevolá, zápisy jsou vypnuté a v produkčním režimu je cesta zakázaná (404). Pro tento doplněk prošla typová kontrola a 3 cílené browser testy: desktop Chromium, mobilní Chromium a iPhone/WebKit. Testy ověřují otevření přehledu, průvodky, předání směny, zakázané potvrzování a nulové požadavky na `/api/`. Předchozí výsledky sestavení a plné sady výše se vztahují k verzi před přidáním náhledu.

## Doplnění: online aplikace (21. 11. 2026)

- URL: https://edp-vyrobni-system.vercel.app; nasazení Vercel ve stavu READY, produkční build prošel.
- Supabase `edp`: aplikovaná migrace, všech 13 veřejných tabulek má RLS, veřejná registrace vypnutá.
- V prohlížeči prošlo přihlášení administrátora, potvrzení listu testovacího automatu, zachování stavu po obnovení a archivace. Snímek hlavní stránky: `docs/screenshots/online-hlavni-stranka.jpg`.
- `output/verification/live-app.json` zachycuje úplný HTTP smoke test místního Next.js proti hostovanému Supabase; skutečný víceuživatelský tok, opravy, historie a exporty.
- `output/verification/hosted-check.json` zachycuje přímý HTTPS test nasazené aplikace: login 200, PDF 200 (12 763 bajtů, ověřen podpis `%PDF`), CSV 200 s identifikátorem testovacího automatu, logout 200, následný přístup 401. Vzorky jsou v `hosted-export.pdf` a `hosted-export.csv` ve stejné složce.
- Dočasný automatizační přístup byl po testu odvolán. `output/verification/hosted-protection.json` potvrzuje nulový počet těchto přístupů, ochranu všech nasazení a přesměrování anonymního požadavku na přihlášení Vercel (302).

Výsledek: připravené funkční prostředí pro prezentaci s fiktivními daty. Fyzické telefony, obnova záloh, schválené výrobní plány a firemní akceptace nejsou tímto ověřením nahrazeny.
