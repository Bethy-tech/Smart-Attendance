// @vitest-environment node
import { describe, expect, it } from "vitest";

import { resolveDefaultHomePath } from "@/lib/auth/guards";
import type { AuthSessionContext } from "@/lib/auth/session";
import { onboardingClaimSchema, signUpSchema } from "@/lib/validation/auth";

describe("Auth validation schemas & role routing", () => {
  it("enforces strong password requirements during sign-up", () => {
    const weak = signUpSchema.safeParse({
      fullName: "Abebe Kebede",
      email: "abebe@aastustudent.edu.et",
      password: "password123",
      confirmPassword: "password123",
    });
    expect(weak.success).toBe(false);

    const valid = signUpSchema.safeParse({
      fullName: "Abebe Kebede",
      email: "abebe@aastustudent.edu.et",
      password: "Password123",
      confirmPassword: "Password123",
    });
    expect(valid.success).toBe(true);
  });

  it("validates onboarding claim payload cleanly", () => {
    const res = onboardingClaimSchema.safeParse({
      institutionId: "11111111-1111-4111-8111-111111111111",
      institutionalIdNumber: "ETS0412/14",
      intendedRole: "student",
    });
    expect(res.success).toBe(true);
  });

  it("routes multi-context users safely according to active membership priority", () => {
    const pendingCtx: AuthSessionContext = {
      databaseConfigured: true,
      user: {
        id: "u1",
        email: "student@aastustudent.edu.et",
        fullName: "Student User",
        isSuperAdmin: false,
      },
      memberships: [
        {
          id: "m1",
          institutionId: "i1",
          institutionName: "AASTU",
          institutionShortName: "AASTU",
          departmentId: null,
          institutionalIdNumber: "ETS0001/14",
          role: "student",
          status: "pending_verification",
        },
      ],
      organizations: [],
    };
    expect(resolveDefaultHomePath(pendingCtx)).toBe("/onboarding");

    const studentAndClubOrgCtx: AuthSessionContext = {
      ...pendingCtx,
      organizations: [
        { organizationId: "o1", organizationName: "GDG AASTU", role: "organizer" },
      ],
    };
    expect(resolveDefaultHomePath(studentAndClubOrgCtx)).toBe("/events");

    const lecturerCtx: AuthSessionContext = {
      ...pendingCtx,
      memberships: [
        {
          ...pendingCtx.memberships[0]!,
          role: "lecturer",
          status: "active",
        },
      ],
    };
    expect(resolveDefaultHomePath(lecturerCtx)).toBe("/lecturer");
  });
});
