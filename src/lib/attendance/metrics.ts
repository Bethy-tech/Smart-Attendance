import type { AttendanceStatus } from "@/types/database";

export interface CourseAttendanceMetrics {
  totalSessions: number;
  presentCount: number;
  excusedCount: number;
  absentCount: number;
  pendingCount: number;
  attendancePct: number;
  thresholdPct: number;
  warningLevel: "healthy" | "approaching" | "below_threshold";
}

/**
 * Computes attendance percentage and threshold warning state from closed/recorded session statuses.
 * Excused records do not penalize the attendance ratio, while raw counts remain transparent.
 */
export function calculateCourseAttendanceMetrics(
  statuses: AttendanceStatus[],
  thresholdPct = 75,
): CourseAttendanceMetrics {
  let presentCount = 0;
  let excusedCount = 0;
  let absentCount = 0;
  let pendingCount = 0;

  for (const status of statuses) {
    if (status === "present") presentCount++;
    else if (status === "excused") excusedCount++;
    else if (status === "absent") absentCount++;
    else if (status === "pending_correction") pendingCount++;
  }

  const totalSessions = statuses.length;
  const attendancePct =
    totalSessions === 0
      ? 100
      : Math.round(((presentCount + excusedCount) / totalSessions) * 1000) / 10;

  let warningLevel: CourseAttendanceMetrics["warningLevel"] = "healthy";
  if (totalSessions > 0) {
    if (attendancePct < thresholdPct) {
      warningLevel = "below_threshold";
    } else if (attendancePct < thresholdPct + 5) {
      warningLevel = "approaching";
    }
  }

  return {
    totalSessions,
    presentCount,
    excusedCount,
    absentCount,
    pendingCount,
    attendancePct,
    thresholdPct,
    warningLevel,
  };
}
