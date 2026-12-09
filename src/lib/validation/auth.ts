import { z } from "zod";

export const institutionRoleValues = [
  "institution_admin",
  "department_admin",
  "lecturer",
  "student",
  "event_organizer",
] as const;

export const onboardingSelectableRoles = [
  "student",
  "lecturer",
  "event_organizer",
  "department_admin",
] as const;

export const signInSchema = z.object({
  email: z.string().trim().email("Enter a valid institutional email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export const signUpSchema = z
  .object({
    fullName: z.string().trim().min(2, "Enter your full legal name.").max(120),
    email: z.string().trim().email("Enter a valid institutional email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128)
      .regex(/[A-Z]/, "Password must include at least one uppercase letter.")
      .regex(/[a-z]/, "Password must include at least one lowercase letter.")
      .regex(/[0-9]/, "Password must include at least one number."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter the email address associated with your account."),
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .regex(/[A-Z]/, "Password must include at least one uppercase letter.")
      .regex(/[a-z]/, "Password must include at least one lowercase letter.")
      .regex(/[0-9]/, "Password must include at least one number."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const onboardingClaimSchema = z.object({
  institutionId: z.string().uuid("Select your institution."),
  departmentId: z.string().uuid().optional().or(z.literal("")),
  institutionalIdNumber: z
    .string()
    .trim()
    .min(3, "Enter your institutional ID number (e.g., ETS0123/14).")
    .max(60),
  intendedRole: z.enum(onboardingSelectableRoles),
  note: z.string().trim().max(300).optional(),
});
