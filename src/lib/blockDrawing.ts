/** Dimensioned plan + elevation drawing of a block, as SVG markup.
 * Shared by the admin profile page and the home-page product range (2D view).
 * Cavities are drawn only when a spec with a supplied drawing exists.
 * Schematic, not for manufacture. */
import type { ProfileSpec } from '../admin/profileSpecs';

export interface BlockDrawing {
  viewBox: string;
  /** SVG child markup (lines, rects, text) */
  inner: string;
  ariaLabel: string;
}

/** `stack`: elevation under the plan (tall). `row`: elevation beside the plan (wide). */
export type DrawingArrange = 'stack' | 'row';

export function drawBlock(L: number, W: number, H: number, spec: ProfileSpec | null, label: string, arrange: DrawingArrange = 'stack'): BlockDrawing {
  const n = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  const parts: string[] = [];

  /** horizontal dimension line with CAD-style ticks */
  const hdim = (x1: number, x2: number, y: number, text: string) => {
    const small = x2 - x1 < 40;
    parts.push(
      `<line class="d" x1="${x1}" y1="${y}" x2="${x2}" y2="${y}"/>`,
      `<line class="d" x1="${x1 - 4}" y1="${y + 4}" x2="${x1 + 4}" y2="${y - 4}"/>`,
      `<line class="d" x1="${x2 - 4}" y1="${y + 4}" x2="${x2 + 4}" y2="${y - 4}"/>`,
      `<text x="${(x1 + x2) / 2}" y="${y - 6}" text-anchor="middle" class="${small ? 't t-sm' : 't'}">${text}</text>`,
    );
  };
  /** vertical dimension line */
  const vdim = (y1: number, y2: number, x: number, text: string) => {
    const small = y2 - y1 < 40;
    parts.push(
      `<line class="d" x1="${x}" y1="${y1}" x2="${x}" y2="${y2}"/>`,
      `<line class="d" x1="${x - 4}" y1="${y1 + 4}" x2="${x + 4}" y2="${y1 - 4}"/>`,
      `<line class="d" x1="${x - 4}" y1="${y2 + 4}" x2="${x + 4}" y2="${y2 - 4}"/>`,
      `<text x="${x + 8}" y="${(y1 + y2) / 2 + 4}" class="${small ? 't t-sm' : 't'}">${text}</text>`,
    );
  };

  // ---- Plan view (length x width) ----
  parts.push(`<text x="0" y="-44" class="cap">PLAN</text>`);
  parts.push(`<rect class="o body" x="0" y="0" width="${L}" height="${W}"/>`);

  if (spec?.drawn && spec.kind === 'hollow' && spec.wallMm) {
    const wall = spec.wallMm;
    const cavLen = 170;
    const x0 = 10 + wall;
    const x1 = x0 + cavLen + wall;
    for (const x of [x0, x1]) {
      parts.push(`<rect class="c" x="${x}" y="${wall}" width="${cavLen}" height="${W - 2 * wall}" rx="14"/>`);
    }
    // length chain as on the drawing: 10 | 30 | 170 | 30 | 170 | 30 | 10
    const chain = [10, wall, cavLen, wall, cavLen, wall, 10];
    let x = 0;
    for (const seg of chain) { hdim(x, x + seg, W + 34, n(seg)); x += seg; }
    // width chain: 30 | cavity | 30
    const wchain = [wall, W - 2 * wall, wall];
    let y = 0;
    for (const seg of wchain) { vdim(y, y + seg, L + 30, n(seg)); y += seg; }
  } else if (spec?.drawn && spec.kind === 'porous' && spec.layout === 'three-row') {
    // 9-inch porous: leaf-shaped openings, 4 + (small, 3 large, small) + 4, one notch in the middle of each end.
    const sx = L / 3.9;
    const sy = W / 1.9;
    const leaf = (x: number, y: number, a: number, b: number, tilt: number) =>
      parts.push(`<ellipse class="c" cx="${(L / 2 + x * sx).toFixed(1)}" cy="${(W / 2 - y * sy).toFixed(1)}" rx="${(a * sx).toFixed(1)}" ry="${(b * sy).toFixed(1)}" transform="rotate(${(-tilt * 180 / Math.PI).toFixed(1)} ${(L / 2 + x * sx).toFixed(1)} ${(W / 2 - y * sy).toFixed(1)})"/>`);
    const yc = 0.56;
    for (const x of [-1.4, -0.5, 0.45, 1.38]) leaf(x, -yc, 0.38, 0.2, 0.2);
    for (const x of [-1.42, -0.46, 0.55, 1.42]) leaf(x, yc, 0.38, 0.2, 0.2);
    leaf(-1.52, 0, 0.11, 0.11, 0);
    for (const x of [-0.93, 0, 0.93]) leaf(x, 0, 0.36, 0.2, 0.2);
    leaf(1.53, 0, 0.14, 0.1, 0.3);
    // end notches (28 wide, 20 deep)
    const nw = 14;
    const nd = 20;
    parts.push(
      `<rect class="n" x="0" y="${W / 2 - nw}" width="${nd}" height="${2 * nw}"/>`,
      `<polyline class="o" points="0,${W / 2 - nw} ${nd},${W / 2 - nw} ${nd},${W / 2 + nw} 0,${W / 2 + nw}"/>`,
      `<rect class="n" x="${L - nd}" y="${W / 2 - nw}" width="${nd}" height="${2 * nw}"/>`,
      `<polyline class="o" points="${L},${W / 2 - nw} ${L - nd},${W / 2 - nw} ${L - nd},${W / 2 + nw} ${L},${W / 2 + nw}"/>`,
    );
    hdim(0, L, W + 34, n(L));
    vdim(0, W, L + 30, n(W));
  } else if (spec?.drawn && spec.kind === 'porous') {
    const web = 18;
    const hole = 90;
    const colW = 47;
    const rowA = web + colW / 2;
    const rowB = W - web - colW / 2;
    for (let i = 0; i < 4; i += 1) {
      parts.push(`<ellipse class="c" cx="${web + hole / 2 + i * (hole + web)}" cy="${rowA}" rx="${hole / 2}" ry="${colW / 2}"/>`);
    }
    for (let i = 0; i < 3; i += 1) {
      parts.push(`<ellipse class="c" cx="${web + hole + web / 2 + i * (hole + web)}" cy="${rowB}" rx="${hole / 2}" ry="${colW / 2}"/>`);
    }
    for (const cx of [22, L - 22]) parts.push(`<circle class="c" cx="${cx}" cy="${rowB}" r="9"/>`);
    for (const cx of [L / 2]) { parts.push(`<circle class="c" cx="${cx}" cy="0" r="10"/>`, `<circle class="c" cx="${cx}" cy="${W}" r="10"/>`); }
    hdim(0, L, W + 34, n(L));
    vdim(0, W, L + 30, n(W));
  } else {
    hdim(0, L, W + 34, n(L));
    vdim(0, W, L + 30, n(W));
  }

  // ---- Elevation (length x height) ----
  const row = arrange === 'row';
  const gap = row ? 0 : W + 120;
  const ox = row ? L + 120 : 0;
  if (row) parts.push(`<g transform="translate(${ox} 0)">`);
  parts.push(`<text x="0" y="${row ? -44 : gap - 26}" class="cap">ELEVATION</text>`);
  parts.push(`<rect class="o body" x="0" y="${gap}" width="${L}" height="${H}"/>`);
  hdim(0, L, gap + H + 34, n(L));
  vdim(gap, gap + H, L + 30, n(H));
  if (row) parts.push('</g>');

  const totalH = row ? Math.max(W, H) + 70 : gap + H + 70;
  const viewBox = `-30 -60 ${ox + L + 150} ${totalH + 60}`;
  return {
    viewBox,
    inner: parts.join(''),
    ariaLabel: `Dimensioned drawing of ${label}: ${n(L)} by ${n(W)} by ${n(H)} millimetres`,
  };
}
