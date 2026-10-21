// About us: purpose, values, products and EPC, one beat each of the page's 3D scene
// (scripts/about-scene.ts). Purpose and values are the owner's own words (spelling and
// grammar tidied). The products and EPC passages claim only what Our solutions already says.

export interface Value { id: string; name: string; body: string }

export const PURPOSE = {
  eyebrow: 'Our Purpose',
  quote: 'We serve and advance the people who build a growing Nation.',
  body: [
    'We exist as a trusted partner and enabler, providing builders, project managers and stakeholders with the solutions they need to do their work effectively.',
    'Our Purpose guides how we make decisions, act responsibly and contribute to sustainable progress for our customers, our people and society.',
  ],
};

export const VALUES_EYEBROW = 'Our Values';

export const VALUES: Value[] = [
  { id: 'customers', name: 'Built Around Customers', body: 'We serve our customers by anticipating their needs and exceeding their expectations.' },
  { id: 'beyond', name: 'We Go Beyond', body: 'We continuously advance excellence and deliver quality in everything we do.' },
  { id: 'simple', name: 'Make It Simple', body: 'We transform complexity into clarity and make it real.' },
  { id: 'as-one', name: 'Win As One', body: 'We partner across and beyond Norstar to reach our goals.' },
  { id: 'matter', name: 'You Matter', body: 'We recognize and value each person and invest in our shared growth.' },
];

export const PRODUCTS = {
  eyebrow: 'Our Products',
  title: 'Products that keep engineers and construction workers moving.',
  body: [
    'Norstar BlockForge makes the concrete blocks and paving that go into the work. Browse the range, then tell us the products, quantities and delivery area your project needs.',
  ],
};

export const EPC = {
  eyebrow: 'Engineering · Procurement · Construction',
  title: 'One route from the drawings to the site.',
  body: [
    'Our EPC approach follows a project from the first drawings, through the material brief and the orders, to deliveries timed to the build. What we learn on site goes into the next plan.',
  ],
};
