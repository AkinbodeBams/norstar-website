/** Production details taken from the supplied block drawings
 * (450x150x225x6 hollow, 450x225x225x4 hollow, 450x150x225x6 porous elliptic)
 * and the 9-inch porous block picture (450x225x225, leaf-shaped openings).
 * They are not stored in the database yet. All values are millimetres.
 * Add a row here when a new drawing arrives. */
export interface ProfileSpec {
  kind: 'hollow' | 'porous';
  /** true when a drawing was supplied, so the cavity layout can be drawn */
  drawn: boolean;
  /** solid wall around the cavities */
  wallMm: number | null;
  cavities: string;
  /** blocks pressed per mould cycle */
  perMould: number | null;
  /** outer mould frame and inner moulding area */
  mouldMm: [number, number] | null;
  mouldInnerMm: [number, number] | null;
  /** porous only: how the openings are laid out in plan */
  layout?: 'two-row' | 'three-row';
  /** caption under the drawing when `drawn` is true (default: generic text) */
  drawnNote?: string;
  note?: string;
}

export function profileSpec(categoryCode: string, widthMm: number | null): ProfileSpec | null {
  if (categoryCode === 'hollow' && widthMm === 150) {
    return { kind: 'hollow', drawn: true, wallMm: 30, cavities: '2 rectangular, 170 × 90', perMould: 6, mouldMm: [1100, 550], mouldInnerMm: [980.5, 473] };
  }
  if (categoryCode === 'hollow' && widthMm === 225) {
    return { kind: 'hollow', drawn: true, wallMm: 30, cavities: '2 rectangular, 170 × 165', perMould: 4, mouldMm: [1100, 550], mouldInnerMm: [957.5, 473] };
  }
  if (categoryCode === 'porous' && widthMm === 150) {
    return { kind: 'porous', drawn: true, layout: 'two-row', wallMm: 18, cavities: 'Elliptical, 90 × 47, staggered in two rows', perMould: 6, mouldMm: [1100, 550], mouldInnerMm: [980.5, 473] };
  }
  if (categoryCode === 'porous' && widthMm === 225) {
    return {
      kind: 'porous', drawn: true, layout: 'three-row', wallMm: null,
      cavities: '13 leaf-shaped openings in three rows (4 + 5 + 4), the two end ones small',
      perMould: null, mouldMm: null, mouldInnerMm: null,
      drawnNote: 'Schematic from the 9-inch porous block picture; the opening layout is approximate, outer dimensions are exact. Millimetres.',
    };
  }
  if (categoryCode === 'porous') {
    return { kind: 'porous', drawn: false, wallMm: null, cavities: 'Elliptical', perMould: null, mouldMm: null, mouldInnerMm: null, note: 'No drawing supplied yet for this size, so only the outer dimensions are drawn.' };
  }
  return null;
}