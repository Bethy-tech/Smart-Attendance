export interface Coordinates {
  lat: number;
  lng: number;
}

export type AnomalyFlagCode =
  | "geofence_outside_radius"
  | "geofence_location_unavailable"
  | "submitted_near_window_close";

export interface AnomalyFlag {
  code: AnomalyFlagCode;
  detail: string;
}

/**
 * Computes great-circle distance in meters using the Haversine formula.
 */
export function haversineDistanceMeters(a: Coordinates, b: Coordinates): number {
  const EARTH_RADIUS_METERS = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
}

export function evaluateSoftAnomalies(params: {
  requireGeofence: boolean;
  geofenceCenter: Coordinates | null;
  geofenceRadiusMeters: number | null;
  studentCoordinates: Coordinates | null;
  closesAtIso: string;
  now?: Date;
}): AnomalyFlag[] {
  const flags: AnomalyFlag[] = [];
  const now = params.now ?? new Date();

  if (params.requireGeofence && params.geofenceCenter && params.geofenceRadiusMeters) {
    if (!params.studentCoordinates) {
      flags.push({
        code: "geofence_location_unavailable",
        detail: "Optional location signal was not provided by the browser.",
      });
    } else {
      const distanceMeters = Math.round(
        haversineDistanceMeters(params.geofenceCenter, params.studentCoordinates),
      );
      if (distanceMeters > params.geofenceRadiusMeters) {
        flags.push({
          code: "geofence_outside_radius",
          detail: `Reported ${distanceMeters}m from room center (configured radius ${params.geofenceRadiusMeters}m).`,
        });
      }
    }
  }

  const closesMs = new Date(params.closesAtIso).getTime();
  const remainingSec = (closesMs - now.getTime()) / 1000;
  if (remainingSec >= 0 && remainingSec <= 25) {
    flags.push({
      code: "submitted_near_window_close",
      detail: `Submitted ${Math.max(0, Math.round(remainingSec))}s before session close.`,
    });
  }

  return flags;
}
