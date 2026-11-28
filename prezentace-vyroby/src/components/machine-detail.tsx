"use client";
import { useState } from "react";
import {
  Check,
  History,
  MessageSquare,
  TriangleAlert,
  FileDown,
  Undo2,
  ChevronLeft,
  CheckCircle2,
  Clock3,
  Archive,
  RotateCcw,
} from "lucide-react";
import { Button } from "./ui/button";
import { Badge, Empty, Field, Modal, Progress } from "./shared";
import {
  dateTime,
  issueLabels,
  machineItems,
  machineLabels,
  progress,
  type Data,
  type Item,
  type Issue,
  type Machine,
} from "@/lib/types";
import type { Mutate } from "./workspace";
export function MachineDetail({
  data,
  machine: m,
  mutate,
  busy,
  onBack,
  readOnly = false,
}: {
  data: Data;
  machine: Machine;
  mutate: Mutate;
  busy: boolean;
  onBack: () => void;
  readOnly?: boolean;
}) {
  const [position, setPosition] = useState<string | null>(null),
    [tab, setTab] = useState("sheets"),
    [shift, setShift] = useState(""),
    [modal, setModal] = useState<"note" | "issue" | "archive" | null>(null),
    [itemDetail, setItemDetail] = useState<Item | null>(null),
    [reopen, setReopen] = useState<Item | null>(null),
    [issue, setIssue] = useState<Issue | null>(null);
  const manager = data.me.role !== "WORKER",
    archived = m.status === "ARCHIVED";
  const positions = data.positions
      .filter((p) => p.template_id === m.template_id)
      .sort((a, b) => a.sort_order - b.sort_order),
    items = machineItems(data, m, position ?? undefined),
    template = data.templates.find((t) => t.id === m.template_id);
  const author = (id: string | null) => {
    const p = data.profiles.find((p) => p.id === id);
    return p ? `${p.display_name} · ${p.employee_number}` : "Neznámý účet";
  };
  const notes = data.notes
    .filter(
      (n) =>
        n.machine_id === m.id &&
        (!position || !n.position_id || n.position_id === position),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const issues = data.issues.filter(
    (i) => i.machine_id === m.id && (!position || i.position_id === position),
  );
  return (
    <>
      <button className="back-link" onClick={onBack}>
        <ChevronLeft size={18} />
        Všechny automaty
      </button>
      <div className="page-heading">
        <div>
          <div className="heading-badges">
            <Badge tone={m.status === "COMPLETED" ? "green" : "blue"}>
              {machineLabels[m.status]}
            </Badge>
            {template?.is_demo && (
              <Badge tone="orange">Demonstrační data</Badge>
            )}
          </div>
          <h1>{m.machine_number}</h1>
          <p>
            {m.model || "Model neuveden"} <span className="separator">·</span>{" "}
            {template?.name} · verze {template?.version}
          </p>
        </div>
        {manager && !readOnly && (
          <div className="actions">
            <a
              className="btn btn-secondary"
              href={`/api/export/${m.id}?format=csv`}
            >
              <FileDown size={17} />
              CSV
            </a>
            <a
              className="btn btn-secondary"
              href={`/api/export/${m.id}?format=pdf`}
            >
              <FileDown size={17} />
              PDF
            </a>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setModal("archive")}
              aria-label={archived ? "Obnovit automat" : "Archivovat automat"}
            >
              {archived ? <RotateCcw size={19} /> : <Archive size={19} />}
            </Button>
          </div>
        )}
      </div>
      <section className="machine-summary panel">
        <div>
          <span className="eyebrow">CELKOVÝ PRŮBĚH</span>
          <h2>Výrobní průvodka</h2>
        </div>
        <Progress {...progress(machineItems(data, m), data.states, m.id)} />
      </section>
      <div className="position-selector">
        <button
          className={!position ? "selected" : ""}
          onClick={() => setPosition(null)}
        >
          <span>Všechny pozice</span>
          <small>Celá průvodka</small>
        </button>
        {positions.map((p) => {
          const pr = progress(machineItems(data, m, p.id), data.states, m.id);
          return (
            <button
              key={p.id}
              className={position === p.id ? "selected" : ""}
              onClick={() => setPosition(p.id)}
            >
              <span>
                {pr.percent === 100 && <CheckCircle2 size={16} />}Pozice{" "}
                {p.position_number}
              </span>
              <small>
                {p.name} · {pr.done}/{pr.total}
              </small>
            </button>
          );
        })}
      </div>
      <div className="detail-toolbar">
        <div className="tabs">
          {[
            ["sheets", "Výrobní listy"],
            ["notes", `Předání směny (${notes.length})`],
            [
              "issues",
              `Závady (${issues.filter((i) => i.status !== "RESOLVED").length})`,
            ],
            ["history", "Historie"],
          ].map(([key, label]) => (
            <button
              key={key}
              className={tab === key ? "selected" : ""}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {tab === "sheets" && (
        <>
          <div className="workbar">
            <p>
              <ShieldText />
              Potvrzení se uloží pod vaším účtem.
            </p>
            <label>
              Směna{" "}
              <select
                aria-label="Směna"
                value={shift}
                onChange={(e) => setShift(e.target.value)}
              >
                <option value="">Bez označení</option>
                {data.settings.shifts.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
          {positions
            .filter((p) => !position || p.id === position)
            .map((p) => (
              <section className="position-block" key={p.id}>
                <div className="section-title">
                  <h2>
                    Pozice {p.position_number} <span> / {p.name}</span>
                  </h2>
                  <Badge>
                    {
                      progress(machineItems(data, m, p.id), data.states, m.id)
                        .percent
                    }{" "}
                    %
                  </Badge>
                </div>
                {data.sections
                  .filter((s) => s.position_id === p.id)
                  .sort((a, b) => a.sort_order - b.sort_order)
                  .map((s) => (
                    <div className="sheet-section" key={s.id}>
                      <div className="sheet-section-header">
                        <div>
                          <h3>{s.name}</h3>
                          {s.drawing_number && (
                            <small>Výkres / sestava {s.drawing_number}</small>
                          )}
                        </div>
                        <SectionStatus
                          data={data}
                          sectionId={s.id}
                          machineId={m.id}
                        />
                      </div>
                      <div className="sheet-columns">
                        <span>VÝROBNÍ LIST</span>
                        <span>POTVRZENÍ / PRACOVNÍK</span>
                        <span>AKCE</span>
                      </div>
                      {items
                        .filter((i) => i.section_id === s.id)
                        .map((i) => {
                          const state = data.states.find(
                              (x) =>
                                x.machine_id === m.id &&
                                x.plan_item_id === i.id,
                            ),
                            done = state?.status === "DONE";
                          return (
                            <div
                              className={`sheet-row ${done ? "is-done" : ""}`}
                              key={i.id}
                            >
                              <div className="sheet-number">
                                <span className="sheet-status">
                                  {done ? (
                                    <Check size={20} />
                                  ) : (
                                    <Clock3 size={20} />
                                  )}
                                </span>
                                <div>
                                  <strong>List {i.sheet_number}</strong>
                                  {!i.is_required && <small>Volitelný</small>}
                                  {i.name && <small>{i.name}</small>}
                                </div>
                              </div>
                              <div className="sheet-author">
                                {done ? (
                                  <>
                                    <strong>
                                      {author(state.completed_by)}
                                    </strong>
                                    <small>
                                      {dateTime(state.completed_at)}
                                    </small>
                                  </>
                                ) : (
                                  <span>Čeká na dokončení</span>
                                )}
                              </div>
                              <div className="sheet-actions">
                                {done ? (
                                  <Badge tone="green">Dokončeno</Badge>
                                ) : (
                                  <Button
                                    onClick={() =>
                                      mutate({
                                        action: "complete",
                                        machine: m.id,
                                        item: i.id,
                                        shift: shift || null,
                                      })
                                    }
                                    disabled={busy || archived}
                                  >
                                    <Check size={18} />
                                    Potvrdit hotovo
                                  </Button>
                                )}
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setItemDetail(i)}
                                  aria-label={`Historie listu ${i.sheet_number}`}
                                >
                                  <History size={19} />
                                </Button>
                                {done && manager && !archived && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => setReopen(i)}
                                    aria-label={`Opravit list ${i.sheet_number}`}
                                  >
                                    <Undo2 size={18} />
                                  </Button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  ))}
              </section>
            ))}
        </>
      )}
      {tab === "notes" && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Předání směny</h2>
              <p className="muted">
                Informace pro kolegy, kteří pokračují v práci.
              </p>
            </div>
            <Button
              onClick={() => setModal("note")}
              disabled={busy || archived}
            >
              <MessageSquare size={18} />
              Přidat poznámku
            </Button>
          </div>
          {notes.map((n) => (
            <article className="note-card" key={n.id}>
              <div className="note-meta">
                <strong>{author(n.author_user_id)}</strong>
                <span>{dateTime(n.created_at)}</span>
              </div>
              <p className="preserve-lines">{n.content}</p>
              <small>
                {data.positions.find((p) => p.id === n.position_id)?.name ||
                  "Celý automat"}
              </small>
            </article>
          ))}
          {!notes.length && (
            <Empty title="Zatím žádné poznámky">
              Doplňte stav práce a co má další směna převzít.
            </Empty>
          )}
        </section>
      )}
      {tab === "issues" && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Výrobní závady</h2>
              <p className="muted">
                Potvrzení operace samo o sobě neurčuje příčinu ani odpovědnost
                za závadu.
              </p>
            </div>
            <Button
              variant="secondary"
              onClick={() => setModal("issue")}
              disabled={busy || archived}
            >
              <TriangleAlert size={18} />
              Nahlásit závadu
            </Button>
          </div>
          {issues.map((i) => (
            <article className="issue-card" key={i.id}>
              <div className="note-meta">
                <Badge tone={i.status === "RESOLVED" ? "green" : "orange"}>
                  {issueLabels[i.status]}
                </Badge>
                <span>{dateTime(i.created_at)}</span>
              </div>
              <h3>
                {data.sections.find((s) => s.id === i.section_id)?.name}
                {i.plan_item_id
                  ? ` · list ${data.items.find((x) => x.id === i.plan_item_id)?.sheet_number}`
                  : ""}
              </h3>
              <p className="preserve-lines">{i.description}</p>
              {i.cause && (
                <p>
                  <strong>Příčina: </strong>
                  {i.cause}
                </p>
              )}
              {i.resolution && (
                <p>
                  <strong>Náprava: </strong>
                  {i.resolution}
                </p>
              )}
              <div className="list-row">
                <small>Nahlásil/a {author(i.reporter_user_id)}</small>
                {manager && (
                  <Button variant="secondary" onClick={() => setIssue(i)}>
                    Řešit závadu
                  </Button>
                )}
              </div>
              {manager && (
                <details>
                  <summary>Historie řešení</summary>
                  {data.audit
                    .filter(
                      (a) => a.entity_type === "issue" && a.entity_id === i.id,
                    )
                    .map((a) => (
                      <p key={a.id}>
                        <small>
                          {dateTime(a.created_at)} · {author(a.actor_user_id)}
                        </small>
                        <br />
                        {a.action === "REPORT"
                          ? "Závada nahlášena"
                          : `${issueLabels[a.metadata.status as keyof typeof issueLabels] ?? a.metadata.status} · ${a.metadata.cause ?? ""} · ${a.metadata.resolution ?? ""}`}
                      </p>
                    ))}
                </details>
              )}
            </article>
          ))}
          {!issues.length && <Empty title="Žádné nahlášené závady" />}
        </section>
      )}
      {tab === "history" && (
        <HistoryTable data={data} machine={m} position={position} />
      )}
      {modal === "archive" && (
        <Modal
          title={archived ? "Obnovit automat" : "Archivovat automat"}
          onClose={() => setModal(null)}
        >
          <p>
            {archived
              ? "Automat se vrátí do stavu odvozeného z dokončených listů."
              : "Po archivaci nebude možné potvrzovat listy ani přidávat poznámky. Historie zůstane zachována."}
          </p>
          <Button
            disabled={busy}
            onClick={async () => {
              if (
                await mutate({
                  action: "archive",
                  id: m.id,
                  archive: !archived,
                })
              )
                setModal(null);
            }}
          >
            {archived ? "Obnovit automat" : "Archivovat automat"}
          </Button>
        </Modal>
      )}
      {modal === "note" && (
        <Modal title="Poznámka k předání směny" onClose={() => setModal(null)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                await mutate({
                  action: "note",
                  machine: m.id,
                  position: String(f.get("position")) || null,
                  content: String(f.get("content")),
                })
              )
                setModal(null);
            }}
          >
            <Field label="Pozice">
              <select name="position" defaultValue={position ?? ""}>
                <option value="">Celý automat</option>
                {positions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Co má další směna vědět?">
              <textarea name="content" rows={5} required maxLength={4000} />
            </Field>
            <Button disabled={busy} className="full">
              Uložit poznámku
            </Button>
          </form>
        </Modal>
      )}
      {modal === "issue" && (
        <IssueForm
          data={data}
          machine={m}
          position={position}
          mutate={mutate}
          busy={busy}
          close={() => setModal(null)}
        />
      )}
      {issue && (
        <Modal title="Řešení závady" onClose={() => setIssue(null)}>
          <p className="preserve-lines">{issue.description}</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const status = f.get("status");
              if (
                status !== "NEW" &&
                status !== "IN_PROGRESS" &&
                status !== "RESOLVED"
              )
                return;
              if (
                await mutate({
                  action: "resolve",
                  id: issue.id,
                  status,
                  cause: String(f.get("cause")),
                  resolution: String(f.get("resolution")),
                })
              )
                setIssue(null);
            }}
          >
            <Field label="Stav">
              <select name="status" defaultValue={issue.status}>
                {Object.entries(issueLabels).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Zjištěná příčina"
              hint="Pro uzavření povinná. Pokud příčina není známa, uveďte to."
            >
              <textarea
                name="cause"
                maxLength={4000}
                defaultValue={issue.cause ?? ""}
              />
            </Field>
            <Field label="Popis nápravy" hint="Pro uzavření povinný.">
              <textarea
                name="resolution"
                maxLength={4000}
                defaultValue={issue.resolution ?? ""}
              />
            </Field>
            <Button className="full" disabled={busy}>
              Uložit řešení
            </Button>
          </form>
        </Modal>
      )}
      {itemDetail && (
        <Modal
          title={`Historie listu ${itemDetail.sheet_number}`}
          onClose={() => setItemDetail(null)}
        >
          <HistoryTable
            data={data}
            machine={m}
            position={position}
            item={itemDetail.id}
          />
        </Modal>
      )}
      {reopen && (
        <Modal
          title={`Oprava potvrzení · list ${reopen.sheet_number}`}
          onClose={() => setReopen(null)}
        >
          <p>
            Původní událost zůstane zachována. List bude možné znovu potvrdit.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                await mutate({
                  action: "reopen",
                  machine: m.id,
                  item: reopen.id,
                  reason: String(f.get("reason")),
                })
              )
                setReopen(null);
            }}
          >
            <Field label="Důvod opravy">
              <textarea
                name="reason"
                minLength={3}
                maxLength={2000}
                required
                rows={4}
              />
            </Field>
            <Button variant="destructive" className="full" disabled={busy}>
              Zrušit potvrzení s odůvodněním
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}
function ShieldText() {
  return <CheckCircle2 size={17} />;
}
function IssueForm({
  data,
  machine,
  position,
  mutate,
  busy,
  close,
}: {
  data: Data;
  machine: Machine;
  position: string | null;
  mutate: Mutate;
  busy: boolean;
  close: () => void;
}) {
  const positions = data.positions.filter(
    (p) => p.template_id === machine.template_id,
  );
  const [pid, setPid] = useState(position ?? positions[0]?.id ?? "");
  const sections = data.sections.filter((s) => s.position_id === pid);
  const [section, setSection] = useState("");
  const sid = sections.some((s) => s.id === section)
    ? section
    : (sections[0]?.id ?? "");
  return (
    <Modal title="Nahlásit výrobní závadu" onClose={close}>
      <p className="muted">Automat {machine.machine_number}</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (
            await mutate({
              action: "issue",
              machine: machine.id,
              position: pid,
              section: sid,
              item: String(f.get("item")) || null,
              description: String(f.get("description")),
            })
          )
            close();
        }}
      >
        <Field label="Výrobní pozice">
          <select
            value={pid}
            onChange={(e) => {
              setPid(e.target.value);
              setSection("");
            }}
          >
            {positions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Sekce">
          <select value={sid} onChange={(e) => setSection(e.target.value)}>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Konkrétní list (volitelné)">
          <select name="item" key={sid} defaultValue="">
            <option value="">Celá sekce</option>
            {data.items
              .filter((i) => i.section_id === sid)
              .map((i) => (
                <option key={i.id} value={i.id}>
                  List {i.sheet_number}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Popis problému">
          <textarea name="description" rows={5} required maxLength={4000} />
        </Field>
        <Button disabled={busy || !sid} className="full">
          Uložit hlášení
        </Button>
      </form>
    </Modal>
  );
}
export function HistoryTable({
  data,
  machine,
  position,
  item,
}: {
  data: Data;
  machine: Machine;
  position: string | null;
  item?: string;
}) {
  const [employee, setEmployee] = useState(""),
    [sheet, setSheet] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const ids = new Set(
    machineItems(data, machine, position ?? undefined).map((i) => i.id),
  );
  const events = data.events
    .filter(
      (e) =>
        e.machine_id === machine.id &&
        ids.has(e.plan_item_id) &&
        (!item || e.plan_item_id === item) &&
        (!sheet || e.plan_item_id === sheet) &&
        (!employee || e.actor_user_id === employee) &&
        (!from || pragueDay(e.created_at) >= from) &&
        (!to || pragueDay(e.created_at) <= to),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return (
    <section className="history-panel">
      {!item && (
        <div className="history-filters">
          <Field label="Zaměstnanec">
            <select
              value={employee}
              onChange={(e) => setEmployee(e.target.value)}
            >
              <option value="">Všichni</option>
              {data.profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.employee_number} · {p.display_name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Výrobní list">
            <select value={sheet} onChange={(e) => setSheet(e.target.value)}>
              <option value="">Všechny listy</option>
              {machineItems(data, machine, position ?? undefined).map((i) => (
                <option key={i.id} value={i.id}>
                  {data.sections.find((s) => s.id === i.section_id)?.name} ·{" "}
                  {i.sheet_number}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Od (Praha)">
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>
          <Field label="Do (Praha)">
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </Field>
        </div>
      )}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Událost / list</th>
              <th>Pracovník</th>
              <th>Datum a čas</th>
              <th>Směna / důvod</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => {
              const i = data.items.find((i) => i.id === e.plan_item_id),
                s = data.sections.find((s) => s.id === i?.section_id),
                p = data.profiles.find((p) => p.id === e.actor_user_id);
              return (
                <tr key={e.id}>
                  <td>
                    <Badge
                      tone={e.event_type === "COMPLETE" ? "green" : "orange"}
                    >
                      {e.event_type === "COMPLETE" ? "Potvrzení" : "Oprava"}
                    </Badge>
                    <strong className="table-title">
                      List {i?.sheet_number} · {s?.name}
                    </strong>
                  </td>
                  <td>
                    {p?.display_name}
                    <small>{p?.employee_number}</small>
                  </td>
                  <td>{dateTime(e.created_at)}</td>
                  <td>
                    {e.shift || "—"}
                    {e.reason && (
                      <small className="preserve-lines">{e.reason}</small>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!events.length && <Empty title="Žádné události pro tento výběr" />}
    </section>
  );
}
function pragueDay(value: string) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Prague",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

function SectionStatus({
  data,
  sectionId,
  machineId,
}: {
  data: Data;
  sectionId: string;
  machineId: string;
}) {
  const value = progress(
    data.items.filter((i) => i.section_id === sectionId),
    data.states,
    machineId,
  );
  return (
    <div className="section-progress">
      <Badge tone={value.percent === 100 ? "green" : "neutral"}>
        {value.total === 0
          ? "Volitelné listy"
          : `${value.done} / ${value.total} hotovo`}
      </Badge>
    </div>
  );
}
