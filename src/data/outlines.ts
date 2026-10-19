// Interlocking paver plan outlines from the owner's catalogue (x = length, y = width, scene units).
export type Pt = [number, number];
export const PAVERS: Record<string, Pt[]> = {
  ishape: [[-1.2, -0.75], [-0.85, -0.75], [-0.7, -0.45], [0.7, -0.45], [0.85, -0.75], [1.2, -0.75], [1.2, 0.75], [0.85, 0.75], [0.7, 0.45], [-0.7, 0.45], [-0.85, 0.75], [-1.2, 0.75]],
  zigzag: [[-1.2, -0.35], [-1.2, 0.35], [-0.6, 0.75], [0, 0.35], [1.2, 0.35], [1.2, -0.35], [0.6, -0.75], [0, -0.35]],
  hexagon: [[-0.65, -0.85], [0.65, -0.85], [1.3, 0], [0.65, 0.85], [-0.65, 0.85], [-1.3, 0]],
  bowtie: [[-1.25, -0.75], [-1.25, 0.75], [-0.3, 0.35], [0.3, 0.35], [1.25, 0.75], [1.25, -0.75], [0.3, -0.35], [-0.3, -0.35]],
  rect: [[-1.1, -0.65], [1.1, -0.65], [1.1, 0.65], [-1.1, 0.65]],
  cross: [[-0.4, -1], [0.4, -1], [0.4, -0.4], [1, -0.4], [1, 0.4], [0.4, 0.4], [0.4, 1], [-0.4, 1], [-0.4, 0.4], [-1, 0.4], [-1, -0.4], [-0.4, -0.4]],
};

/** Plan-view SVG for selector tiles. Hollow/slab types get simple top views. */
export function planSvg(type: string): string {
  const pts = PAVERS[type];
  if (pts) {
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const sc = Math.min(52 / (x1 - x0), 22 / (y1 - y0));
    const p = pts.map((q) => `${(30 + (q[0] - (x0 + x1) / 2) * sc).toFixed(1)},${(13 - (q[1] - (y0 + y1) / 2) * sc).toFixed(1)}`).join(" ");
    return `<svg viewBox="0 0 60 26" aria-hidden="true"><polygon points="${p}"/></svg>`;
  }
  if (type === "quad") return '<svg viewBox="0 0 60 26" aria-hidden="true"><rect x="18" y="2" width="11" height="10.5" rx="1"/><rect x="31" y="2" width="11" height="10.5" rx="1"/><rect x="18" y="13.5" width="11" height="10.5" rx="1"/><rect x="31" y="13.5" width="11" height="10.5" rx="1"/></svg>';
  if (type === "iblock") return '<svg viewBox="0 0 60 26" aria-hidden="true"><path fill-rule="evenodd" d="M4 3h52v20H4z M10 11h40v4H10z"/></svg>';
  if (type === "lebanese") return '<svg viewBox="0 0 60 26" aria-hidden="true"><path fill-rule="evenodd" d="M4 3h52v20H4z M9 8.5a4 2.2 0 1 0 8 0a4 2.2 0 1 0-8 0 M20 8.5a4 2.2 0 1 0 8 0a4 2.2 0 1 0-8 0 M31 8.5a4 2.2 0 1 0 8 0a4 2.2 0 1 0-8 0 M42 8.5a4 2.2 0 1 0 8 0a4 2.2 0 1 0-8 0 M14 17.5a4 2.2 0 1 0 8 0a4 2.2 0 1 0-8 0 M25 17.5a4 2.2 0 1 0 8 0a4 2.2 0 1 0-8 0 M36 17.5a4 2.2 0 1 0 8 0a4 2.2 0 1 0-8 0"/></svg>';
  // two-core hollow
  return '<svg viewBox="0 0 60 26" aria-hidden="true"><path fill-rule="evenodd" d="M4 3h52v20H4z M10 7h16v12H10z M34 7h16v12H34z"/></svg>';
}
