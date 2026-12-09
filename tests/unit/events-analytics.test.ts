// @vitest-environment node
import { describe, expect, it } from "vitest";

import { generateExplainableInsights } from "@/lib/analytics/insights";
import { createEventSchema, createOrganizationSchema } from "@/lib/validation/events";

describe("Events validation & Explainable analytics insights", () => {
  it("validates organization slug and event time boundaries", () => {
    expect(
      createOrganizationSchema.safeParse({
        name: "AWS Cloud Club AASTU",
        slug: "aws-cloud-club-aastu",
        kind: "club",
      }).success,
    ).toBe(true);

    expect(
      createEventSchema.safeParse({
        title: "Workshop",
        venue: "Blue Hall",
        startsAt: "2026-10-01T14:00:00Z",
        endsAt: "2026-10-01T12:00:00Z",
        eligibilityMode: "open_authenticated",
      }).success,
    ).toBe(false);
  });

  it("produces evidence-cited, non-punitive insights from real aggregates", () => {
    const insights = generateExplainableInsights({
      overallAttendancePct: 72.5,
      closedSessionCount: 4,
      offerings: [
        {
          offeringId: "off-1",
          courseCode: "SENG-3042",
          courseTitle: "Distributed Systems",
          sectionLabel: "Y3 Section A",
          sessionCount: 4,
          presentOrExcusedCount: 29,
          totalRecordCount: 40,
          attendanceRatePct: 72.5,
        },
      ],
      atRiskStudents: [
        {
          userId: "u1",
          studentName: "Abebe",
          courseCode: "SENG-3042",
          attendancePct: 50,
          thresholdPct: 75,
          absentCount: 2,
          totalSessions: 4,
        },
      ],
      unresolvedAnomalyCount: 2,
    });

    expect(insights.map((i) => i.id)).toEqual([
      "low-course-attendance",
      "at-risk-students",
      "anomaly-review",
    ]);
  });
});
