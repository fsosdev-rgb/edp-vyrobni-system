"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Factory,
  LayoutDashboard,
  Boxes,
  ClipboardList,
  Users,
  Settings,
  LogOut,
  Search,
  Plus,
  RefreshCw,
  WifiOff,
  CheckCheck,
  TriangleAlert,
  ShieldCheck,
  Loader2,
  Menu,
  X,
} from "lucide-react";
import { Button } from "./ui/button";
import {
  Badge,
  Empty,
  Field,
  Message,
  Modal,
  Progress,
  FeedbackContext,
} from "./shared";
import { loginSchema, type Action } from "@/lib/validation";
import {
  dateTime,
  machineItems,
  machineLabels,
  progress,
  roleLabels,
  type Data,
  type Machine,
} from "@/lib/types";
import { MachineDetail } from "./machine-detail";
import { Administration } from "./administration";
export type Mutate = (action: Action) => Promise<boolean>;
type Page = "machines" | "overview" | "templates" | "users" | "settings";
export function Workspace({
  configured,
  previewData,
}: {
  configured: boolean;
  previewData?: Data;
}) {
  const preview = !!previewData;
  const [data, setData] = useState<Data | null>(previewData ?? null),
    [loading, setLoading] = useState(configured && !preview),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [offline, setOffline] = useState(false),
    [busy, setBusy] = useState(false),
    [page, setPage] = useState<Page>("machines"),
    [selected, setSelected] = useState<string | null>(null),
    [menu, setMenu] = useState(false),
    [create, setCreate] = useState(false);
  const lock = useRef(false);
  const readSequence = useRef(0);
  const reload = useCallback(async () => {
    if (preview) return true;
    const sequence = ++readSequence.current;
    const response = await fetch("/api/data", { cache: "no-store" });
    const payload = await response.json();
    if (sequence !== readSequence.current) return false;
    if (response.status === 401) {
      setData(null);
      return false;
    }
    if (!response.ok) throw new Error(payload.error);
    setData(payload);
    return true;
  }, [preview]);
  useEffect(() => {
    if (configured && !preview)
      reload()
        .catch((e) => setError(e.message))
        .finally(() => setLoading(false));
  }, [configured, preview, reload]);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  useEffect(() => {
    if (!data || preview) return;
    const refresh = () => {
      if (document.visibilityState === "visible" && !lock.current)
        reload().catch(() => {});
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    const timer = setInterval(refresh, 30000);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      clearInterval(timer);
    };
  }, [data?.me.id, preview, reload]);
  const mutate: Mutate = async (action) => {
    if (preview) {
      setError("Toto je náhled s fiktivními daty. Změny se neukládají.");
      return false;
    }
    if (lock.current) return false;
    if (!navigator.onLine) {
      setError("Jste bez připojení. Změna nebyla odeslána.");
      return false;
    }
    lock.current = true;
    ++readSequence.current;
    setBusy(true);
    setError("");
    setSuccess("");
    let committed = false;
    try {
      const res = await fetch("/api/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action),
      });
      const payload = await res.json();
      if (!res.ok) {
        if (res.status === 401) setData(null);
        throw new Error(payload.error);
      }
      committed = true;
      await reload();
      setSuccess(
        action.action === "complete"
          ? "List je potvrzen a uložen."
          : "Změna byla uložena.",
      );
      return true;
    } catch (e) {
      setError(
        committed
          ? "Zápis byl přijat, ale aktuální data nelze načíst. Před další prací obnovte přehled."
          : e instanceof Error && !(e instanceof TypeError)
            ? e.message
            : "Spojení se přerušilo. Výsledek zápisu není známý; před dalším pokusem obnovte přehled.",
      );
      return committed;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  async function logout() {
    if (preview) {
      window.location.assign("/");
      return;
    }
    if (lock.current) return;
    ++readSequence.current;
    setError("");
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok)
        throw new Error("Odhlášení se nepodařilo. Zkontrolujte připojení.");
      ++readSequence.current;
      setData(null);
      setSelected(null);
      setPage("machines");
      setSuccess("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      await reload();
      setSuccess("Přehled je aktuální.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (loading)
    return (
      <main className="loading-page">
        <Loader2 className="spin" />
        <p>Načítání výrobní evidence…</p>
      </main>
    );
  if (!data)
    return (
      <Login
        configured={configured}
        error={error}
        setError={setError}
        offline={offline}
        onLogin={async () => {
          setSelected(null);
          setPage("machines");
          setSuccess("");
          await reload();
        }}
      />
    );
  const manager = data.me.role !== "WORKER",
    admin = data.me.role === "ADMIN";
  const nav: [Page, string, typeof Boxes][] = [
    ["machines", "Automaty", Boxes],
    ...(manager
      ? [
          ["overview", "Přehled výroby", LayoutDashboard] as [
            Page,
            string,
            typeof Boxes,
          ],
        ]
      : []),
    ...(admin
      ? ([
          ["templates", "Výrobní šablony", ClipboardList],
          ["users", "Zaměstnanci", Users],
          ["settings", "Nastavení", Settings],
        ] as [Page, string, typeof Boxes][])
      : []),
  ];
  const machine = data.machines.find((m) => m.id === selected);
  const navigate = (target: Page) => {
    setPage(target);
    setSelected(null);
    setMenu(false);
    setSuccess("");
  };
  return (
    <FeedbackContext.Provider value={error}>
      <div className="app-shell">
        <aside className={`sidebar ${menu ? "is-open" : ""}`}>
          <a
            href="#"
            className="brand"
            onClick={(e) => {
              e.preventDefault();
              navigate("machines");
            }}
          >
            <span className="brand-symbol">
              <Factory />
            </span>
            <span>
              Výrobní systém<small>ELEKTRONICKÁ PRŮVODKA</small>
            </span>
          </a>
          <div className="sidebar-label">PRACOVIŠTĚ</div>
          <nav>
            {nav.map(([key, label, Icon]) => (
              <button
                key={key}
                className={page === key ? "active" : ""}
                onClick={() => navigate(key)}
              >
                <Icon size={20} />
                {label}
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="internal">
              <ShieldCheck size={18} />
              <span>Interní výrobní evidence</span>
            </div>
            <div className="user">
              <div className="avatar">
                {data.me.display_name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <strong>{data.me.display_name}</strong>
                <small>
                  {data.me.employee_number} · {roleLabels[data.me.role]}
                </small>
              </div>
            </div>
            <Button variant="ghost" onClick={logout}>
              <LogOut size={17} />
              {preview ? "Zpět na přihlášení" : "Odhlásit se"}
            </Button>
          </div>
        </aside>
        <div className="workspace">
          <header className="topbar">
            <div className="topbar-path">
              <Button
                className="mobile-menu"
                variant="ghost"
                size="icon"
                aria-label={menu ? "Zavřít menu" : "Otevřít menu"}
                onClick={() => setMenu(!menu)}
              >
                {menu ? <X /> : <Menu />}
              </Button>
              <span>Výroba</span>
              <span className="path-divider">/</span>
              <strong>
                {machine
                  ? machine.machine_number
                  : nav.find((n) => n[0] === page)?.[1]}
              </strong>
            </div>
            <div className="topbar-right">
              <span className={`connection ${offline ? "disconnected" : ""}`}>
                <i />
                {preview ? "Demo náhled" : offline ? "Bez připojení" : "Online"}
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={refresh}
                disabled={busy || offline || preview}
                aria-label="Obnovit data"
              >
                <RefreshCw size={19} className={busy ? "spin" : ""} />
              </Button>
            </div>
          </header>
          <main className="main-content">
            {preview && (
              <div className="notice warning" role="status">
                <ShieldCheck size={20} />
                Ukázkový přehled s fiktivními daty. Automaty a průvodky můžete
                procházet; ukládání změn je v náhledu vypnuté.
              </div>
            )}
            {offline && (
              <div className="notice warning" role="alert">
                <WifiOff size={20} />
                Bez připojení. Potvrzování vyžaduje úspěšné uložení na server.
              </div>
            )}
            {error && <Message error>{error}</Message>}
            {success && <Message>{success}</Message>}
            {machine ? (
              <MachineDetail
                data={data}
                machine={machine}
                mutate={mutate}
                busy={busy || offline || preview}
                readOnly={preview}
                onBack={() => setSelected(null)}
              />
            ) : page === "machines" ? (
              <MachineList
                data={data}
                open={setSelected}
                onCreate={() => setCreate(true)}
              />
            ) : page === "overview" ? (
              <Overview
                data={data}
                open={(id) => {
                  setSelected(id);
                  setPage("machines");
                }}
              />
            ) : (
              <Administration
                data={data}
                page={page}
                mutate={mutate}
                busy={busy || offline || preview}
              />
            )}
            <footer className="page-footer">
              <span>Elektronická výrobní průvodka</span>
              <span>Časy v pásmu Europe/Prague</span>
            </footer>
          </main>
        </div>
        {create && (
          <CreateMachine
            data={data}
            busy={busy || offline || preview}
            mutate={mutate}
            close={() => setCreate(false)}
          />
        )}
      </div>
    </FeedbackContext.Provider>
  );
}
function Login({
  configured,
  error,
  setError,
  offline,
  onLogin,
}: {
  configured: boolean;
  error: string;
  setError: (s: string) => void;
  offline: boolean;
  onLogin: () => Promise<void>;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ employee: string; password: string }>({
    resolver: zodResolver(loginSchema),
  });
  const submit = handleSubmit(async (values) => {
    setError("");
    try {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error);
      await onLogin();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Přihlášení se nepodařilo.");
    }
  });
  return (
    <main className="login-page">
      <div className="login-brand">
        <span className="brand-symbol">
          <Factory size={27} />
        </span>
        <span>VÝROBNÍ EVIDENCE</span>
      </div>
      <section className="login-card">
        <Badge>Elektronická průvodka</Badge>
        <h1>Výrobní systém</h1>
        <p className="muted">Přihlaste se a pokračujte v montáži.</p>
        {error && <Message error>{error}</Message>}
        {offline && (
          <Message error>Přihlášení vyžaduje připojení k internetu.</Message>
        )}
        <form onSubmit={submit}>
          <Field label="Osobní číslo">
            <input
              autoComplete="username"
              autoCapitalize="none"
              placeholder="Např. 1024"
              {...register("employee")}
            />
            {errors.employee && (
              <span className="field-error">{errors.employee.message}</span>
            )}
          </Field>
          <Field label="Heslo">
            <input
              type="password"
              autoComplete="current-password"
              placeholder="Vaše heslo"
              {...register("password")}
            />
            {errors.password && (
              <span className="field-error">{errors.password.message}</span>
            )}
          </Field>
          <Button
            className="full"
            disabled={isSubmitting || !configured || offline}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="spin" size={18} />
                Přihlašování…
              </>
            ) : (
              "Přihlásit se"
            )}
          </Button>
        </form>
        <div className="login-help">
          <ShieldCheck size={18} />
          <span>
            Přístup pouze pro zaměstnance.
            <br />
            Obnovu hesla zajišťuje administrátor.
          </span>
        </div>
      </section>
      {!configured && (
        <section className="setup-note">
          <h2>Připraveno k nastavení</h2>
          <p>
            Připojení k Supabase zatím není nakonfigurované. Doplňte{" "}
            <code>.env.local</code>, aplikujte migrace a založte administrátora
            podle README. Přihlášení se zpřístupní po restartu aplikace.
          </p>
        </section>
      )}
      <p className="login-footer">
        Interní systém · Bez sledování polohy a výkonu zaměstnanců
      </p>
    </main>
  );
}
function MachineList({
  data,
  open,
  onCreate,
}: {
  data: Data;
  open: (id: string) => void;
  onCreate: () => void;
}) {
  const [search, setSearch] = useState(""),
    [filter, setFilter] = useState("active");
  const machines = data.machines
    .filter(
      (m) =>
        m.machine_number
          .toLocaleLowerCase("cs")
          .includes(search.toLocaleLowerCase("cs")) &&
        (filter === "all" ||
          (filter === "active" &&
            ["WAITING", "IN_PROGRESS"].includes(m.status)) ||
          (filter === "done" && m.status === "COMPLETED") ||
          (filter === "archived" && m.status === "ARCHIVED")),
    )
    .sort((a, b) =>
      a.machine_number.localeCompare(b.machine_number, "cs", { numeric: true }),
    );
  const active = data.machines.filter((m) =>
      ["WAITING", "IN_PROGRESS"].includes(m.status),
    ).length,
    completed = data.machines.filter((m) => m.status === "COMPLETED").length,
    issues = data.issues.filter((i) => i.status !== "RESOLVED").length;
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">PRACOVNÍ PŘEHLED</div>
          <h1>Výrobní automaty</h1>
          <p>Vyberte automat a pokračujte tam, kde práce skončila.</p>
        </div>
        {data.me.role !== "WORKER" && (
          <Button onClick={onCreate}>
            <Plus size={18} />
            Nový automat
          </Button>
        )}
      </div>
      <div className="stats">
        <Stat icon={<Boxes />} label="Aktivní automaty" value={active} />
        <Stat
          icon={<CheckCheck />}
          label="Dokončené automaty"
          value={completed}
          tone="green"
        />
        <Stat
          icon={<TriangleAlert />}
          label="Otevřené závady"
          value={issues}
          tone="orange"
        />
      </div>
      <div className="list-toolbar">
        <div className="tabs" aria-label="Stav automatů">
          {[
            ["active", "Aktivní"],
            ["done", "Dokončené"],
            ["archived", "Archiv"],
            ["all", "Všechny"],
          ].map(([key, label]) => (
            <button
              key={key}
              className={filter === key ? "selected" : ""}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="search">
          <Search size={18} />
          <input
            aria-label="Vyhledat automat"
            placeholder="Hledat číslo automatu…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      <div className="result-count">{machines.length} automatů v přehledu</div>
      <div className="machine-grid">
        {machines.map((m) => (
          <MachineCard
            key={m.id}
            data={data}
            machine={m}
            open={() => open(m.id)}
          />
        ))}
      </div>
      {!machines.length && (
        <Empty title="Žádné automaty">
          Změňte filtr nebo vyhledávání.
          {data.me.role !== "WORKER"
            ? " Nový automat založíte tlačítkem nahoře."
            : ""}
        </Empty>
      )}
    </>
  );
}
function MachineCard({
  data,
  machine: m,
  open,
}: {
  data: Data;
  machine: Machine;
  open: () => void;
}) {
  const p = progress(machineItems(data, m), data.states, m.id),
    template = data.templates.find((t) => t.id === m.template_id),
    issues = data.issues.filter(
      (i) => i.machine_id === m.id && i.status !== "RESOLVED",
    ).length;
  return (
    <article className="machine-card">
      <div className="card-top">
        <span className="machine-icon">
          <Factory size={23} />
        </span>
        <Badge
          tone={
            m.status === "COMPLETED"
              ? "green"
              : m.status === "IN_PROGRESS"
                ? "blue"
                : "neutral"
          }
        >
          {machineLabels[m.status]}
        </Badge>
      </div>
      <h2>{m.machine_number}</h2>
      <p className="muted model">{m.model || "Model neuveden"}</p>
      <Progress {...p} />
      <div className="position-mini">
        {data.positions
          .filter((x) => x.template_id === m.template_id)
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((x) => {
            const pr = progress(machineItems(data, m, x.id), data.states, m.id);
            return (
              <span
                key={x.id}
                className={
                  pr.percent === 100 ? "done" : pr.done ? "started" : ""
                }
                title={`${x.name}: ${pr.done}/${pr.total}`}
              >
                P{x.position_number}
                <small>{pr.percent}%</small>
              </span>
            );
          })}
      </div>
      <div className="card-meta">
        <span>
          {template?.is_demo ? "Demonstrační plán" : "Výrobní plán"} · v
          {template?.version}
        </span>
        {issues > 0 && (
          <span className="issue-count">
            <TriangleAlert size={14} />
            {issues}
          </span>
        )}
      </div>
      <div className="card-bottom">
        <span>Založeno {dateTime(m.created_at).split(" ")[0]}</span>
        <Button variant="secondary" onClick={open}>
          Otevřít průvodku
        </Button>
      </div>
    </article>
  );
}
function Stat({
  icon,
  label,
  value,
  tone = "blue",
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  tone?: string;
}) {
  return (
    <div className="stat">
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <span className={`stat-icon ${tone}`}>{icon}</span>
    </div>
  );
}
function Overview({ data, open }: { data: Data; open: (id: string) => void }) {
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">VEDENÍ VÝROBY</div>
          <h1>Přehled výroby</h1>
          <p>Rozpracované pozice a problémy k vyřešení.</p>
        </div>
      </div>
      <div className="stats">
        <Stat
          icon={<Boxes />}
          label="Aktivní automaty"
          value={
            data.machines.filter((m) =>
              ["WAITING", "IN_PROGRESS"].includes(m.status),
            ).length
          }
        />
        <Stat
          icon={<CheckCheck />}
          label="Dokončeno"
          value={data.machines.filter((m) => m.status === "COMPLETED").length}
          tone="green"
        />
        <Stat
          icon={<TriangleAlert />}
          label="Otevřené závady"
          value={data.issues.filter((i) => i.status !== "RESOLVED").length}
          tone="orange"
        />
      </div>
      <section className="panel">
        <h2>Průběh jednotlivých pozic</h2>
        {data.machines
          .filter((m) => m.status !== "ARCHIVED")
          .map((m) => (
            <div className="overview-machine" key={m.id}>
              <Button variant="ghost" onClick={() => open(m.id)}>
                {m.machine_number}
              </Button>
              <div className="overview-positions">
                {data.positions
                  .filter((p) => p.template_id === m.template_id)
                  .map((p) => (
                    <div key={p.id}>
                      <small>{p.name}</small>
                      <Progress
                        {...progress(
                          machineItems(data, m, p.id),
                          data.states,
                          m.id,
                        )}
                      />
                    </div>
                  ))}
              </div>
            </div>
          ))}
      </section>
      <section className="panel">
        <h2>Otevřené závady</h2>
        {data.issues
          .filter((i) => i.status !== "RESOLVED")
          .map((i) => (
            <div className="list-row" key={i.id}>
              <div>
                <Badge tone="orange">
                  {i.status === "NEW" ? "Nová" : "V řešení"}
                </Badge>
                <p>{i.description}</p>
                <small>{dateTime(i.created_at)}</small>
              </div>
              <Button variant="secondary" onClick={() => open(i.machine_id)}>
                {
                  data.machines.find((m) => m.id === i.machine_id)
                    ?.machine_number
                }
              </Button>
            </div>
          ))}
        {!data.issues.some((i) => i.status !== "RESOLVED") && (
          <Empty title="Žádné otevřené závady" />
        )}
      </section>
    </>
  );
}
function CreateMachine({
  data,
  busy,
  mutate,
  close,
}: {
  data: Data;
  busy: boolean;
  mutate: Mutate;
  close: () => void;
}) {
  const templates = data.templates.filter((t) => t.status === "PUBLISHED");
  return (
    <Modal title="Nový výrobní automat" onClose={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          if (
            await mutate({
              action: "machine",
              number: String(form.get("number")),
              model: String(form.get("model")),
              template: String(form.get("template")),
            })
          )
            close();
        }}
      >
        <Field label="Unikátní číslo automatu">
          <input name="number" required maxLength={80} placeholder="AUTO-004" />
        </Field>
        <Field label="Model / typ">
          <input name="model" maxLength={160} />
        </Field>
        <Field label="Verze výrobního plánu">
          <select name="template" required defaultValue="">
            <option value="" disabled>
              Vyberte zveřejněnou šablonu
            </option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} · v{t.version}
                {t.is_demo ? " · DEMO" : ""}
              </option>
            ))}
          </select>
        </Field>
        {!templates.length && (
          <p className="muted">
            Nejprve v administraci vytvořte a zveřejněte šablonu.
          </p>
        )}
        <Button disabled={busy || !templates.length} className="full">
          Vytvořit automat
        </Button>
      </form>
    </Modal>
  );
}
