import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Data, Profile } from "./types";
async function all<T>(
  db: SupabaseClient,
  table: string,
  columns = "*",
): Promise<T[]> {
  const result: T[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await db
      .from(table)
      .select(columns)
      .order("id")
      .range(start, start + 999);
    if (error) throw error;
    result.push(...(data as T[]));
    if (data.length < 1000) return result;
  }
}
export async function loadData(db: SupabaseClient, me: Profile): Promise<Data> {
  const [
    profiles,
    templates,
    positions,
    sections,
    items,
    machines,
    states,
    events,
    notes,
    issues,
    audit,
    settings,
  ] = await Promise.all([
    all<Data["profiles"][number]>(
      db,
      "profiles",
      "id,auth_user_id,employee_number,display_name,role,is_active,created_at",
    ),
    all<Data["templates"][number]>(db, "plan_templates"),
    all<Data["positions"][number]>(db, "plan_positions"),
    all<Data["sections"][number]>(db, "plan_sections"),
    all<Data["items"][number]>(db, "plan_items"),
    all<Data["machines"][number]>(db, "machines"),
    all<Data["states"][number]>(db, "machine_item_state"),
    all<Data["events"][number]>(db, "completion_events"),
    all<Data["notes"][number]>(db, "handover_notes"),
    all<Data["issues"][number]>(db, "issues"),
    me.role === "WORKER"
      ? Promise.resolve([])
      : all<Data["audit"][number]>(db, "audit_events"),
    all<Data["settings"]>(db, "app_settings"),
  ]);
  return {
    me,
    profiles,
    templates,
    positions,
    sections,
    items,
    machines,
    states,
    events,
    notes,
    issues,
    audit,
    settings: settings[0],
  };
}
