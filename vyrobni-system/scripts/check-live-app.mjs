// Run only against this application's isolated demonstration environment.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";

const base = process.env.LIVE_APP_URL;
assert(base && process.env.RUN_LIVE_APP_TESTS === "1", "Explicit live-test opt-in required");
assert.equal(process.env.DISPOSABLE_SUPABASE_TEST_URL, process.env.NEXT_PUBLIC_SUPABASE_URL);
assert(process.env.DEMO_PASSWORD, "DEMO_PASSWORD required");
const results = [];
function client() {
  const jar = new Map();
  return async (path, body, origin = base) => {
    const r = await fetch(new URL(path, base), {
      method: body ? "POST" : "GET",
      headers: {
        ...(body ? { "Content-Type": "application/json", Origin: origin } : {}),
        Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "manual",
    });
    for (const cookie of r.headers.getSetCookie()) {
      const pair = cookie.split(";")[0];
      const split = pair.indexOf("=");
      jar.set(pair.slice(0, split), pair.slice(split + 1));
    }
    return r;
  };
}
async function ok(response, label) {
  const r = await response;
  assert.equal(r.status, 200, `${label}: ${r.status} ${r.status !== 200 ? await r.text() : ""}`);
  return r;
}
const admin = client(), workerA = client(), workerB = client(), supervisor = client();
assert.equal((await client()("/api/data")).status, 401);
for (const [call, employee] of [[admin, "9000"], [workerA, "1024"], [workerB, "1057"], [supervisor, "9001"]]) {
  await ok(call("/api/auth/login", { employee, password: process.env.DEMO_PASSWORD }), "login " + employee);
}
results.push("Anonymous access denied; four authenticated application sessions established");
const initial = await (await ok(admin("/api/data"), "initial data")).json();
const template = initial.templates.find(t => t.is_demo && t.name === "Demonstrační montážní plán");
assert(template, "Demo template required");
const number = `TEST-HTTP-${randomUUID().slice(0, 8)}`;
await ok(admin("/api/actions", { action: "machine", number, model: "Automatizovaný integrační test", template: template.id }), "create machine");
let data = await (await ok(admin("/api/data"), "data")).json();
const machine = data.machines.find(m => m.machine_number === number);
assert(machine);
const positions = data.positions.filter(p => p.template_id === template.id);
const sections = data.sections.filter(s => positions.some(p => p.id === s.position_id));
const items = data.items.filter(i => sections.some(s => s.id === i.section_id)).sort((a, b) => a.sort_order - b.sort_order);
assert(items.length >= 3);
const complete = (item, shift) => ({ action: "complete", machine: machine.id, item: item.id, shift });
await ok(workerA("/api/actions", complete(items[0], "Ranní")), "worker A completion");
await ok(workerB("/api/actions", complete(items[1], "Odpolední")), "worker B completion");
const race = await Promise.all([workerA("/api/actions", complete(items[2], "Ranní")), workerB("/api/actions", complete(items[2], "Odpolední"))]);
assert.deepEqual(race.map(r => r.status).sort(), [200, 409]);
results.push("Two-worker handover and HTTP concurrency conflict verified");
const reopen = { action: "reopen", machine: machine.id, item: items[0].id, reason: "Ověřená testovací oprava" };
assert.equal((await workerA("/api/actions", reopen)).status, 403);
await ok(supervisor("/api/actions", reopen), "supervisor correction");
await ok(workerB("/api/actions", complete(items[0], "Odpolední")), "completion after correction");
assert.equal((await workerA(`/api/export/${machine.id}?format=pdf`)).status, 403);
assert.equal((await admin("/api/actions", { action: "archive", id: machine.id, archive: true }, "https://untrusted.invalid")).status, 403);
results.push("Worker repair/export denied; supervisor correction and Origin protection verified");
data = await (await ok(admin("/api/data"), "history")).json();
const events = data.events.filter(e => e.machine_id === machine.id);
assert.equal(events.length, 5);
assert.equal(new Set(events.filter(e => e.event_type === "COMPLETE").map(e => e.actor_user_id)).size, 2);
assert.equal(data.states.filter(s => s.machine_id === machine.id && s.status === "DONE").length, 3);
await mkdir("output/verification", { recursive: true });
const pdf = Buffer.from(await (await ok(supervisor(`/api/export/${machine.id}?format=pdf`), "PDF export")).arrayBuffer());
assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
await writeFile("output/verification/live-app.pdf", pdf);
const csv = await (await ok(supervisor(`/api/export/${machine.id}?format=csv`), "CSV export")).text();
assert(csv.includes(number));
await writeFile("output/verification/live-app.csv", csv);
results.push("Full event history, current state, Czech PDF and CSV verified");
await ok(admin("/api/actions", { action: "archive", id: machine.id, archive: true }), "archive test machine");
await ok(workerA("/api/auth/logout", {}), "logout");
assert.equal((await workerA("/api/data")).status, 401);
results.push("Test machine archived; logged-out session denied");
await writeFile("output/verification/live-app.json", JSON.stringify({ base, checkedAt: new Date().toISOString(), machine: number, results }, null, 2));
console.log(JSON.stringify({ passed: true, checks: results, artifacts: "output/verification/" }, null, 2));
