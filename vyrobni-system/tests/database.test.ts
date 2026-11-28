import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { demoRows } from "../scripts/demo-plan";
let db: PGlite;
const ids = {
  admin: randomUUID(),
  supervisor: randomUUID(),
  a: randomUUID(),
  b: randomUUID(),
  inactive: randomUUID(),
};
const sessions = Object.fromEntries(
  Object.entries(ids).map(([k]) => [k, randomUUID()]),
);
let template: string,
  m1: string,
  m2: string,
  items: { id: string; sheet_number: string; section_id: string }[];
async function as<T = Record<string, unknown>>(
  who: keyof typeof ids,
  sql: string,
  params: unknown[] = [],
) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims',$1,true)", [
      JSON.stringify({
        sub: ids[who],
        iat: Math.floor(Date.now() / 1000),
        session_id: sessions[who],
      }),
    ]);
    await tx.exec("set local role authenticated");
    return tx.query<T>(sql, params);
  });
}
async function rpc(who: keyof typeof ids, name: string, args: unknown[] = []) {
  const result = await as<{ value: string }>(
    who,
    `select public.${name}(${args.map((_, i) => "$" + (i + 1)).join(",")}) as value`,
    args,
  );
  return result.rows[0]?.value;
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key);create table auth.sessions(id uuid primary key,user_id uuid references auth.users,created_at timestamptz default now());
 create function auth.uid() returns uuid language sql stable as $$select (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb$$;
 grant usage on schema public,auth to authenticated,anon,service_role;grant execute on all functions in schema auth to authenticated,anon,service_role;`);
  await db.exec(
    await readFile("supabase/migrations/202611190001_core.sql", "utf8"),
  );
  for (const [who, id] of Object.entries(ids)) {
    await db.query("insert into auth.users values($1)", [id]);
    await db.query("insert into auth.sessions(id,user_id) values($1,$2)", [
      sessions[who],
      id,
    ]);
    await db.query(
      "insert into profiles(auth_user_id,employee_number,display_name,role,is_active) values($1,$2,$3,$4,$5)",
      [
        id,
        who,
        `Demo ${who}`,
        who === "admin"
          ? "ADMIN"
          : who === "supervisor"
            ? "SUPERVISOR"
            : "WORKER",
        who !== "inactive",
      ],
    );
  }
  template = await rpc("admin", "save_template", [
    null,
    "DEMO",
    1,
    true,
    JSON.stringify(demoRows),
  ]);
  await rpc("admin", "publish_template", [template]);
  m1 = await rpc("supervisor", "create_machine", [
    "AUTO-001",
    "DEMO",
    template,
  ]);
  m2 = await rpc("supervisor", "create_machine", [
    "AUTO-002",
    "DEMO",
    template,
  ]);
  items = (
    await db.query<(typeof items)[number]>(
      "select * from plan_items order by sort_order",
    )
  ).rows;
});
afterAll(async () => {
  await db.close();
});
describe("Production invariants executed against the actual PostgreSQL migration", () => {
  it("A: shift handover preserves authors for sheets 3,4,5 then 6,7", async () => {
    for (const i of items.slice(0, 3))
      await rpc("a", "record_completion", [m1, i.id, false, null, "Ranní"]);
    for (const i of items.slice(3, 5))
      await rpc("b", "record_completion", [m1, i.id, false, null, "Odpolední"]);
    const result = await db.query<{
      employee_number: string;
      sheet_number: string;
      shift: string;
    }>(
      `select p.employee_number,i.sheet_number,e.shift from completion_events e join profiles p on p.id=e.actor_user_id join plan_items i on i.id=e.plan_item_id where e.machine_id=$1 order by i.sort_order`,
      [m1],
    );
    expect(
      result.rows.map((r) => [r.sheet_number, r.employee_number, r.shift]),
    ).toEqual([
      ["3", "a", "Ranní"],
      ["4", "a", "Ranní"],
      ["5", "a", "Ranní"],
      ["6", "b", "Odpolední"],
      ["7", "b", "Odpolední"],
    ]);
  });
  it("B: another physical machine remains unchanged", async () => {
    expect(
      (
        await db.query("select * from machine_item_state where machine_id=$1", [
          m2,
        ])
      ).rows,
    ).toHaveLength(0);
  });
  it("C/G: a worker cannot reopen, administer or write protected tables", async () => {
    await expect(
      rpc("b", "record_completion", [m1, items[0].id, true, "wrong", null]),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      rpc("a", "create_machine", ["FORBIDDEN", "", template]),
    ).rejects.toMatchObject({ code: "42501" });
    for (const table of [
      "machine_item_state",
      "completion_events",
      "profiles",
      "plan_items",
      "audit_events",
    ])
      await expect(as("a", `delete from ${table}`)).rejects.toMatchObject({
        code: "42501",
      });
    await expect(
      rpc("a", "save_template", [
        null,
        "Bad",
        1,
        true,
        JSON.stringify(demoRows),
      ]),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      rpc("a", "consume_login_attempt", ["bypass", 10000]),
    ).rejects.toMatchObject({ code: "42501" });
  });
  it("D: supervisor correction needs a reason and preserves the first event", async () => {
    await expect(
      rpc("supervisor", "record_completion", [m1, items[0].id, true, "", null]),
    ).rejects.toMatchObject({ code: "22023" });
    await rpc("supervisor", "record_completion", [
      m1,
      items[0].id,
      true,
      "DEMO: nesprávný list",
      null,
    ]);
    await rpc("b", "record_completion", [
      m1,
      items[0].id,
      false,
      null,
      "Odpolední",
    ]);
    const rows = (
      await db.query<{ event_type: string }>(
        "select event_type from completion_events where machine_id=$1 and plan_item_id=$2 order by created_at",
        [m1, items[0].id],
      )
    ).rows;
    expect(rows.map((r) => r.event_type)).toEqual([
      "COMPLETE",
      "REOPEN",
      "COMPLETE",
    ]);
  });
  it("E: two queued confirmations produce one state and one event (real parallel connections covered by live suite)", async () => {
    const results = await Promise.allSettled([
      rpc("a", "record_completion", [m2, items[0].id]),
      rpc("b", "record_completion", [m2, items[0].id]),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(
      (
        await db.query("select * from completion_events where machine_id=$1", [
          m2,
        ])
      ).rows,
    ).toHaveLength(1);
    expect(
      (
        await db.query("select * from machine_item_state where machine_id=$1", [
          m2,
        ])
      ).rows,
    ).toHaveLength(1);
  });
  it("H: a new version cannot alter published plans or existing machines", async () => {
    await expect(
      rpc("admin", "save_template", [
        template,
        "DEMO",
        1,
        true,
        JSON.stringify(demoRows.slice(0, 2)),
      ]),
    ).rejects.toMatchObject({ code: "22023" });
    await expect(
      db.query("update plan_items set sheet_number=$1 where id=$2", [
        "CHANGED",
        items[0].id,
      ]),
    ).rejects.toThrow("neměnná");
    const v2 = await rpc("admin", "save_template", [
      null,
      "DEMO",
      2,
      true,
      JSON.stringify(demoRows.slice(0, 2)),
    ]);
    await rpc("admin", "publish_template", [v2]);
    expect(
      (
        await db.query<{ template_id: string }>(
          "select template_id from machines where id=$1",
          [m1],
        )
      ).rows[0].template_id,
    ).toBe(template);
    const foreign = (
      await db.query<{ id: string }>(
        "select i.id from plan_items i join plan_sections s on s.id=i.section_id join plan_positions p on p.id=s.position_id where p.template_id=$1",
        [v2],
      )
    ).rows[0].id;
    await expect(
      rpc("a", "record_completion", [m1, foreign]),
    ).rejects.toMatchObject({ code: "22023" });
  });
  it("inactive accounts and anonymous clients cannot read or write", async () => {
    expect((await as("inactive", "select * from machines")).rows).toHaveLength(
      0,
    );
    await expect(
      rpc("inactive", "record_completion", [m1, items[5].id]),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      db.transaction(async (tx) => {
        await tx.exec("set local role anon");
        return tx.exec("select * from machines");
      }),
    ).rejects.toMatchObject({ code: "42501" });
  });
  it("archiving blocks writes; restoring derives the previous state", async () => {
    await rpc("supervisor", "archive_machine", [m2, true]);
    await expect(
      rpc("a", "record_completion", [m2, items[1].id]),
    ).rejects.toMatchObject({ code: "22023" });
    await rpc("supervisor", "archive_machine", [m2, false]);
    expect(
      (
        await db.query<{ status: string }>(
          "select status from machines where id=$1",
          [m2],
        )
      ).rows[0].status,
    ).toBe("IN_PROGRESS");
  });
  it("state and event insertion roll back together on a database failure", async () => {
    await db.exec(
      `create function public.test_reject_event() returns trigger language plpgsql as $$begin raise exception 'test fault';end$$;create trigger test_fault before insert on completion_events for each row execute function test_reject_event();`,
    );
    try {
      await expect(
        rpc("a", "record_completion", [m2, items[1].id]),
      ).rejects.toThrow("test fault");
      expect(
        (
          await db.query(
            "select * from machine_item_state where machine_id=$1 and plan_item_id=$2",
            [m2, items[1].id],
          )
        ).rows,
      ).toHaveLength(0);
    } finally {
      await db.exec(
        "drop trigger test_fault on completion_events;drop function test_reject_event();",
      );
    }
  });
  it("draft edits are atomic and CSV-like duplicate rows are rejected", async () => {
    const draft = await rpc("admin", "save_template", [
      null,
      "Draft",
      1,
      true,
      JSON.stringify(demoRows.slice(0, 2)),
    ]);
    await expect(
      rpc("admin", "save_template", [
        draft,
        "Draft",
        1,
        true,
        JSON.stringify([demoRows[0], demoRows[0]]),
      ]),
    ).rejects.toMatchObject({ code: "23505" });
    expect(
      (
        await db.query(
          "select i.id from plan_items i join plan_sections s on s.id=i.section_id join plan_positions p on p.id=s.position_id where p.template_id=$1",
          [draft],
        )
      ).rows,
    ).toHaveLength(2);
  });
  it("note and issue references must belong to the machine, resolutions are audited", async () => {
    const section = (
      await db.query<{ position_id: string }>(
        "select position_id from plan_sections where id=$1",
        [items[0].section_id],
      )
    ).rows[0];
    const note = await rpc("a", "add_note", [
      m1,
      section.position_id,
      "DEMO předání",
    ]);
    expect(note).toBeTruthy();
    await expect(
      rpc("a", "report_issue", [
        m1,
        section.position_id,
        items[0].section_id,
        items.at(-1)!.id,
        "wrong section",
      ]),
    ).rejects.toMatchObject({ code: "22023" });
    const issue = await rpc("a", "report_issue", [
      m1,
      section.position_id,
      items[0].section_id,
      items[0].id,
      "DEMO závada",
    ]);
    await expect(
      rpc("a", "resolve_issue", [issue, "RESOLVED", "Příčina", "Náprava"]),
    ).rejects.toMatchObject({ code: "42501" });
    await rpc("supervisor", "resolve_issue", [
      issue,
      "RESOLVED",
      "Nedostatek materiálu",
      "Materiál doplněn",
    ]);
    expect(
      (await db.query("select * from audit_events where entity_id=$1", [issue]))
        .rows,
    ).toHaveLength(2);
  });
  it("required sheets derive completion, and reopen resets completed_at", async () => {
    for (const i of items.slice(1))
      await rpc("a", "record_completion", [m2, i.id]);
    expect(
      (
        await db.query<{ status: string; completed_at: string }>(
          "select * from machines where id=$1",
          [m2],
        )
      ).rows[0],
    ).toMatchObject({ status: "COMPLETED" });
    await rpc("supervisor", "record_completion", [
      m2,
      items[0].id,
      true,
      "Kontrola",
      null,
    ]);
    expect(
      (
        await db.query("select status,completed_at from machines where id=$1", [
          m2,
        ])
      ).rows[0],
    ).toEqual({ status: "IN_PROGRESS", completed_at: null });
  });
  it("events cannot be changed even by a privileged API client", async () => {
    await expect(
      db.exec("update completion_events set reason='tampered'"),
    ).rejects.toThrow("nelze");
    await expect(db.exec("delete from audit_events")).rejects.toThrow("nelze");
  });
  it("distributed login limits reject the eleventh attempt", async () => {
    for (let i = 1; i <= 11; i++) {
      const result = await db.query<{ ok: boolean }>(
        "select consume_login_attempt('test',10) as ok",
      );
      expect(result.rows[0].ok).toBe(i <= 10);
    }
  });
  it("password-reset invalidation also denies refreshed tokens from the old auth session", async () => {
    const target = (
      await db.query<{ id: string }>(
        "select id from profiles where auth_user_id=$1",
        [ids.b],
      )
    ).rows[0].id;
    await rpc("admin", "manage_profile", [target, "WORKER", true, true]);
    await expect(
      db.transaction(async (tx) => {
        await tx.query("select set_config('request.jwt.claims',$1,true)", [
          JSON.stringify({
            sub: ids.b,
            iat: Math.floor(Date.now() / 1000) + 3600,
            session_id: sessions.b,
          }),
        ]);
        await tx.exec("set local role authenticated");
        return tx.query("select current_actor()");
      }),
    ).rejects.toMatchObject({ code: "42501" });
  });
  it("an administrator can invalidate their own session and still record the audit atomically", async () => {
    const target = (
      await db.query<{ id: string }>(
        "select id from profiles where auth_user_id=$1",
        [ids.admin],
      )
    ).rows[0].id;
    await rpc("admin", "manage_profile", [target, "ADMIN", true, true]);
    expect(
      (
        await db.query(
          "select * from audit_events where entity_id=$1 and action='UPDATE'",
          [target],
        )
      ).rows,
    ).toHaveLength(1);
    await expect(rpc("admin", "current_actor")).rejects.toMatchObject({
      code: "42501",
    });
  });
});
