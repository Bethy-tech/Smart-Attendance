import { z } from "zod";

export const createOrganizationSchema = z.object({
  institutionId: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(2, "Enter organization or club name.").max(140),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, or hyphens.")
    .min(2)
    .max(60),
  kind: z.enum(["club", "community", "society", "external"]).default("club"),
  description: z.string().trim().max(400).optional(),
});

export const createEventSchema = z
  .object({
    institutionId: z.string().uuid().optional().nullable(),
    organizationId: z.string().uuid().optional().nullable(),
    title: z.string().trim().min(3, "Enter event title.").max(160),
    description: z.string().trim().max(800).optional(),
    venue: z.string().trim().min(2, "Enter event venue.").max(140),
    startsAt: z.string().min(1, "Start time is required."),
    endsAt: z.string().min(1, "End time is required."),
    eligibilityMode: z
      .enum([
        "open_authenticated",
        "institution_members",
        "organization_members",
        "registered_only",
      ])
      .default("open_authenticated"),
  })
  .refine((data) => new Date(data.endsAt).getTime() > new Date(data.startsAt).getTime(), {
    path: ["endsAt"],
    message: "Event end time must be after start time.",
  });
