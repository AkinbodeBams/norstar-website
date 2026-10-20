// Tiny shared state between the particle field (ambient.ts) and the 3D stage, so the field
// never has to load three.js: the view on screen lends the dust a point to gather round.
export interface Attractor { x: number; y: number; r: number; strength: number }
// `covered`: the view on screen fills every pixel (the story's city ground), so full-screen layers
// behind it (particle field, atmosphere) can stop drawing until it no longer does.
export const bus: { attractor: Attractor | null; covered: boolean } = { attractor: null, covered: false };
