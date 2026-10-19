// Shared map projection for the "Find us" section (3D scene and the SVG fallback).
// Equirectangular around Nigeria, longitudes scaled by cos(latitude) so shapes keep their
// proportions. One unit ≈ one degree of latitude (≈111 km). x east, y north.
export const ORIGIN = { lon: 8.3, lat: 9.1 };
const K = Math.cos((ORIGIN.lat * Math.PI) / 180);

export const project = (lon: number, lat: number): [number, number] => [(lon - ORIGIN.lon) * K, lat - ORIGIN.lat];

export const PLACES = {
  nigeria: { lon: 8.2, lat: 9.6 },
  abuja: { lon: 7.4951, lat: 9.0579 },
} as const;
