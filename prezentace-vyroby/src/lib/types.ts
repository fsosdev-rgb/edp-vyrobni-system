export type Role = "WORKER" | "SUPERVISOR" | "ADMIN";
export type Profile = {
  id: string;
  auth_user_id: string;
  employee_number: string;
  display_name: string;
  role: Role;
  is_active: boolean;
  created_at: string;
};
export type Template = {
  id: string;
  name: string;
  version: number;
  status: "DRAFT" | "PUBLISHED";
  is_demo: boolean;
};
export type Position = {
  id: string;
  template_id: string;
  name: string;
  position_number: string;
  sort_order: number;
};
export type Section = {
  id: string;
  position_id: string;
  name: string;
  section_key: string;
  drawing_number: string;
  sort_order: number;
};
export type Item = {
  id: string;
  section_id: string;
  sheet_number: string;
  name: string;
  sort_order: number;
  is_required: boolean;
};
export type Machine = {
  id: string;
  machine_number: string;
  model: string;
  template_id: string;
  status: "WAITING" | "IN_PROGRESS" | "COMPLETED" | "ARCHIVED";
  created_at: string;
  completed_at: string | null;
};
export type ItemState = {
  id: string;
  machine_id: string;
  plan_item_id: string;
  status: "PENDING" | "DONE";
  completed_by: string | null;
  completed_at: string | null;
};
export type CompletionEvent = {
  id: string;
  machine_id: string;
  plan_item_id: string;
  actor_user_id: string;
  event_type: "COMPLETE" | "REOPEN";
  previous_status: string;
  new_status: string;
  reason: string | null;
  shift: string | null;
  created_at: string;
};
export type Note = {
  id: string;
  machine_id: string;
  position_id: string | null;
  author_user_id: string;
  content: string;
  created_at: string;
};
export type Issue = {
  id: string;
  machine_id: string;
  position_id: string;
  section_id: string;
  plan_item_id: string | null;
  reporter_user_id: string;
  description: string;
  status: "NEW" | "IN_PROGRESS" | "RESOLVED";
  cause: string | null;
  resolution: string | null;
  created_at: string;
  resolved_at: string | null;
};
export type Audit = {
  id: string;
  entity_type: string;
  entity_id: string;
  actor_user_id: string;
  action: string;
  metadata: Record<string, unknown>;
  created_at: string;
};
export type Data = {
  me: Profile;
  profiles: Profile[];
  templates: Template[];
  positions: Position[];
  sections: Section[];
  items: Item[];
  machines: Machine[];
  states: ItemState[];
  events: CompletionEvent[];
  notes: Note[];
  issues: Issue[];
  audit: Audit[];
  settings: { retention_days: number; shifts: string[] };
};
export const machineLabels = {
  WAITING: "Čeká na výrobu",
  IN_PROGRESS: "Ve výrobě",
  COMPLETED: "Dokončeno",
  ARCHIVED: "Archivováno",
};
export const issueLabels = {
  NEW: "Nová",
  IN_PROGRESS: "V řešení",
  RESOLVED: "Vyřešena",
};
export const roleLabels = {
  WORKER: "Pracovník",
  SUPERVISOR: "Vedoucí",
  ADMIN: "Administrátor",
};
export function dateTime(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("cs-CZ", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "Europe/Prague",
      }).format(new Date(value))
    : "—";
}
export function machineItems(data: Data, machine: Machine, position?: string) {
  const positions = new Set(
    data.positions
      .filter(
        (p) =>
          p.template_id === machine.template_id &&
          (!position || p.id === position),
      )
      .map((p) => p.id),
  );
  const sections = new Set(
    data.sections.filter((s) => positions.has(s.position_id)).map((s) => s.id),
  );
  return data.items
    .filter((i) => sections.has(i.section_id))
    .sort((a, b) => a.sort_order - b.sort_order);
}
export function progress(
  items: Item[],
  states: ItemState[],
  machineId: string,
) {
  const required = items.filter((i) => i.is_required);
  const doneIds = new Set(
    states
      .filter((s) => s.machine_id === machineId && s.status === "DONE")
      .map((s) => s.plan_item_id),
  );
  const done = required.filter((i) => doneIds.has(i.id)).length;
  return {
    done,
    total: required.length,
    percent: required.length ? Math.round((done / required.length) * 100) : 0,
  };
}
