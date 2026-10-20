// Tiny shared state between the particle field (ambient.ts) and the 3D stage, so the field
// never has to load three.js: the view on screen lends the dust a point to gather round.
export interface Attractor { x: number; y: number; r: number; strength: number }
export const bus: { attractor: Attractor | null } = { attractor: null };
