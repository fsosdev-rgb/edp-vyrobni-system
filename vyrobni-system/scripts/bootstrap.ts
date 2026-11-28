import { createClient } from "@supabase/supabase-js";
import { employeeEmail } from "../src/lib/auth-identity";
import { employeeNumber } from "../src/lib/validation";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!,
  key = process.env.SUPABASE_SERVICE_ROLE_KEY!,
  secret = process.env.AUTH_MAPPING_SECRET!;
const number = employeeNumber.parse(
    process.env.BOOTSTRAP_EMPLOYEE_NUMBER ?? "9000",
  ),
  password = process.env.BOOTSTRAP_PASSWORD;
if (!password || password.length < 12)
  throw new Error("Nastavte BOOTSTRAP_PASSWORD (min. 12 znaků).");
const service = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { count, error: countError } = await service
  .from("profiles")
  .select("id", { count: "exact", head: true });
if (countError) throw countError;
if (count)
  throw new Error("Databáze už má účty. Další vytvářejte přes administraci.");
const { data, error } = await service.auth.admin.createUser({
  email: employeeEmail(number, secret),
  password,
  email_confirm: true,
});
if (error || !data.user) throw error ?? new Error("Auth nevytvořil účet.");
const { data: profile, error: insertError } = await service
  .from("profiles")
  .insert({
    auth_user_id: data.user.id,
    employee_number: number,
    display_name: "Správce systému",
    role: "ADMIN",
  })
  .select("id")
  .single();
if (insertError) {
  await service.auth.admin.deleteUser(data.user.id);
  throw insertError;
}
const { error: auditError } = await service
  .from("audit_events")
  .insert({
    actor_user_id: profile.id,
    entity_type: "profile",
    entity_id: profile.id,
    action: "BOOTSTRAP",
  });
if (auditError) throw auditError;
console.log(
  `Administrátor ${number} byl vytvořen. Heslo se nevypisuje. Odstraňte BOOTSTRAP_PASSWORD z .env.local.`,
);
