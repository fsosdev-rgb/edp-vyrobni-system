# Architektura a rozhodnutí

## Databázové vazby

```mermaid
erDiagram
  profiles ||--o{ completion_events : actor
  plan_templates ||--o{ plan_positions : contains
  plan_positions ||--o{ plan_sections : contains
  plan_sections ||--o{ plan_items : contains
  plan_templates ||--o{ machines : fixed_version
  machines ||--o{ machine_item_state : current_state
  plan_items ||--o{ machine_item_state : sheet
  machines ||--o{ completion_events : history
  plan_items ||--o{ completion_events : sheet
  machines ||--o{ handover_notes : notes
  machines ||--o{ issues : problems
  profiles ||--o{ handover_notes : author
  profiles ||--o{ issues : reporter
  profiles ||--o{ audit_events : actor
```

`profiles.auth_user_id` odkazuje na Supabase `auth.users`. ID profilu a Auth ID jsou záměrně dvě odlišné hodnoty. Události odkazují na profil; současný autor je vždy nalezen přes ověřené `auth.uid()`. Účet se deaktivuje, nemaže, aby se zachovala dohledatelnost.

`machine_item_state` má UNIQUE(machine_id, plan_item_id). Záznam vzniká až při prvním potvrzení. Chybějící řádek znamená nedokončeno. Oprava nechá řádek ve stavu PENDING a odstraní jeho aktuální completed_by/completed_at; původní autor i čas zůstanou v události COMPLETE, oprava přidá REOPEN a nové potvrzení přidá další COMPLETE.

## Kritické transakce

`record_completion`:

1. `current_actor()` ověří účet, roli a původní Auth relaci.
2. Oprava navíc vyžaduje vedoucího/administrátora a důvod 3–2000 znaků.
3. Zamkne automat `SELECT ... FOR UPDATE`; zámek sdílí archivace.
4. Odmítne archivovaný automat a cizí list.
5. Ověří aktuální stav; duplicita má SQLSTATE 23505 a API HTTP 409.
6. Zapíše stav i událost, přepočítá povinné listy a stav automatu.
7. Commit je jediným okamžikem úspěchu. Jakákoli výjimka vrátí všechny změny.

`save_template` zamyká návrh a nahrazuje jeho hierarchii v jedné transakci. Zveřejnění používá stejný zámek. Draft není možné vybrat pro automat, takže přegenerování UUID v draftu neporuší výrobní historii. Po zveřejnění trigger zakazuje změnu hierarchie, včetně přesunu listu do jiné šablony.

`manage_profile` zamyká správu účtů advisory zámkem a odmítne odebrání vlastního administrátorského přístupu. Autor nemůže sám sobě změnit roli na nižší ani se deaktivovat. Změny rolí se vyhodnocují z databáze, nikoli ze zastaralého JWT claimu.

## API

| Endpoint | Účel |
| --- | --- |
| POST `/api/auth/login` | Osobní číslo, heslo, HMAC identita, sdílený limiter |
| POST `/api/auth/logout` | Odhlášení aktuálního zařízení |
| GET `/api/data` | Autorizovaná data pro pracovní rozhraní, no-store |
| POST `/api/actions` | Striktní discriminated union validace a role, poté odpovídající RPC |
| GET `/api/export/:id?format=csv\|pdf` | Export konkrétního automatu pro vedoucí a administrátory |

Každá mutace vyžaduje správný Origin a JSON. Nepřijímá klientské actor ID. Přímý REST zápis do tabulek je zakázaný i při obejití Next.js. Bezpečnostní testy proto zahrnují SQL pod rolí authenticated, nikoli jen viditelnost tlačítek.

## Vědomé volby

- Šablony a jejich výkresy se načítají z databáze. Fiktivní seznamy pouze v seed/test kódu.
- Uživatel vybírá směnu nebo „Bez označení“. Není předpokládán firemní rozvrh.
- Timestamps jsou PostgreSQL timestamptz, API vrací UTC; zobrazení používá Europe/Prague. Denní filtry respektují pražské datum.
- Výrobní stav je odvozený; ruční správa stavu je archivace/obnova. Ruční „Dokončeno“ by porušovalo invarianty.
- Čtení všech profilů umožňuje identifikovat autory i po deaktivaci. Nejsou uloženy kontaktní údaje, geolokace ani osobní výkonnostní metriky.
- PWA funguje jen s online zápisem. Service worker neukládá výrobní data a při nedostupné navigaci poskytne pouze neutrální offline informaci.
- Nastavení retence není samo o sobě oprávnění mazat neměnnou historii. Retenční zpracování a zálohy vyžadují samostatné provozní rozhodnutí.
- Lokální ověření SQL přes PGlite používá skutečný PostgreSQL engine, testovací schéma `auth` a testovací claims. Nenahrazuje skutečný GoTrue/Supabase Auth; pro něj existuje opt-in živá sada.
