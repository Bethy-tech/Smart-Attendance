import { z } from "zod";

import { institutionRoleValues } from "@/lib/validation/auth";

export const createInstitutionSchema = z.object({
  name: z.string().trim().min(3, "Institution name must be at least 3 characters.").max(180),
  shortName: z.string().trim().min(2).max(24),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "Slug can contain only lowercase letters, numbers, and hyphens.")
    .min(2)
    .max(60),
  country: z.string().trim().min(2).max(80).default("Ethiopia"),
  city: z.string().trim().min(2).max(80).default("Addis Ababa"),
  allowedEmailDomains: z.string().trim().optional(),
});

export const updateInstitutionPolicySchema = z.object({
  institutionId: z.string().uuid(),
  defaultAttendanceThresholdPct: z.coerce.number().min(10).max(100),
  defaultQrWindowMinutes: z.coerce.number().int().min(1).max(180),
  qrRotationSeconds: z.coerce.number().int().min(5).max(60),
  allowedEmailDomains: z.string().trim().optional(),
});

export const createDepartmentSchema = z.object({
  institutionId: z.string().uuid(),
  code: z.string().trim().toUpperCase().min(2).max(20),
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().max(400).optional(),
});

export const createAcademicYearSchema = z
  .object({
    institutionId: z.string().uuid(),
    name: z.string().trim().min(4).max(40),
    startsOn: z.string().date(),
    endsOn: z.string().date(),
    isCurrent: z.boolean().default(false),
  })
  .refine((v) => v.endsOn > v.startsOn, {
    path: ["endsOn"],
    message: "End date must be after start date.",
  });

export const createAcademicTermSchema = z
  .object({
    institutionId: z.string().uuid(),
    academicYearId: z.string().uuid(),
    name: z.string().trim().min(2).max(60),
    termNumber: z.coerce.number().int().min(1).max(4),
    startsOn: z.string().date(),
    endsOn: z.string().date(),
    isCurrent: z.boolean().default(false),
  })
  .refine((v) => v.endsOn > v.startsOn, {
    path: ["endsOn"],
    message: "Term end date must be after start date.",
  });

export const createSectionSchema = z.object({
  institutionId: z.string().uuid(),
  departmentId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  name: z.string().trim().min(1).max(40),
  yearOfStudy: z.coerce.number().int().min(1).max(7),
  programType: z.string().trim().min(2).max(40).default("Regular"),
});

export const createCourseSchema = z.object({
  institutionId: z.string().uuid(),
  departmentId: z.string().uuid(),
  code: z.string().trim().toUpperCase().min(2).max(32),
  title: z.string().trim().min(2).max(180),
  creditHours: z.coerce.number().min(0.5).max(12).default(3),
  description: z.string().trim().max(500).optional(),
});

export const createCourseOfferingSchema = z.object({
  institutionId: z.string().uuid(),
  departmentId: z.string().uuid(),
  courseId: z.string().uuid(),
  academicTermId: z.string().uuid(),
  sectionId: z.string().uuid(),
  minAttendancePct: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? null : Number(val)),
    z.number().min(10).max(100).nullable(),
  ),
});

export const createClassScheduleSchema = z
  .object({
    institutionId: z.string().uuid(),
    courseOfferingId: z.string().uuid(),
    dayOfWeek: z.coerce.number().int().min(0).max(6),
    startsAtTime: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM 24-hour time."),
    endsAtTime: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM 24-hour time."),
    roomLabel: z.string().trim().min(1).max(80),
  })
  .refine((v) => v.endsAtTime > v.startsAtTime, {
    path: ["endsAtTime"],
    message: "Class end time must be after start time.",
  });

export const assignLecturerSchema = z.object({
  institutionId: z.string().uuid(),
  courseOfferingId: z.string().uuid(),
  lecturerUserId: z.string().uuid(),
  isPrimary: z.boolean().default(true),
});

export const enrollStudentSchema = z.object({
  institutionId: z.string().uuid(),
  courseOfferingId: z.string().uuid(),
  studentUserId: z.string().uuid(),
});

export const reviewMembershipSchema = z.object({
  membershipId: z.string().uuid(),
  decision: z.enum(["active", "rejected", "suspended"]),
  departmentId: z.string().uuid().optional().or(z.literal("")),
  note: z.string().trim().max(300).optional(),
});

export const rosterRowSchema = z.object({
  institutionalIdNumber: z.string().trim().min(2).max(60),
  email: z.string().trim().toLowerCase().email(),
  fullName: z.string().trim().min(2).max(140),
  intendedRole: z.enum(institutionRoleValues),
  departmentCode: z.string().trim().toUpperCase().optional(),
});

export type ParsedRosterRow = z.infer<typeof rosterRowSchema>;

export interface RosterCsvParseResult {
  rows: ParsedRosterRow[];
  errors: { line: number; message: string }[];
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Parses CSV roster data formatted as:
 * institutional_id_number,email,full_name,intended_role,department_code
 */
export function parseRosterCsv(rawCsv: string): RosterCsvParseResult {
  const lines = rawCsv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return { rows: [], errors: [{ line: 1, message: "CSV input is empty." }] };
  }

  const firstCols = splitCsvLine(lines[0]!).map((c) => c.toLowerCase());
  const hasHeader =
    firstCols.includes("email") ||
    firstCols.includes("institutional_id_number") ||
    firstCols.includes("full_name");

  const startIndex = hasHeader ? 1 : 0;
  const rows: ParsedRosterRow[] = [];
  const errors: { line: number; message: string }[] = [];
  const seenEmails = new Set<string>();

  for (let i = startIndex; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]!);
    const lineNum = i + 1;

    if (cols.length < 4) {
      errors.push({
        line: lineNum,
        message: "Expected at least 4 columns: id_number, email, full_name, role.",
      });
      continue;
    }

    const parsed = rosterRowSchema.safeParse({
      institutionalIdNumber: cols[0],
      email: cols[1],
      fullName: cols[2],
      intendedRole: cols[3]?.toLowerCase(),
      departmentCode: cols[4] || undefined,
    });

    if (!parsed.success) {
      errors.push({
        line: lineNum,
        message: parsed.error.issues[0]?.message ?? "Invalid row format.",
      });
      continue;
    }

    const dedupeKey = `${parsed.data.email}:${parsed.data.intendedRole}`;
    if (seenEmails.has(dedupeKey)) {
      errors.push({
        line: lineNum,
        message: `Duplicate email and role in CSV (${parsed.data.email}).`,
      });
      continue;
    }
    seenEmails.add(dedupeKey);
    rows.push(parsed.data);
  }

  return { rows, errors };
}
