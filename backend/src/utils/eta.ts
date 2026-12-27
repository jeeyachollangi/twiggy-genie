const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
}

/**
 * Travel time model: ~17 km/h average urban delivery speed (~3.5 min/km),
 * clamped to at least 5 minutes for pickup/handoff.
 */
export function calculateTravelMinutes(distanceKm: number): number {
  return Math.max(5, Math.round(distanceKm * 3.5));
}

/**
 * Delivery ETA = Preparation Time + Distance-Based Travel Time
 */
export function calculateDeliveryEta(
  prepMinutes: number,
  restaurantLat: number,
  restaurantLng: number,
  userLat: number,
  userLng: number
): { distanceKm: number; travelMinutes: number; prepMinutes: number; etaMinutes: number } {
  const distanceKm = haversineDistanceKm(restaurantLat, restaurantLng, userLat, userLng);
  const travelMinutes = calculateTravelMinutes(distanceKm);
  return {
    distanceKm,
    travelMinutes,
    prepMinutes,
    etaMinutes: prepMinutes + travelMinutes,
  };
}
