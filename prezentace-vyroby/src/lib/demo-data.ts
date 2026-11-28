// Fictional preview/test data only. Never used for authentication or database writes.
import { randomUUID } from "node:crypto";
import { demoRows } from "../../scripts/demo-plan";
import type { Data, Profile } from "./types";
export function createDemoData(): Data {
  const admin: Profile = {
    id: randomUUID(),
    auth_user_id: randomUUID(),
    employee_number: "9000",
    display_name: "Demo administrátor",
    role: "ADMIN",
    is_active: true,
    created_at: "2026-11-19T06:00:00Z",
  };
  const a: Profile = {
    ...admin,
    id: randomUUID(),
    auth_user_id: randomUUID(),
    employee_number: "1024",
    display_name: "Demo pracovník A",
    role: "WORKER",
  };
  const b: Profile = {
    ...a,
    id: randomUUID(),
    auth_user_id: randomUUID(),
    employee_number: "1057",
    display_name: "Demo pracovník B",
  };
  const template = {
    id: randomUUID(),
    name: "Demonstrační montážní plán",
    version: 1,
    status: "PUBLISHED" as const,
    is_demo: true,
  };
  const data: Data = {
    me: admin,
    profiles: [admin, a, b],
    templates: [template],
    positions: [],
    sections: [],
    items: [],
    machines: [],
    states: [],
    events: [],
    notes: [],
    issues: [],
    audit: [],
    settings: { retention_days: 1825, shifts: ["Ranní", "Odpolední", "Noční"] },
  };
  for (const row of demoRows) {
    let p = data.positions.find((p) => p.position_number === row.position);
    if (!p) {
      p = {
        id: randomUUID(),
        template_id: template.id,
        name: row.position_name,
        position_number: row.position,
        sort_order: row.order,
      };
      data.positions.push(p);
    }
    let s = data.sections.find(
      (s) => s.position_id === p.id && s.section_key === row.section,
    );
    if (!s) {
      s = {
        id: randomUUID(),
        position_id: p.id,
        section_key: row.section,
        name: row.section_name,
        drawing_number: row.drawing,
        sort_order: row.order,
      };
      data.sections.push(s);
    }
    data.items.push({
      id: randomUUID(),
      section_id: s.id,
      sheet_number: row.sheet,
      name: "",
      sort_order: row.order,
      is_required: row.required,
    });
  }
  for (let n = 1; n <= 3; n++)
    data.machines.push({
      id: randomUUID(),
      machine_number: `AUTO-00${n}`,
      model: "DEMO / cvičný automat",
      template_id: template.id,
      status: n === 1 ? "IN_PROGRESS" : n === 2 ? "WAITING" : "COMPLETED",
      created_at: "2026-11-19T06:00:00Z",
      completed_at: n === 3 ? "2026-11-19T12:00:00Z" : null,
    });
  for (const machine of [data.machines[0], data.machines[2]])
    for (const item of machine === data.machines[0]
      ? data.items.slice(0, 5)
      : data.items) {
      const actor = item.sort_order < 3 ? a : b;
      const created_at = "2026-11-19T08:30:00Z";
      data.states.push({
        id: randomUUID(),
        machine_id: machine.id,
        plan_item_id: item.id,
        status: "DONE",
        completed_by: actor.id,
        completed_at: created_at,
      });
      data.events.push({
        id: randomUUID(),
        machine_id: machine.id,
        plan_item_id: item.id,
        actor_user_id: actor.id,
        event_type: "COMPLETE",
        previous_status: "PENDING",
        new_status: "DONE",
        reason: null,
        shift: "Ranní",
        created_at,
      });
    }
  data.notes.push({
    id: randomUUID(),
    machine_id: data.machines[0].id,
    position_id: data.positions[0].id,
    author_user_id: a.id,
    content:
      "DEMO: Předchozí listy jsou hotové. Další směna pokračuje od listu 8.",
    created_at: "2026-11-19T12:00:00Z",
  });
  data.issues.push({
    id: randomUUID(),
    machine_id: data.machines[0].id,
    position_id: data.positions[0].id,
    section_id: data.sections[0].id,
    plan_item_id: data.items[4].id,
    reporter_user_id: b.id,
    description: "DEMO: Chybí spojovací materiál pro navazující operaci.",
    status: "NEW",
    cause: null,
    resolution: null,
    created_at: "2026-11-19T12:30:00Z",
    resolved_at: null,
  });
  return data;
}
