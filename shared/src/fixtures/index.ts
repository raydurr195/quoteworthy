import type { ParseOutput } from '../schemas/parse';
import type { PriceExtract } from '../schemas/price';

export interface ParseFixture {
  id: string;
  /** All keywords must appear (lowercase) in the transcript for this fixture to match. */
  keywords: string[];
  /** Keywords that must NOT appear. */
  exclude?: string[];
  transcript: string;
  output: ParseOutput;
}

const stated = (quote: string) => ({ kind: 'stated' as const, quote, rationale: null });
const assumed = (rationale: string) => ({ kind: 'assumed' as const, quote: null, rationale });

export const VANITY_TRANSCRIPT =
  'replacing a bathroom vanity, maybe six hours, need the vanity unit, taps, new supply lines';

export const vanityFixture: ParseFixture = {
  id: 'vanity',
  keywords: ['vanity'],
  exclude: ['not sure how long', 'no idea'],
  transcript: VANITY_TRANSCRIPT,
  output: {
    usable: true,
    unusableReason: null,
    jobTitle: 'Replace bathroom vanity',
    jobType: 'bathroom_vanity_replace',
    scopeSummary:
      'Remove the existing bathroom vanity and fit a new vanity unit with new mixer tap and supply lines. Includes disconnecting and reconnecting the water supply and waste, sealing, and checking for leaks.',
    scope: [
      { id: 'scope_1', description: 'Remove and dispose of the existing vanity', provenance: assumed('Replacing a vanity implies removing the old one') },
      { id: 'scope_2', description: 'Fit new vanity unit and basin', provenance: stated('replacing a bathroom vanity') },
      { id: 'scope_3', description: 'Fit new tap and connect supply lines', provenance: stated('taps, new supply lines') },
      { id: 'scope_4', description: 'Reconnect waste, seal and test for leaks', provenance: assumed('Standard finishing steps for a vanity swap') },
    ],
    labour: [{ id: 'lab_1', description: 'Vanity replacement', hours: { low: 6, high: 6 }, provenance: stated('maybe six hours') }],
    materials: [
      {
        id: 'mat_vanity', name: 'Bathroom vanity unit with basin', normalizedName: 'bathroom vanity unit', spec: '600mm, floor-standing',
        brand: null, brandProvenance: assumed('No brand mentioned; priced as a mid-range unit'), supplier: null,
        quantity: { low: 1, high: 1 }, quantityProvenance: stated('the vanity unit'), unit: 'each',
        priceHint: { low: 18000, high: 45000 }, priceHintRationale: 'Mid-range 600mm vanity units',
      },
      {
        id: 'mat_tap', name: 'Basin mixer tap', normalizedName: 'basin mixer tap', spec: 'mono mixer, chrome',
        brand: null, brandProvenance: assumed('No brand mentioned; priced as a standard chrome mixer'), supplier: null,
        quantity: { low: 1, high: 1 }, quantityProvenance: assumed('"Taps" on a single-basin vanity is normally one mono mixer'), unit: 'each',
        priceHint: { low: 4000, high: 12000 }, priceHintRationale: 'Standard chrome basin mixers',
      },
      {
        id: 'mat_supply', name: 'Flexible tap connectors (supply lines)', normalizedName: 'flexible tap connector', spec: '15mm x 1/2", 300mm',
        brand: null, brandProvenance: assumed('Generic'), supplier: null,
        quantity: { low: 2, high: 2 }, quantityProvenance: assumed('A basin tap needs one hot and one cold supply line'), unit: 'each',
        priceHint: { low: 400, high: 900 }, priceHintRationale: 'Braided flexible connectors, each',
      },
      {
        id: 'mat_waste', name: 'Basin waste and trap', normalizedName: 'basin waste trap', spec: '32mm bottle trap, slotted waste',
        brand: null, brandProvenance: assumed('Generic'), supplier: null,
        quantity: { low: 1, high: 1 }, quantityProvenance: assumed('A new basin usually needs a new waste and trap to line up'), unit: 'each',
        priceHint: { low: 800, high: 2500 }, priceHintRationale: 'Bottle trap plus slotted waste',
      },
      {
        id: 'mat_sealant', name: 'Sanitary silicone sealant', normalizedName: 'sanitary silicone sealant', spec: 'white, 310ml',
        brand: null, brandProvenance: assumed('Generic'), supplier: null,
        quantity: { low: 1, high: 1 }, quantityProvenance: assumed('One tube seals a vanity to the wall'), unit: 'tube',
        priceHint: { low: 500, high: 1200 }, priceHintRationale: 'Trade sanitary silicone',
      },
    ],
    followUps: [
      {
        id: 'q_disposal', question: 'Do you need to take the old vanity away?', why: 'Disposal adds a small charge.',
        kind: 'ambiguity', impactPct: 8, affects: ['scope_1'],
        options: [{ label: 'Yes, take it away', value: 'yes, dispose of the old vanity' }, { label: 'No, customer keeps it', value: 'no disposal needed' }],
      },
    ],
  },
};

