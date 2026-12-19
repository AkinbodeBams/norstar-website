// Health and safety (About us): the QHSES pillars and Norstar's Life-Saving Rules, the owner's own
// words (spelling tidied). Each is one scroll step of the About us scene, which shows the three.js icon
// of the same `icon` name (scripts/hse-scene.ts). "Plant & Equipment" was listed under QHSES and again as a rule; it is shown
// once, as the rule.

export interface HseItem { icon: string; name: string; body: string }

export const PILLARS_EYEBROW = 'Health and safety · QHSES';
export const RULES_EYEBROW = 'Norstar’s Life-Saving Rules';

export const PILLARS: HseItem[] = [
  // { icon: 'quality', name: 'Quality', body: 'Ensuring project excellence through collaborative process development and continuous improvement.' },
  // { icon: 'health', name: 'Health', body: 'Promoting physical, mental and emotional well-being for all employees.' },
  // { icon: 'safety', name: 'Safety', body: 'Prioritizing life and quality of life through a disciplined approach to safety and empowering every employee to speak up.' },
  // { icon: 'environment', name: 'Environment', body: 'Reducing our environmental footprint by optimizing resource efficiency and driving energy transition initiatives nationwide.' },
  // { icon: 'security', name: 'Security', body: 'Proactively protecting our employees, partners and critical assets and operational value.' },
];

export const RULES: HseItem[] = [
  // { icon: 'permit', name: 'Permit to work', body: 'Always apply permit to work, as per procedural and risk assessment requirements.' },
  // { icon: 'fire', name: 'Line of fire', body: 'Be vigilant and keep clear from potential line of fire.' },
  // { icon: 'plant', name: 'Plant & equipment', body: 'Only trained and approved personnel operate plant and equipment, ensuring we deliver for our customers.' },
  // { icon: 'dropped', name: 'Dropped objects', body: 'Be aware and control potential dropped objects.' },
  // { icon: 'lifting', name: 'Mechanical lifting', body: 'Assess and control mechanical lifting activities.' },
  // { icon: 'energy', name: 'Energy isolation', body: 'Verify energy sources are controlled and isolated prior to work commencing.' },
  // { icon: 'height', name: 'Working at height', body: 'Protect yourself and others from falls when working at height.' },
  // { icon: 'journey', name: 'Journey management', body: 'Plan your journey or delivery and follow safe driving rules.' },
];
