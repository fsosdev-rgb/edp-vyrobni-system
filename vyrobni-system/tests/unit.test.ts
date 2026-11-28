import { describe, it, expect } from "vitest";
import { parsePlanCsv, planCsv, exportCsv } from "../src/lib/csv";
import { actionSchema, loginSchema } from "../src/lib/validation";
import { employeeEmail } from "../src/lib/auth-identity";
import { demoRows } from "../scripts/demo-plan";
import { progress, type Item, type ItemState } from "../src/lib/types";
describe("validation and exports", () => {
  it("roundtrips CSV without changing string sheet identities or Czech text", () => {
    const rows = demoRows.map((r, i) =>
      i === 0 ? { ...r, sheet: "003-A" } : r,
    );
    expect(parsePlanCsv(planCsv(rows))).toEqual(rows);
  });
  it("rejects duplicate sheets and inconsistent position names", () => {
    expect(() => parsePlanCsv(planCsv([demoRows[0], demoRows[0]]))).toThrow(
      "duplicitní",
    );
    expect(() =>
      parsePlanCsv(
        planCsv([demoRows[0], { ...demoRows[1], position_name: "different" }]),
      ),
    ).toThrow("neshodný");
  });
  it("permits the same sheet number in different sections", () => {
    expect(() =>
      parsePlanCsv(
        planCsv([demoRows[0], { ...demoRows[0], section: "other" }]),
      ),
    ).not.toThrow();
  });
  it("rejects client-supplied actor IDs and unknown actions", () => {
    expect(
      actionSchema.safeParse({
        action: "complete",
        machine: crypto.randomUUID(),
        item: crypto.randomUUID(),
        shift: null,
        actor_user_id: crypto.randomUUID(),
      }).success,
    ).toBe(false);
    expect(actionSchema.safeParse({ action: "delete-history" }).success).toBe(
      false,
    );
  });
  it("neutralizes spreadsheet formula injection", () => {
    const csv = exportCsv([
      ['=HYPERLINK("bad")', " \t+CMD", "normal", "@SUM(1)"],
    ]);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain("' \t+CMD");
    expect(csv).toContain("'@SUM");
  });
  it("employee auth mapping is deterministic but requires a server secret", () => {
    expect(employeeEmail("1024", "a".repeat(32))).toEqual(
      employeeEmail("1024", "a".repeat(32)),
    );
    expect(employeeEmail("1024", "a".repeat(32))).not.toContain("1024@");
    expect(employeeEmail("1024", "a".repeat(32))).not.toEqual(
      employeeEmail("1024", "b".repeat(32)),
    );
    expect(
      loginSchema.safeParse({ employee: "a@example.org", password: "x" })
        .success,
    ).toBe(false);
  });
  it("completion depends on required sheets only and on this machine", () => {
    const items = [
      { id: "a", is_required: true },
      { id: "b", is_required: false },
    ] as Item[];
    const states = [
      { machine_id: "m", plan_item_id: "b", status: "DONE" },
      { machine_id: "other", plan_item_id: "a", status: "DONE" },
    ] as ItemState[];
    expect(progress(items, states, "m")).toEqual({
      done: 0,
      total: 1,
      percent: 0,
    });
  });
});
