# Převod výrobních plánů

Přiložené čtyři PNG jsou podklady pro informační strukturu. Nejsou označené revizí a nejsou původní technické výkresy. Aplikace je automaticky nepovažuje za schválenou výrobní šablonu. Fiktivní seed používá zřetelné identifikátory `DEMO-*`.

## Orientační čtení dodaných obrázků – vyžaduje kontrolu

| Pozice | Sekce podle obrázku | Viditelné listy |
| --- | --- | --- |
| 1 | Předmontáž – Sokl nízký | 3, 4, 5, 6, 7, 8, 9, 10, 11, 12 |
| 1 | Osvětlení soklu | 2 |
| 1 | Hlavní montáž | 4, 5, 6 |
| 2 | Boční osvětlení levé | 2, 3 |
| 2 | Boční osvětlení pravé | 2, 3 |
| 2 | Zavírání LK levé | 2, 3, 4 |
| 2 | Zavírání LK pravé | 2, 3, 4 |
| 2 | Hlavní montáž | 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 24 |
| 3 | Monitor maska | 2 |
| 3 | Zavírání dveří levé | 2 |
| 3 | Zavírání dveří pravé | 2 |
| 3 | Příbal | 1 |
| 4 | Střední dveře | 2 |
| 4 | Pult | 3, 4, 5, 6, 7, 8, 9, 10 |
| 4 | Hlavní montáž | 25, 26, 27, 28, 29, 30, 31, 32, 33, 34 |

Celkem je na obrázcích čitelných 62 řádků (14 + 25 + 4 + 19). Toto číslo se nepoužívá jako konstanta v aplikaci. Názvy výše jsou orientační, nejsou závazným přepisem názvosloví. Neexistující listy 20, 22, 23 u hlavní montáže pozice 2 se **nedoplňují**.

Zejména ověřte čísla výkresů v pozici 3: snímek obsahuje jak řetězce začínající `410105465`, tak `4101054645`. U osvětlení soklu je `XX`. Tyto rozdíly nelze bez originálů opravovat ani odhadovat. Ponechte návrh jako DEMO nebo nepublikovaný, dokud odpovědná osoba nepotvrdí přesné údaje.

Zdroje: uživatelem přiložené `941534AC-DB44-46E5-819A-DDB136DB1736.PNG` (pozice 1), `27523E92-192E-43CB-A895-9E2CD3598D02.PNG` (pozice 2), `5CC6BE69-241B-4783-841D-B1CEDA70BC24.PNG` (pozice 3), `299BDE16-A345-4C46-9A76-3946653B23DD.PNG` (pozice 4).

## Zavedení ověřeného plánu

1. Odpovědná osoba ověří originální výkresy, revizi, přesné názvy, čísla a seznamy listů včetně povinnosti kroků.
2. Administrátor založí nový návrh nebo novou verzi existující šablony.
3. Importuje CSV s následující hlavičkou (UTF-8, středník nebo čárka; doporučen středník):

```csv
Pozice;Název pozice;Sekce;Název sekce;Číslo výkresu nebo sestavy;Číslo listu;Pořadí;Povinný
1;DEMO pozice;A;DEMO sekce;DEMO-1;003-A;1;ano
```

4. `Pozice`, `Sekce`, výkres a list jsou text, `Pořadí` celé nezáporné číslo. `Povinný` je volitelný sloupec `ano`/`ne`, výchozí je `ano`. Pro jednu pozici musí všechny řádky opakovat tentýž název; pro jednu sekci tentýž název a výkres. Pozice a sekce získají pořadí z prvního vloženého řádku, listy používají vlastní `Pořadí`.
5. Náhled ukáže všechny importované řádky. Teprve „Použít zkontrolované řádky“ přenese návrh do editoru; „Uložit návrh“ uloží databázi.
6. Schválený návrh zveřejněte. Potom jej lze vybrat při založení nového automatu. Po zveřejnění nelze obsah měnit.
7. Změny řešte „Nová verze“. Stávající automaty zůstanou na své původní verzi, nové vyberou novou verzi. Migrace rozpracovaného automatu mezi verzemi záměrně není podporována.

Editor umožňuje i přímé přidání, opravu a odstranění řádků v návrhu. Duplicitní list je zakázaný jen uvnitř stejné sekce; například list `2` v levé a pravé sekci jsou dvě samostatné operace s odlišnými UUID.
