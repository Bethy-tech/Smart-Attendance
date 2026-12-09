import { z } from "zod";

export const uuidSchema = z.string().uuid("Invalid identifier format.");

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export interface ActionFailure {
  ok: false;
  code: string;
  message: string;
  fieldErrors?: Record<string, string[]>;
}

export interface ActionSuccess<T> {
  ok: true;
  data: T;
}

export type ActionResult<T> = ActionSuccess<T> | ActionFailure;

/**
 * Formats Zod validation failures into a consistent, safe API/Action response shape.
 */
export function formatZodError(error: z.ZodError): ActionFailure {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    const existing = fieldErrors[key] ?? [];
    existing.push(issue.message);
    fieldErrors[key] = existing;
  }

  return {
    ok: false,
    code: "VALIDATION_ERROR",
    message: error.issues[0]?.message ?? "Submitted data failed validation.",
    fieldErrors,
  };
}
