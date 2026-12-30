const EARTH_RADIUS_METERS = 6_371_000;

export interface GeofenceCheckResult {
  withinRadius: boolean;
  distanceMeters: number;
  radiusMeters: number;
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function isValidCoordinates(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Menghitung jarak antara dua titik koordinat GPS dalam meter
 * menggunakan rumus Haversine.
 */
export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  if (!isValidCoordinates(lat1, lng1) || !isValidCoordinates(lat2, lng2)) {
    throw new Error("Koordinat GPS tidak valid.");
  }

  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c * 100) / 100;
}

export function isWithinGeofence(
  userLat: number,
  userLng: number,
  branchLat: number,
  branchLng: number,
  radiusMeters: number
): GeofenceCheckResult {
  const distanceMeters = calculateDistanceMeters(
    userLat,
    userLng,
    branchLat,
    branchLng
  );

  return {
    withinRadius: distanceMeters <= radiusMeters,
    distanceMeters,
    radiusMeters,
  };
}
