import { z } from "zod";
const id = z.uuid();
const text = z.string().trim().min(1).max(4000);
export const employeeNumber = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9-]{1,24}$/, "Použijte 1–24 písmen, číslic nebo pomlček.");
export const loginSchema = z
  .object({
    employee: employeeNumber,
    password: z.string().min(1, "Vyplňte heslo.").max(256),
  })
  .strict();
export const rowSchema = z
  .object({
    position: z.string().trim().min(1).max(160),
    position_name: z.string().trim().min(1).max(160),
    section: z.string().trim().min(1).max(160),
    section_name: z.string().trim().min(1).max(160),
    drawing: z.string().trim().max(160),
    sheet: z.string().trim().min(1).max(160),
    order: z.number().int().min(0).max(999999),
    name: z.string().max(160).default(""),
    required: z.boolean().default(true),
  })
  .strict();
export type PlanRow = z.infer<typeof rowSchema>;
export const actionSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("complete"),
    machine: id,
    item: id,
    shift: z.string().max(40).nullable(),
  }),
  z.strictObject({
    action: z.literal("reopen"),
    machine: id,
    item: id,
    reason: text.min(3).max(2000),
  }),
  z.strictObject({
    action: z.literal("note"),
    machine: id,
    position: id.nullable(),
    content: text,
  }),
  z.strictObject({
    action: z.literal("issue"),
    machine: id,
    position: id,
    section: id,
    item: id.nullable(),
    description: text,
  }),
  z.strictObject({
    action: z.literal("resolve"),
    id,
    status: z.enum(["NEW", "IN_PROGRESS", "RESOLVED"]),
    cause: z.string().max(4000),
    resolution: z.string().max(4000),
  }),
  z.strictObject({
    action: z.literal("machine"),
    number: text.max(80),
    model: z.string().max(160),
    template: id,
  }),
  z.strictObject({ action: z.literal("archive"), id, archive: z.boolean() }),
  z.strictObject({
    action: z.literal("template"),
    id: id.nullable(),
    name: text.max(160),
    version: z.number().int().positive(),
    demo: z.boolean(),
    rows: z.array(rowSchema).min(1).max(2000),
  }),
  z.strictObject({ action: z.literal("publish"), id }),
  z.strictObject({
    action: z.literal("profile"),
    id,
    role: z.enum(["WORKER", "SUPERVISOR", "ADMIN"]),
    active: z.boolean(),
  }),
  z.strictObject({
    action: z.literal("create-user"),
    employee: employeeNumber,
    name: text.max(100),
    role: z.enum(["WORKER", "SUPERVISOR", "ADMIN"]),
    password: z.string().min(12).max(128),
  }),
  z.strictObject({
    action: z.literal("reset-password"),
    id,
    password: z.string().min(12).max(128),
  }),
  z.strictObject({
    action: z.literal("settings"),
    retention: z.number().int().min(30).max(36500),
    shifts: z.array(z.string().trim().min(1).max(40)).min(1).max(12),
  }),
]);
export type Action = z.infer<typeof actionSchema>;
