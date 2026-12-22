/** Makes a drawBlock() SVG appear as if drafted: outlines, openings, dimensions, then labels. */
export function drawIn(svg: SVGSVGElement) {
  const steps: [string, number, number][] = [
    ['.o', 0, 900], ['.c, .n', 650, 700], ['.d', 1200, 500],
  ];
  for (const [selector, start, duration] of steps) {
    svg.querySelectorAll<SVGElement>(selector).forEach((el, i) => {
      el.setAttribute('pathLength', '1');
      el.animate(
        [{ strokeDasharray: '1 1', strokeDashoffset: 1, fillOpacity: 0 }, { strokeDasharray: '1 1', strokeDashoffset: 0, fillOpacity: 1 }],
        { duration, delay: start + i * 45, easing: 'ease-in-out', fill: 'backwards' },
      );
    });
  }
  svg.querySelectorAll('text').forEach((el, i) =>
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 1500 + i * 40, fill: 'backwards' }));
}
