// From the NorStar BlockForge company profile. Mix by volume, dry material; strengths are 28-day targets.
export const gradeSpecs: Record<string, { mpa: number; ratio: string; mix: [number, number, number]; uses: Record<string, string> }> = {
  industrial: { mpa: 7.5, ratio: '1 : 2 : 2', mix: [20, 40, 40], uses: {
    '9 inch': 'Foundations, load-bearing walls, multi-storey and commercial buildings.',
    '6 inch': 'Partitions and boundary walls that call for extra toughness.' } },
  plus: { mpa: 5, ratio: '1 : 3 : 3', mix: [14.3, 42.9, 42.9], uses: {
    '9 inch': 'Foundations, external walls and perimeter fences.',
    '6 inch': 'Internal walls, partitions and fencing.' } },
  standard: { mpa: 3.5, ratio: '1 : 1 : 5', mix: [14.3, 14.3, 71.4], uses: {
    '9 inch': 'Residential walls and perimeter fences.',
    '6 inch': 'Interior partitions, non-load-bearing walls and low fences.' } },
  porous: { mpa: 3.5, ratio: '1 : 1 : 5', mix: [14.3, 14.3, 71.4], uses: {
    '9 inch': 'Interior, exterior and load-bearing walls, subject to the structural design.',
    '6 inch': 'Partitions and walls where lower weight matters.' } },
};
