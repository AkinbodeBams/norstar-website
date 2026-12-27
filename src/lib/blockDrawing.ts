/** Dimensioned block views as SVG markup, shared by the product range (2D view),
 * the product details page and the admin profile. Schematic, not for manufacture. */
import type { ProfileSpec } from '../admin/profileSpecs';

export interface BlockDrawing { viewBox: string; inner: string; ariaLabel: string }
/** `stack`: views in one column. `row`: two columns. */
export type DrawingArrange = 'stack' | 'row';
interface View { title: string; w: number; h: number; draw: () => void }

export function drawBlock(L: number, W: number, H: number, spec: ProfileSpec | null, label: string,
  arrange: DrawingArrange = 'stack', options: { mould?: boolean } = {}): BlockDrawing {
  const n = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  let parts: string[] = [];
  const tick = (x: number, y: number) => `<line class="d" x1="${x - 4}" y1="${y + 4}" x2="${x + 4}" y2="${y - 4}"/>`;
  const hdim = (x1: number, x2: number, y: number, text: string) => parts.push(
    `<line class="d" x1="${x1}" y1="${y}" x2="${x2}" y2="${y}"/>`, tick(x1, y), tick(x2, y),
    `<text x="${(x1 + x2) / 2}" y="${y - 6}" text-anchor="middle" class="${x2 - x1 < 40 ? 't t-sm' : 't'}">${text}</text>`);
  const vdim = (y1: number, y2: number, x: number, text: string) => parts.push(
    `<line class="d" x1="${x}" y1="${y1}" x2="${x}" y2="${y2}"/>`, tick(x, y1), tick(x, y2),
    `<text x="${x + 8}" y="${(y1 + y2) / 2 + 4}" class="${y2 - y1 < 40 ? 't t-sm' : 't'}">${text}</text>`);
  const hchain = (segs: number[], y: number) => segs.reduce((x, s) => (hdim(x, x + s, y, n(s)), x + s), 0);
  const vchain = (segs: number[], x: number) => segs.reduce((y, s) => (vdim(y, y + s, x, n(s)), y + s), 0);
  const shape = (cls: string, points: number[][]) =>
    parts.push(`<polygon class="${cls}" points="${points.map((p) => p.map((v) => +v.toFixed(1)).join(',')).join(' ')}"/>`);
  const rect = (cls: string, x: number, y: number, w: number, h: number, rx = 0) =>
    parts.push(`<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`);
  const oval = (cx: number, cy: number, rx: number, ry: number, tilt = 0) => parts.push(
    `<ellipse class="c" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${tilt} ${cx.toFixed(1)} ${cy.toFixed(1)})"/>`);

  const hollow = spec?.drawn && spec.kind === 'hollow' ? spec.wallMm : null;
  const porous = spec?.drawn && spec.kind === 'porous' ? spec.layout ?? 'two-row' : null;
  // 9-inch porous openings as [x, y, rx, ry] around the centre, in layout units.
  const nine = [
    ...[-1.4, -0.5, 0.45, 1.38].map((x) => [x, -0.56, 0.38, 0.2]),
    ...[-1.42, -0.46, 0.55, 1.42].map((x) => [x, 0.56, 0.38, 0.2]),
    ...[-0.93, 0, 0.93].map((x) => [x, 0, 0.36, 0.2]),
    [-1.52, 0, 0.11, 0.11], [1.53, 0, 0.14, 0.1],
  ];

  /** Outline of a face, with the end grooves or notches. */
  const face = () => {
    if (hollow) {
      const e = 10, s = hollow;
      shape('o body', [[0, 0], [L, 0], [L, s], [L - e, s], [L - e, W - s], [L, W - s], [L, W], [0, W], [0, W - s], [e, W - s], [e, s], [0, s]]);
    } else if (porous) {
      const r = porous === 'two-row' ? 10 : 14, m = W / 2;
      parts.push(`<path class="o body" d="M0 0H${L}V${m - r}A${r} ${r} 0 0 0 ${L} ${m + r}V${W}H0V${m + r}A${r} ${r} 0 0 0 0 ${m - r}Z"/>`);
    } else rect('o body', 0, 0, L, W);
  };

  const plan = () => {
    face();
    if (hollow) {
      const s = hollow;
      for (const x of [10 + s, 10 + s + 170 + s]) rect('c', x, s, 170, W - 2 * s, 14);
      hchain([10, s, 170, s, 170, s, 10], W + 34);
      vchain([s, W - 2 * s, s], L + 30);
      return;
    }
    if (porous === 'two-row') {
      for (let i = 0; i < 4; i++) oval(63 + i * 108, 41.5, 45, 23.5);
      for (let i = 0; i < 3; i++) oval(117 + i * 108, W - 41.5, 45, 23.5);
      for (const x of [36, L - 36]) oval(x, W - 41.5, 18, 18);
      hchain([18, 90, 18, 90, 18, 90, 18, 90, 18], W + 34);
      vchain([18, 47, 20, 47, 18], L + 30);
      return;
    }
    if (porous === 'three-row') {
      for (const [x, y, a, b] of nine) oval(L / 2 + (x * L) / 3.9, W / 2 - (y * W) / 1.9, (a * L) / 3.9, (b * W) / 1.9, -11);
    }
    hdim(0, L, W + 34, n(L));
    vdim(0, W, L + 30, n(W));
  };

  const underside = () => {
    face();
    const s = hollow!;
    for (const x of [40, 260]) rect('c', x, s, 150, W - 2 * s, 14);
    rect('c', 220, s, 10, W - 2 * s);
    hchain([10, s, 150, s, 10, s, 150, s, 10], W + 34);
  };

  /** Cut along the length: openings taper from the top face downwards. */
  const section = () => {
    rect('o body', 0, 0, L, H);
    if (hollow) {
      // 170 at the top face, 150 underneath; open right through.
      shape('c', [[40, 0], [210, 0], [190, H], [40, H]]);
      shape('c', [[240, 0], [410, 0], [410, H], [260, H]]);
    } else {
      // Porous blocks have a closed 20 mm base.
      const spans = porous === 'two-row'
        ? [0, 1, 2, 3].map((i) => [18 + i * 108, 108 + i * 108])
        : nine.slice(0, 4).map(([x, , a]) => [L / 2 + ((x - a) * L) / 3.9, L / 2 + ((x + a) * L) / 3.9]);
      for (const [a, b] of spans) shape('c', [[a, 0], [b, 0], [b - 5, H - 20], [a + 5, H - 20]]);
      vdim(H - 20, H, -34, '20');
    }
    hdim(0, L, H + 34, n(L));
    vdim(0, H, L + 30, n(H));
  };

  const views: View[] = [{ title: hollow ? 'TOP FACE' : 'PLAN', w: L, h: W, draw: plan }];
  if (hollow) views.push({ title: 'UNDERSIDE', w: L, h: W, draw: underside });
  if (hollow || porous) views.push({ title: porous === 'three-row' ? 'SECTION (ASSUMED)' : 'SECTION A–A', w: L, h: H, draw: section });
  views.push({ title: 'ELEVATION', w: L, h: H, draw: () => { rect('o body', 0, 0, L, H); hdim(0, L, H + 34, n(L)); vdim(0, H, L + 30, n(H)); } });

  if (options.mould && spec?.perMould && spec.mouldMm && spec.mouldInnerMm) {
    const [mw, mh] = spec.mouldMm, [iw, ih] = spec.mouldInnerMm, count = spec.perMould;
    const k = L / mw, gap = 11.5;
    views.push({ title: `MOULD (${count} PER CYCLE)`, w: L, h: mh * k, draw: () => {
      rect('o body', 0, 0, L, mh * k);
      rect('o', ((mw - iw) / 2) * k, ((mh - ih) / 2) * k, iw * k, ih * k);
      const start = (mw - count * W - (count - 1) * gap) / 2;
      for (let i = 0; i < count; i++) {
        // One top face, turned so the block's length runs down the mould.
        const before = parts.length;
        plan();
        const block = parts.splice(before).filter((p) => !p.startsWith('<text') && !p.startsWith('<line')).join('');
        parts.push(`<g transform="translate(${(start + i * (W + gap) + W) * k} ${((mh - L) / 2) * k}) scale(${k}) rotate(90)">${block}</g>`);
      }
      hdim(0, L, mh * k + 34, n(mw));
      vdim(0, mh * k, L + 30, n(mh));
    } });
  }

  const cols = arrange === 'row' ? 2 : 1;
  const out: string[] = [];
  let x = 0, y = 0, tallest = 0, height = 0;
  views.forEach((view, i) => {
    parts = [`<text x="0" y="-26" class="cap">${view.title}</text>`];
    view.draw();
    out.push(`<g transform="translate(${x} ${y})">${parts.join('')}</g>`);
    tallest = Math.max(tallest, view.h);
    height = Math.max(height, y + view.h + 60);
    x += L + 160;
    if ((i + 1) % cols === 0) { x = 0; y += tallest + 130; tallest = 0; }
  });

  return {
    viewBox: `-60 -60 ${cols * (L + 160)} ${height + 70}`,
    inner: out.join(''),
    ariaLabel: `Dimensioned drawing of ${label}: ${n(L)} by ${n(W)} by ${n(H)} millimetres`,
  };
}