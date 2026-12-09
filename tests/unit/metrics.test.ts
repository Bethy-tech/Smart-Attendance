// @vitest-environment node
import { describe, expect, it } from "vitest";

import { calculateCourseAttendanceMetrics } from "@/lib/attendance/metrics";

describe("Course attendance percentage & threshold warnings", () => {
  it("calculates healthy, approaching, and below_threshold states accurately", () => {
    const healthy = calculateCourseAttendanceMetrics(
      ["present", "present", "present", "present", "excused"],
      75,
    );
    expect(healthy.attendancePct).toBe(100);
    expect(healthy.warningLevel).toBe("healthy");

    // 4/5 = 80% -> >=75 and <80 -> healthy; 39/50 = 78% -> approaching (<75+5)
    const approaching = calculateCourseAttendanceMetrics(
      [...Array(39).fill("present"), ...Array(11).fill("absent")],
      75,
    );
    expect(approaching.attendancePct).toBe(78);
    expect(approaching.warningLevel).toBe("approaching");

    const critical = calculateCourseAttendanceMetrics(
      ["present", "present", "absent", "absent"],
      75,
    );
    expect(critical.attendancePct).toBe(50);
    expect(critical.warningLevel).toBe("below_threshold");
  });

  it("defaults cleanly to 100% healthy when no sessions have closed yet", () => {
    const empty = calculateCourseAttendanceMetrics([], 75);
    expect(empty.totalSessions).toBe(0);
    expect(empty.attendancePct).toBe(100);
    expect(empty.warningLevel).toBe("healthy");
  });
});
