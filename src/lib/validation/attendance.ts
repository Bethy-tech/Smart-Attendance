import { z } from "zod";

export const openSessionSchema = z
  .object({
    courseOfferingId: z.string().uuid().optional().nullable(),
    eventId: z.string().uuid().optional().nullable(),
    title: z.string().trim().min(2, "Enter a session title.").max(160),
    windowMinutes: z.coerce.number().int().min(1).max(180).default(10),
    qrRotationSeconds: z.coerce.number().int().min(5).max(60).default(12),
    requirePin: z.boolean().default(false),
    requireGeofence: z.boolean().default(false),
    geofenceLat: z.number().min(-90).max(90).optional().nullable(),
    geofenceLng: z.number().min(-180).max(180).optional().nullable(),
    geofenceRadiusMeters: z.coerce.number().int().min(20).max(2000).optional().nullable(),
  })
  .refine(
    (data) =>
      (Boolean(data.courseOfferingId) && !data.eventId) ||
      (!data.courseOfferingId && Boolean(data.eventId)),
    {
      message: "Specify either a course offering or an event.",
    },
  )
  .refine(
    (data) =>
      !data.requireGeofence ||
      (typeof data.geofenceLat === "number" &&
        typeof data.geofenceLng === "number" &&
        typeof data.geofenceRadiusMeters === "number"),
    {
      message: "Geofence coordinates and radius are required when geofencing is enabled.",
    },
  );

export const qrCheckInSchema = z.object({
  qrPayload: z.string().trim().min(20, "Invalid QR code."),
  pinCode: z.string().trim().max(12).optional().nullable(),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
});

export const manualAttendanceSchema = z.object({
  studentUserId: z.string().uuid(),
  status: z.enum(["present", "absent", "excused"]),
  reason: z.string().trim().min(3, "Provide a clear reason for manual modification.").max(300),
});

export const submitCorrectionSchema = z.object({
  attendanceRecordId: z.string().uuid(),
  requestedStatus: z.enum(["present", "excused"]),
  reason: z.string().trim().min(5, "Explain why this record should be reviewed.").max(500),
  evidenceNote: z.string().trim().max(400).optional().nullable(),
});

export const reviewCorrectionSchema = z.object({
  requestId: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  reviewNote: z.string().trim().max(400).optional().nullable(),
});
