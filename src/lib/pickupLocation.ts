export interface PickupPin {
  latitude: number;
  longitude: number;
  label?: string;
}

export function validCoordinates(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export function mapLinks(pin: PickupPin) {
  if (!validCoordinates(pin.latitude, pin.longitude)) throw new Error("Invalid coordinates");
  const coordinates = `${pin.latitude},${pin.longitude}`;
  return {
    google: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coordinates)}`,
    apple: `https://maps.apple.com/?ll=${encodeURIComponent(coordinates)}&q=${encodeURIComponent(pin.label ?? "Pickup location")}`,
  };
}