export const VANITY_VAGUE_TRANSCRIPT = 'bathroom vanity swap, not sure how long, standard stuff';

export const vanityVagueFixture: ParseFixture = {
  id: 'vanity_vague',
  keywords: ['vanity', 'not sure how long'],
  transcript: VANITY_VAGUE_TRANSCRIPT,
  output: {
    ...vanityFixture.output,
    jobTitle: 'Bathroom vanity swap',
    labour: [{ id: 'lab_1', description: 'Vanity replacement', hours: { low: 3, high: 6 }, provenance: assumed('Typical time for a straightforward vanity swap') }],
    materials: vanityFixture.output.materials.map((m) =>
      m.id === 'mat_vanity' ? { ...m, quantityProvenance: assumed('A vanity swap normally means one unit') } : m,
    ),
    followUps: [
      {
        id: 'q_size', question: 'Roughly how big is the vanity?', why: 'Unit size drives most of the material cost.',
        kind: 'ambiguity', impactPct: 45, affects: ['mat_vanity', 'lab_1'],
        options: [
          { label: 'Small (under 600mm)', value: 'a small vanity, under 600mm' },
          { label: 'Standard (600–800mm)', value: 'a standard 600 to 800mm vanity' },
          { label: 'Large or double', value: 'a large double vanity, over a metre' },
        ],
      },
      ...vanityFixture.output.followUps,
    ],
  },
};

/** After answering "standard 600-800mm" the model firms up the size. */
export const vanityVagueAnsweredFixture: ParseFixture = {
  id: 'vanity_vague_answered',
  keywords: ['vanity', 'not sure how long', '600'],
  transcript: VANITY_VAGUE_TRANSCRIPT + ' a standard 600 to 800mm vanity',
  output: {
    ...vanityVagueFixture.output,
    labour: [{ id: 'lab_1', description: 'Vanity replacement', hours: { low: 4, high: 6 }, provenance: stated('a standard 600 to 800mm vanity') }],
    materials: vanityVagueFixture.output.materials.map((m) =>
      m.id === 'mat_vanity' ? { ...m, spec: '600–800mm, floor-standing', priceHint: { low: 20000, high: 50000 } } : m,
    ),
    followUps: vanityFixture.output.followUps,
  },
};

export const paintFixture: ParseFixture = {
  id: 'paint_room',
  keywords: ['paint'],
  transcript: 'paint a bedroom, walls and ceiling, a couple of days, they want a light grey',
  output: {
    usable: true,
    unusableReason: null,
    jobTitle: 'Paint bedroom walls and ceiling',
    jobType: 'room_paint',
    scopeSummary: 'Prepare and paint the bedroom walls in a light grey emulsion and the ceiling in white. Includes filling minor imperfections, masking, two coats throughout, and tidying up.',
    scope: [
      { id: 'scope_1', description: 'Fill, sand and mask', provenance: assumed('Standard preparation before painting') },
      { id: 'scope_2', description: 'Two coats light grey emulsion to walls', provenance: stated('they want a light grey') },
      { id: 'scope_3', description: 'Two coats white emulsion to ceiling', provenance: stated('walls and ceiling') },
    ],
    labour: [{ id: 'lab_1', description: 'Prep and painting', hours: { low: 14, high: 16 }, provenance: stated('a couple of days') }],
    materials: [
      { id: 'mat_wall_paint', name: 'Matt emulsion, light grey', normalizedName: 'matt emulsion light grey', spec: '5L', brand: null, brandProvenance: assumed('No brand mentioned'), supplier: null, quantity: { low: 2, high: 2 }, quantityProvenance: assumed('Two 5L tins cover a typical bedroom with two coats'), unit: 'each', priceHint: { low: 3000, high: 5500 }, priceHintRationale: 'Trade matt emulsion, 5L' },
      { id: 'mat_ceiling_paint', name: 'Ceiling paint, white', normalizedName: 'ceiling paint white', spec: '5L', brand: null, brandProvenance: assumed('No brand mentioned'), supplier: null, quantity: { low: 1, high: 1 }, quantityProvenance: assumed('One 5L tin for a bedroom ceiling'), unit: 'each', priceHint: { low: 2000, high: 4000 }, priceHintRationale: 'White ceiling emulsion, 5L' },
      { id: 'mat_sundries', name: 'Filler, tape, sandpaper and sheets', normalizedName: 'decorating sundries', spec: null, brand: null, brandProvenance: assumed('Generic'), supplier: null, quantity: { low: 1, high: 1 }, quantityProvenance: assumed('One set of sundries per room'), unit: 'set', priceHint: { low: 1500, high: 3000 }, priceHintRationale: 'Typical sundries per room' },
    ],
    followUps: [
      { id: 'q_size', question: 'Is it a large room?', why: 'Room size changes paint quantity and time.', kind: 'ambiguity', impactPct: 20, affects: ['mat_wall_paint', 'lab_1'], options: [{ label: 'Normal bedroom', value: 'a normal-sized bedroom' }, { label: 'Large master', value: 'a large master bedroom' }] },
    ],
  },
};

