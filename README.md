# EDP – elektronická výrobní průvodka

Soukromý zdrojový archiv aplikace pro evidenci montáže, včetně samostatné prezentační ukázky. Firma projekt nepřijala; k 28. 11. 2026 slouží jako výukový a portfoliový projekt. Obsahuje pouze fiktivní seed dat.

- [`vyrobni-system/`](vyrobni-system/) – hlavní Next.js aplikace, Supabase migrace, testy a dokumentace.
- [`prezentace-vyroby/`](prezentace-vyroby/) – samostatný statický náhled bez skutečných zápisů.
- [`CLAUDE.md`](CLAUDE.md) – předání kontextu a postup pro pokračování.

## Začátek

```sh
cd vyrobni-system
pnpm install --frozen-lockfile
pnpm dev
```

Požadavky: Node.js 22+ a pnpm 11.25.0. Bez databáze lze otevřít `http://localhost:3000/nahled` (pouze vývojový režim). Plná evidence potřebuje vlastní Supabase a `.env.local` podle `.env.example`; podrobný postup je v [README hlavní aplikace](vyrobni-system/README.md).

Online aplikace: https://edp-vyrobni-system.vercel.app (ochrana Vercel + účet aplikace). Záložní ukázka: https://vyrobni-pruvodka-demo-dk.resolutesalamander8.chatgpt.site/ . Poslední doložené online ověření: 21. 11. 2026; dostupnost při čtení není zaručena.

Repozitář neobsahuje hesla, klíče, databázové zálohy, místní relace nástrojů, instalované závislosti ani buildy. GitHub archiv nenahrazuje zálohu hostované databáze. Stávající lokální soubory s přístupy zůstávají na původním Macu.
