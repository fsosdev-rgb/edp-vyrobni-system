import { createHmac } from "node:crypto";
export function employeeEmail(employee: string, secret: string) {
  if (secret.length < 32)
    throw new Error("AUTH_MAPPING_SECRET musí mít alespoň 32 znaků.");
  return (
    createHmac("sha256", secret).update(`employee:${employee}`).digest("hex") +
    "@employees.invalid"
  );
}
export function loginKey(employee: string, secret: string) {
  return createHmac("sha256", secret).update(`login:${employee}`).digest("hex");
}
