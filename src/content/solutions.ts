// Our solutions: how Norstar works through a project, phase by phase. Each step is one beat of
// the page's 3D scene (scripts/solutions-scene.ts): `side` is where the copy sits on desktop; the
// scene takes the other side. Only what Norstar already does is described here (drawings,
// material briefs, orders, delivery timing, site feedback): no services or claims the owner has
// not confirmed.

export interface Phase {
  id: string;
  name: string;
  subtitle: string;
  title: string;
  body: string[];
  handoff: string;
}

export const INTRO = {
  eyebrow: 'Our solutions',
  title: 'Supporting your project through every phase.',
  lede: 'Norstar works with you from the first drawings to the last pallet on site. We come in early, plan the materials with your team and keep deliveries in step with the work.',
};

export const FOUNDATION = {
  eyebrow: 'Early engagement',
  title: 'Setting a strong foundation.',
  body: [
    'The decisions made at the start of a project have the biggest effect on what it costs, how long it takes and how well it lasts. The earlier we are involved, the more of those decisions we can help you get right.',
    'We go through your drawings and site plan before anything is ordered: which blocks and pavers the design calls for, how many, and when each will be needed. Problems found at this stage are fixed on paper, where they cost the least.',
  ],
};

export const PHASES: Phase[] = [
  {
    id: 'engineering',
    name: 'Engineering',
    subtitle: 'Design and planning',
    title: 'We read the drawings with the materials in mind.',
    body: [
      'We work through the design with you: wall types and widths, paved areas, quantities and how the site will be reached. Questions about what can be sourced and built are settled while the plan can still change.',
    ],
    handoff: 'The drawings become a material brief.',
  },
  {
    id: 'procurement',
    name: 'Procurement',
    subtitle: 'Materials and suppliers',
    title: 'We turn the brief into orders you can follow.',
    body: [
      'Quantities, lead times and site dates sit in one schedule your team can see as the project develops. Norstar BlockForge makes the concrete blocks and paving, so the people planning your materials also make them.',
    ],
    handoff: 'The orders become site deliveries.',
  },
  {
    id: 'construction',
    name: 'Construction',
    subtitle: 'Delivery on site',
    title: 'We deliver in the order the work needs.',
    body: [
      'Pallets arrive as each stage of the build is ready for them, so crews are not left waiting and the site is not crowded with stock it cannot use yet. Changes on site come back to us and shape the next delivery.',
    ],
    handoff: 'What we learn on site goes into the next plan.',
  },
];