export const unusableFixture: ParseFixture = {
  id: 'unusable',
  keywords: ['umm'],
  transcript: 'umm hello hello testing',
  output: {
    usable: false,
    unusableReason: "I couldn't hear a job in that: it sounded like a test recording. Try again and say what the work is.",
    jobTitle: '',
    jobType: 'other',
    scopeSummary: '',
    scope: [],
    labour: [],
    materials: [],
    followUps: [],
  },
};

export const genericFixture: ParseFixture = {
  id: 'generic',
  keywords: [],
  transcript: '',
  output: {
    usable: true,
    unusableReason: null,
    jobTitle: 'General repair work',
    jobType: 'other',
    scopeSummary: 'Carry out the repair work as described, supplying the necessary materials and leaving the area clean and tidy.',
    scope: [{ id: 'scope_1', description: 'Repair work as described', provenance: stated('') }],
    labour: [{ id: 'lab_1', description: 'Repair work', hours: { low: 2, high: 4 }, provenance: assumed('No duration given; a small repair typically takes half a day') }],
    materials: [
      { id: 'mat_fixings', name: 'Fixings and consumables', normalizedName: 'fixings consumables', spec: null, brand: null, brandProvenance: assumed('Generic'), supplier: null, quantity: { low: 1, high: 1 }, quantityProvenance: assumed('A set of general fixings'), unit: 'set', priceHint: { low: 1000, high: 3000 }, priceHintRationale: 'Screws, fixings and consumables' },
    ],
    followUps: [
      { id: 'q_scope', question: 'What exactly needs doing?', why: "I couldn't tell what the job is, so I can't price it sensibly.", kind: 'scale', impactPct: 100, affects: ['lab_1'], options: [{ label: 'Small fix, under 2 hours', value: 'a small fix, under two hours' }, { label: 'Half a day', value: 'about half a day' }, { label: 'Full day', value: 'a full day' }] },
    ],
  },
};

export const PARSE_FIXTURES: ParseFixture[] = [vanityVagueAnsweredFixture, vanityVagueFixture, vanityFixture, paintFixture, unusableFixture, genericFixture];

export function matchParseFixture(transcriptText: string): ParseFixture {
  const t = transcriptText.toLowerCase();
  for (const f of PARSE_FIXTURES) {
    if (f.keywords.length === 0) continue;
    if (f.keywords.every((k) => t.includes(k)) && !(f.exclude ?? []).some((k) => t.includes(k))) return f;
  }
  return genericFixture;
}

/** Mock price lookups keyed by normalized name (USD minor units, California sources). */
export const PRICE_FIXTURES: Record<string, PriceExtract> = {
  'bathroom vanity unit': {
    found: true, low: 27900, high: 41900, rationale: 'Two US retailers list 24" freestanding vanity units with top in this range.',
    sources: [
      { url: 'https://www.homedepot.com/example-vanity', title: '24 in. Freestanding Vanity with Top', retailer: 'The Home Depot', price: 27900 },
      { url: 'https://www.lowes.com/example-vanity', title: '24-in Vanity with Cultured Marble Top', retailer: "Lowe's", price: 41900 },
    ],
  },
  'basin mixer tap': {
    found: true, low: 6900, high: 7900, rationale: 'Standard chrome single-handle bathroom faucets at US trade retailers.',
    sources: [
      { url: 'https://www.homedepot.com/example-faucet', title: 'Chrome Single-Handle Bathroom Faucet', retailer: 'The Home Depot', price: 6900 },
      { url: 'https://www.ferguson.com/example-faucet', title: 'Single Handle Lavatory Faucet, Chrome', retailer: 'Ferguson', price: 7900 },
    ],
  },
  'flexible tap connector': {
    found: true, low: 699, high: 699, rationale: 'Braided faucet supply line, 3/8 in. x 1/2 in. x 12 in.',
    sources: [{ url: 'https://www.homedepot.com/example-supply-line', title: 'Braided Faucet Supply Line 3/8 in. x 12 in.', retailer: 'The Home Depot', price: 699 }],
  },
  'matt emulsion light grey': {
    found: true, low: 4200, high: 4800, rationale: 'Interior flat latex paint, 1 gallon, light grey shades.',
    sources: [
      { url: 'https://www.homedepot.com/example-paint', title: 'Interior Flat Latex Paint 1 gal.', retailer: 'The Home Depot', price: 4200 },
      { url: 'https://www.lowes.com/example-paint', title: 'Interior Flat Paint 1-Gallon, Light Grey', retailer: "Lowe's", price: 4800 },
    ],
  },
};

export function matchPriceFixture(normalizedName: string): PriceExtract | null {
  const key = normalizedName.toLowerCase().trim();
  return PRICE_FIXTURES[key] ?? null;
}
