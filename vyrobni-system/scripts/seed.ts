import { createClient } from "@supabase/supabase-js";
import { employeeEmail } from "../src/lib/auth-identity";
import { demoRows } from "./demo-plan";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!,
  anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  secret = process.env.AUTH_MAPPING_SECRET!,
  password = process.env.DEMO_PASSWORD;
if (
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname) &&
  process.env.ALLOW_REMOTE_DEMO_SEED !== "yes"
)
  throw new Error("Seed je standardně povolen pouze pro lokální Supabase.");
if (!password || password.length < 12)
  throw new Error("Nastavte DEMO_PASSWORD na alespoň 12 znaků.");
const service = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { count, error } = await service
  .from("machines")
  .select("id", { head: true, count: "exact" });
if (error) throw error;
if (count)
  throw new Error("Seed vyžaduje prázdnou výrobu. Nemaže stávající data.");
const users = [
  ["9000", "Demo administrátor", "ADMIN"],
  ["9001", "Demo vedoucí", "SUPERVISOR"],
  ["1024", "Demo pracovník A", "WORKER"],
  ["1057", "Demo pracovník B", "WORKER"],
  ["1068", "Demo pracovník C", "WORKER"],
];
for (const [employee, name, role] of users) {
  const { data, error } = await service.auth.admin.createUser({
    email: employeeEmail(employee, secret),
    password,
    email_confirm: true,
  });
  if (error || !data.user) throw error ?? new Error("Auth nevytvořil účet.");
  const { error: pe } = await service
    .from("profiles")
    .insert({
      auth_user_id: data.user.id,
      employee_number: employee,
      display_name: name,
      role,
    });
  if (pe) {
    await service.auth.admin.deleteUser(data.user.id);
    throw pe;
  }
}
async function login(employee: string) {
  const db = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await db.auth.signInWithPassword({
    email: employeeEmail(employee, secret),
    password: password!,
  });
  if (error) throw error;
  return db;
}
const admin = await login("9000");
async function rpc(
  db: typeof admin,
  name: string,
  args: Record<string, unknown>,
) {
  const { data, error } = await db.rpc(name, args);
  if (error) throw error;
  return data;
}
const template = await rpc(admin, "save_template", {
  p_id: null,
  p_name: "Demonstrační montážní plán",
  p_version: 1,
  p_demo: true,
  p_rows: demoRows,
});
await rpc(admin, "publish_template", { p_id: template });
const machines = [];
for (let n = 1; n <= 3; n++)
  machines.push(
    await rpc(admin, "create_machine", {
      p_number: `AUTO-00${n}`,
      p_model: "DEMO / cvičný automat",
      p_template: template,
    }),
  );
const { data: items, error: ie } = await service
  .from("plan_items")
  .select("*")
  .order("sort_order");
if (ie || !items) throw ie;
const workerA = await login("1024"),
  workerB = await login("1057");
for (const i of items.slice(0, 3))
  await rpc(workerA, "record_completion", {
    p_machine: machines[0],
    p_item: i.id,
    p_shift: "Ranní",
  });
for (const i of items.slice(3, 5))
  await rpc(workerB, "record_completion", {
    p_machine: machines[0],
    p_item: i.id,
    p_shift: "Odpolední",
  });
for (const i of items)
  await rpc(workerA, "record_completion", {
    p_machine: machines[2],
    p_item: i.id,
  });
const { data: section, error: se } = await service
  .from("plan_sections")
  .select("*")
  .eq("id", items[0].section_id)
  .single();
if (se) throw se;
await rpc(workerA, "add_note", {
  p_machine: machines[0],
  p_position: section.position_id,
  p_content:
    "DEMO: Předchozí listy jsou hotové. Další směna pokračuje od listu 8.",
});
await rpc(workerB, "report_issue", {
  p_machine: machines[0],
  p_position: section.position_id,
  p_section: section.id,
  p_item: items[4].id,
  p_description: "DEMO: Chybí spojovací materiál pro navazující operaci.",
});
console.log(
  "Fiktivní data připravena: 5 účtů, 3 automaty, 4 pozice, 23 listů. Přihlášení 9000 / 9001 / 1024 / 1057 / 1068 s DEMO_PASSWORD.",
);
