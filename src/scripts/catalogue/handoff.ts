// Shared framing for the Standards blocks, and for the single hollow block the Meet story ends
// on. The story's last frame is built from these same numbers (camera distance, view offset,
// block tilt, turn and sway, all on the stage's shared clock), so when Standards takes over
// the screen its first block is already exactly where the story left it.
export const HOVER = 5.6;   // hang height above the shadow floor
export const DROP_IN = 13;  // start height above the hover point
export const DROP_OUT = 16; // fall distance on the way out
export const FRAME_R = 2.5; // footprint radius each block is framed at
export const FOV = 30;
export const ELEV = 0.17;   // camera rise per unit of distance

// Tilt towards the camera so the face that tells the product apart is visible:
// cores on hollow blocks, the outline on pavers, the split face on the square paver.
const TILT: Record<string, [number, number]> = {
  concrete: [0.5, -0.12], stone: [0.5, -0.12], lebanese: [0.55, -0.1],
  iblock: [0.45, -0.12], quad: [0.95, -0.08],
};
const PAVER_TILT: [number, number] = [1.0, -0.1];
export const tiltFor = (type: string) => TILT[type] ?? PAVER_TILT;
/** Gentle normalisation: small pavers read larger, without matching a 9-inch block. */
export const scaleFor = (radius: number) => Math.pow(FRAME_R / radius, 0.6);
export const baseTurn = (i: number) => -0.6 + (i % 2 ? 0.25 : -0.15);

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOutBack = (t: number) => { const s = 1.25, u = t - 1; return 1 + (s + 1) * u * u * u + s * u * u; };

/** Beat-local pose of Standards block i. `l`: 0–0.25 drop in, 0.25–0.8 hang, 0.8–1.05 fall away. */
export function blockPose(i: number, l: number, time: number) {
  let y = HOVER, extra = 0;
  if (l < 0.25) {
    const e = clamp01((l + 0.25) / 0.5);
    y += (1 - easeOutBack(e)) * DROP_IN;
    extra = (1 - e) * 1.4;
  } else if (l > 0.8) {
    const f = clamp01((l - 0.8) / 0.25);
    y -= f * f * DROP_OUT;
    extra = -f * 0.5;
  }
  y += Math.sin(time * 1.1 + i) * 0.1; // hanging, not fixed
  // Turns with scroll and sways a little; settles three-quarter on mid-hang.
  const turn = baseTurn(i) + (l - 0.5) * 1.5 + Math.sin(time * 0.35 + i) * 0.3 + extra;
  return { y, turn };
}

/** Standards camera for a w × h view: distance from the look-at point and the view offset. */
export function framing(w: number, h: number) {
  const aspect = w / h, side = w > 760; // copy beside the block above 760 px, below it on phones
  // Pull back so the turning block fits the width it has (about half of it beside the copy).
  const dist = Math.max(24, 3.7 / (Math.tan((FOV / 2) * (Math.PI / 180)) * aspect * (side ? 0.55 : 1)));
  // Beside the copy: hang the block right of centre. Phones: lift it above the copy.
  const offset: [number, number] = side ? [-w * 0.21, 0] : [0, h * 0.17];
  return { dist, offset };
}
