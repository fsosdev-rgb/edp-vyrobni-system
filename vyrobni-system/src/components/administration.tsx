"use client";
import { useState } from "react";
import {
  Plus,
  Copy,
  Upload,
  Download,
  Trash2,
  KeyRound,
  ShieldCheck,
} from "lucide-react";
import { Button } from "./ui/button";
import { Badge, Empty, Field, Message, Modal } from "./shared";
import {
  dateTime,
  roleLabels,
  type Data,
  type Profile,
  type Template,
} from "@/lib/types";
import { parsePlanCsv, planCsv, validateRows } from "@/lib/csv";
import type { PlanRow } from "@/lib/validation";
import type { Mutate } from "./workspace";
const blankRow: PlanRow = {
  position: "",
  position_name: "",
  section: "",
  section_name: "",
  drawing: "",
  sheet: "",
  order: 1,
  name: "",
  required: true,
};
export function templateRows(data: Data, id: string): PlanRow[] {
  return data.positions
    .filter((p) => p.template_id === id)
    .sort((a, b) => a.sort_order - b.sort_order)
    .flatMap((p) =>
      data.sections
        .filter((s) => s.position_id === p.id)
        .sort((a, b) => a.sort_order - b.sort_order)
        .flatMap((s) =>
          data.items
            .filter((i) => i.section_id === s.id)
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((i) => ({
              position: p.position_number,
              position_name: p.name,
              section: s.section_key,
              section_name: s.name,
              drawing: s.drawing_number,
              sheet: i.sheet_number,
              order: i.sort_order,
              name: i.name,
              required: i.is_required,
            })),
        ),
    );
}
function download(text: string, name: string) {
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function Administration({
  data,
  page,
  mutate,
  busy,
}: {
  data: Data;
  page: string;
  mutate: Mutate;
  busy: boolean;
}) {
  const [editor, setEditor] = useState<{
      template: Template | null;
      clone: boolean;
    } | null>(null),
    [publish, setPublish] = useState<Template | null>(null),
    [user, setUser] = useState<Profile | "new" | null>(null),
    [reset, setReset] = useState<Profile | null>(null);
  if (data.me.role !== "ADMIN")
    return <Message error>Nemáte oprávnění k administraci.</Message>;
  if (editor)
    return (
      <TemplateEditor
        data={data}
        template={editor.template}
        clone={editor.clone}
        mutate={mutate}
        busy={busy}
        close={() => setEditor(null)}
      />
    );
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">ADMINISTRACE</div>
          <h1>
            {page === "templates"
              ? "Výrobní šablony"
              : page === "users"
                ? "Zaměstnanecké účty"
                : "Nastavení systému"}
          </h1>
          <p>
            {page === "templates"
              ? "Návrhy, ověřené plány a jejich neměnné verze."
              : page === "users"
                ? "Přístup k výrobní evidenci a uživatelské role."
                : "Směny a pravidla uchovávání výrobních záznamů."}
          </p>
        </div>
        {page === "templates" ? (
          <Button onClick={() => setEditor({ template: null, clone: false })}>
            <Plus size={18} />
            Nová šablona
          </Button>
        ) : page === "users" ? (
          <Button onClick={() => setUser("new")}>
            <Plus size={18} />
            Nový účet
          </Button>
        ) : null}
      </div>
      {page === "templates" && (
        <section className="panel">
          {data.templates.map((t) => (
            <article className="template-card" key={t.id}>
              <div>
                <div className="heading-badges">
                  <Badge tone={t.status === "PUBLISHED" ? "green" : "orange"}>
                    {t.status === "PUBLISHED" ? "Zveřejněná" : "Návrh"}
                  </Badge>
                  {t.is_demo && <Badge>DEMO</Badge>}
                </div>
                <h2>
                  {t.name} <span className="muted">v{t.version}</span>
                </h2>
                <p className="muted">
                  {templateRows(data, t.id).length} listů ·{" "}
                  {data.machines.filter((m) => m.template_id === t.id).length}{" "}
                  automatů
                </p>
              </div>
              <div className="actions">
                <Button
                  variant="ghost"
                  onClick={() =>
                    download(
                      planCsv(templateRows(data, t.id)),
                      `sablona-v${t.version}.csv`,
                    )
                  }
                >
                  <Download size={17} />
                  CSV
                </Button>
                {t.status === "DRAFT" ? (
                  <>
                    <Button
                      variant="secondary"
                      onClick={() => setEditor({ template: t, clone: false })}
                    >
                      Upravit návrh
                    </Button>
                    <Button onClick={() => setPublish(t)} disabled={busy}>
                      Zveřejnit
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="secondary"
                    onClick={() => setEditor({ template: t, clone: true })}
                  >
                    <Copy size={17} />
                    Nová verze
                  </Button>
                )}
              </div>
            </article>
          ))}
          {!data.templates.length && (
            <Empty title="Zatím žádné výrobní šablony">
              Vytvořte návrh ručně nebo importem CSV.
            </Empty>
          )}
        </section>
      )}
      {page === "users" && (
        <section className="panel">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Zaměstnanec</th>
                  <th>Role</th>
                  <th>Stav</th>
                  <th>Správa</th>
                </tr>
              </thead>
              <tbody>
                {data.profiles.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.display_name}</strong>
                      <small>Osobní číslo {p.employee_number}</small>
                    </td>
                    <td>{roleLabels[p.role]}</td>
                    <td>
                      <Badge tone={p.is_active ? "green" : "neutral"}>
                        {p.is_active ? "Aktivní" : "Neaktivní"}
                      </Badge>
                    </td>
                    <td>
                      <div className="actions">
                        <Button variant="secondary" onClick={() => setUser(p)}>
                          Upravit
                        </Button>
                        <Button variant="ghost" onClick={() => setReset(p)}>
                          <KeyRound size={17} />
                          Obnovit heslo
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {page === "settings" && (
        <>
          <section className="panel settings-panel">
            <h2>Konfigurace</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                await mutate({
                  action: "settings",
                  retention: Number(f.get("retention")),
                  shifts: String(f.get("shifts"))
                    .split("\n")
                    .map((s) => s.trim())
                    .filter(Boolean),
                });
              }}
            >
              <Field
                label="Názvy směn"
                hint="Každý název na samostatném řádku. Časy začátků se neurčují automaticky."
              >
                <textarea
                  name="shifts"
                  rows={4}
                  defaultValue={data.settings.shifts.join("\n")}
                  required
                />
              </Field>
              <Field
                label="Doba uchování záznamů (dny)"
                hint="Konfigurační pravidlo pro následné schválené retenční zpracování. Aplikace sama výrobní historii nemaže."
              >
                <input
                  type="number"
                  name="retention"
                  min={30}
                  max={36500}
                  defaultValue={data.settings.retention_days}
                  required
                />
              </Field>
              <Button disabled={busy}>Uložit nastavení</Button>
            </form>
          </section>
          <section className="panel">
            <h2>Bezpečnostní a správní události</h2>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Čas</th>
                    <th>Autor</th>
                    <th>Událost</th>
                  </tr>
                </thead>
                <tbody>
                  {[...data.audit]
                    .sort((a, b) => b.created_at.localeCompare(a.created_at))
                    .map((a) => (
                      <tr key={a.id}>
                        <td>{dateTime(a.created_at)}</td>
                        <td>
                          {data.profiles.find((p) => p.id === a.actor_user_id)
                            ?.display_name || "Systém"}
                        </td>
                        <td>
                          {a.entity_type} · {a.action}
                          <details>
                            <summary>Podrobnosti</summary>
                            <pre>{JSON.stringify(a.metadata, null, 2)}</pre>
                          </details>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
      {publish && (
        <Modal title="Zveřejnit výrobní plán" onClose={() => setPublish(null)}>
          <p>
            <strong>
              {publish.name} · verze {publish.version}
            </strong>
          </p>
          <p>
            Po zveřejnění bude tato verze neměnná. Zkontrolujte výkresy, čísla
            listů a jejich povinnost. Další změny se provedou novou verzí.
          </p>
          <Button
            disabled={busy}
            onClick={async () => {
              if (await mutate({ action: "publish", id: publish.id }))
                setPublish(null);
            }}
          >
            Zveřejnit ověřený návrh
          </Button>
        </Modal>
      )}
      {user && (
        <Modal
          title={user === "new" ? "Nový zaměstnanecký účet" : "Upravit přístup"}
          onClose={() => setUser(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const role = String(f.get("role")) as Profile["role"];
              const ok =
                user === "new"
                  ? await mutate({
                      action: "create-user",
                      employee: String(f.get("employee")),
                      name: String(f.get("name")),
                      role,
                      password: String(f.get("password")),
                    })
                  : await mutate({
                      action: "profile",
                      id: user.id,
                      role,
                      active: f.get("active") === "on",
                    });
              if (ok) setUser(null);
            }}
          >
            {user === "new" ? (
              <>
                <Field label="Osobní číslo">
                  <input
                    name="employee"
                    pattern="[A-Za-z0-9\-]{1,24}"
                    maxLength={24}
                    required
                  />
                </Field>
                <Field label="Zobrazované jméno">
                  <input
                    name="name"
                    maxLength={100}
                    required
                    autoComplete="off"
                  />
                </Field>
                <Field
                  label="Počáteční heslo"
                  hint="Minimálně 12 znaků. Předejte zaměstnanci bezpečnou cestou."
                >
                  <input
                    type="password"
                    name="password"
                    minLength={12}
                    maxLength={128}
                    required
                    autoComplete="new-password"
                  />
                </Field>
              </>
            ) : (
              <>
                <p>
                  {user.display_name} · {user.employee_number}
                </p>
                <label className="check-label">
                  <input
                    type="checkbox"
                    name="active"
                    defaultChecked={user.is_active}
                  />
                  Aktivní účet
                </label>
              </>
            )}
            <Field label="Role">
              <select
                name="role"
                defaultValue={user === "new" ? "WORKER" : user.role}
              >
                {Object.entries(roleLabels).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Button className="full" disabled={busy}>
              Uložit účet
            </Button>
          </form>
        </Modal>
      )}
      {reset && (
        <Modal title="Bezpečné obnovení hesla" onClose={() => setReset(null)}>
          <p>
            {reset.display_name} · {reset.employee_number}
          </p>
          <p>
            Stávající relace ztratí přístup k evidenci. Nové heslo předejte
            ověřenému zaměstnanci bezpečnou cestou.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                await mutate({
                  action: "reset-password",
                  id: reset.id,
                  password: String(f.get("password")),
                })
              )
                setReset(null);
            }}
          >
            <Field label="Nové heslo">
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
              />
            </Field>
            <Button disabled={busy}>Změnit heslo a zneplatnit relace</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
function TemplateEditor({
  data,
  template,
  clone,
  mutate,
  busy,
  close,
}: {
  data: Data;
  template: Template | null;
  clone: boolean;
  mutate: Mutate;
  busy: boolean;
  close: () => void;
}) {
  const [name, setName] = useState(template?.name ?? ""),
    [version, setVersion] = useState(
      template
        ? clone
          ? Math.max(
              ...data.templates
                .filter((t) => t.name === template.name)
                .map((t) => t.version),
            ) + 1
          : template.version
        : 1,
    ),
    [demo, setDemo] = useState(template?.is_demo ?? true),
    [rows, setRows] = useState<PlanRow[]>(
      template ? templateRows(data, template.id) : [],
    ),
    [preview, setPreview] = useState<PlanRow[] | null>(null),
    [error, setError] = useState("");
  async function importCsv(file: File) {
    setError("");
    try {
      if (file.size > 1_000_000) throw new Error("CSV může mít nejvýše 1 MB.");
      setPreview(parsePlanCsv(await file.text()));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function edit(
    index: number,
    field: keyof PlanRow,
    value: string | boolean | number,
  ) {
    setRows((old) =>
      old.map((r, i) => (i === index ? { ...r, [field]: value } : r)),
    );
  }
  return (
    <>
      <Button variant="ghost" onClick={close}>
        Zpět na šablony
      </Button>
      <div className="page-heading">
        <div>
          <div className="eyebrow">EDITOR NÁVRHU</div>
          <h1>
            {clone
              ? "Nová verze plánu"
              : template
                ? "Upravit výrobní plán"
                : "Nová výrobní šablona"}
          </h1>
          <p>
            Jeden řádek odpovídá jednomu výrobnímu listu. Stejná čísla listů v
            různých sekcích jsou povolena.
          </p>
        </div>
      </div>
      {error && <Message error>{error}</Message>}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          try {
            validateRows(rows);
            if (
              await mutate({
                action: "template",
                id: clone ? null : (template?.id ?? null),
                name,
                version,
                demo,
                rows,
              })
            )
              close();
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        <section className="panel">
          <div className="form-grid">
            <Field label="Název šablony">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={160}
              />
            </Field>
            <Field label="Verze">
              <input
                type="number"
                min={1}
                required
                value={version}
                onChange={(e) => setVersion(Number(e.target.value))}
              />
            </Field>
          </div>
          <label className="check-label">
            <input
              type="checkbox"
              checked={demo}
              onChange={(e) => setDemo(e.target.checked)}
            />
            Demonstrační šablona – nepoužívat jako ověřený výrobní plán
          </label>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>
              Výrobní listy <Badge>{rows.length}</Badge>
            </h2>
            <div className="actions">
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  download(
                    planCsv([
                      {
                        ...blankRow,
                        position: "1",
                        position_name: "DEMO pozice",
                        section: "A",
                        section_name: "DEMO sekce",
                        sheet: "DEMO-1",
                      },
                    ]),
                    "vzor-importu.csv",
                  )
                }
              >
                <Download size={17} />
                Vzor CSV
              </Button>
              <label className="btn btn-secondary">
                <Upload size={17} />
                Import CSV
                <input
                  type="file"
                  className="sr-only"
                  accept=".csv,text/csv"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void importCsv(f);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          </div>
          <div className="table-scroll editor-table">
            <table>
              <thead>
                <tr>
                  <th>Pozice</th>
                  <th>Název pozice</th>
                  <th>Sekce</th>
                  <th>Název sekce</th>
                  <th>Výkres / sestava</th>
                  <th>Číslo listu</th>
                  <th>Pořadí</th>
                  <th>Povinný</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, index) => (
                  <tr key={index}>
                    {(
                      [
                        "position",
                        "position_name",
                        "section",
                        "section_name",
                        "drawing",
                        "sheet",
                      ] as const
                    ).map((k) => (
                      <td key={k}>
                        <input
                          aria-label={`${k} řádek ${index + 1}`}
                          value={r[k]}
                          maxLength={160}
                          required={k !== "drawing"}
                          onChange={(e) => edit(index, k, e.target.value)}
                        />
                      </td>
                    ))}
                    <td>
                      <input
                        type="number"
                        min={0}
                        max={999999}
                        required
                        aria-label={`Pořadí řádek ${index + 1}`}
                        value={r.order}
                        onChange={(e) =>
                          edit(index, "order", Number(e.target.value))
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Povinný řádek ${index + 1}`}
                        checked={r.required}
                        onChange={(e) =>
                          edit(index, "required", e.target.checked)
                        }
                      />
                    </td>
                    <td>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Odebrat řádek ${index + 1}`}
                        onClick={() =>
                          setRows(rows.filter((_, i) => i !== index))
                        }
                      >
                        <Trash2 size={18} />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && (
            <Empty title="Přidejte výrobní listy">
              Importujte CSV nebo přidejte jednotlivé řádky.
            </Empty>
          )}
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              setRows([
                ...rows,
                {
                  ...(rows.at(-1) ?? blankRow),
                  sheet: "",
                  order: (rows.at(-1)?.order ?? 0) + 1,
                },
              ])
            }
          >
            <Plus size={18} />
            Přidat list
          </Button>
        </section>
        <div className="sticky-save">
          <span>
            <ShieldCheck size={17} />
            Ukládá se pouze návrh. Zveřejnění je samostatný krok.
          </span>
          <Button disabled={busy || !rows.length}>Uložit návrh</Button>
        </div>
      </form>
      {preview && (
        <Modal
          title="Náhled CSV před importem"
          onClose={() => setPreview(null)}
        >
          <p>
            {preview.length} listů ·{" "}
            {new Set(preview.map((r) => r.position)).size} pozic. Import nahradí
            řádky v tomto rozpracovaném editoru; databáze se změní až po uložení
            návrhu.
          </p>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Pozice</th>
                  <th>Sekce / výkres</th>
                  <th>List</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((r, i) => (
                  <tr key={i}>
                    <td>
                      {r.position} · {r.position_name}
                    </td>
                    <td>
                      {r.section_name}
                      <small>{r.drawing}</small>
                    </td>
                    <td>
                      {r.sheet}
                      {!r.required && <small>Volitelný</small>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button
            className="full"
            onClick={() => {
              setRows(preview);
              setPreview(null);
            }}
          >
            Použít zkontrolované řádky
          </Button>
        </Modal>
      )}
    </>
  );
}
