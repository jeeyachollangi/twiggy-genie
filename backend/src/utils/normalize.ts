import { CITY_COORDS, SUPPORTED_DIETS, SupportedDiet } from '../config.js';

const ALLERGEN_ALIASES: Record<string, string> = {
  peanut: 'peanut',
  peanuts: 'peanut',
  groundnut: 'peanut',
  groundnuts: 'peanut',
  tree_nut: 'tree_nut',
  'tree nut': 'tree_nut',
  'tree nuts': 'tree_nut',
  treenut: 'tree_nut',
  treenuts: 'tree_nut',
  tree_nuts: 'tree_nut',
  almond: 'tree_nut',
  almonds: 'tree_nut',
  cashew: 'tree_nut',
  cashews: 'tree_nut',
  walnut: 'tree_nut',
  nuts: 'tree_nut',
  nut: 'tree_nut',
  dairy: 'dairy',
  milk: 'dairy',
  lactose: 'dairy',
  cheese: 'dairy',
  cream: 'dairy',
  gluten: 'gluten',
  wheat: 'gluten',
  soy: 'soy',
  soya: 'soy',
  soybean: 'soy',
  soybeans: 'soy',
  egg: 'egg',
  eggs: 'egg',
  shellfish: 'shellfish',
  prawn: 'shellfish',
  prawns: 'shellfish',
  shrimp: 'shellfish',
  crab: 'shellfish',
  lobster: 'shellfish',
  seafood: 'shellfish',
};

export function normalizeAllergen(input: string): string {
  const cleaned = input.trim().toLowerCase().replace(/[-]+/g, ' ');
  return ALLERGEN_ALIASES[cleaned] || cleaned.replace(/\s+/g, '_');
}

export function normalizeAllergens(list: string[] | undefined | null): string[] {
  if (!Array.isArray(list)) return [];
  const normalized = list
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map(normalizeAllergen);
  return [...new Set(normalized)];
}

export function normalizeDiet(input: string | undefined | null): SupportedDiet | null {
  if (!input) return null;
  const cleaned = input.trim().toLowerCase();
  if (cleaned === 'vegetarian' || cleaned === 'veg') return 'veg';
  if (cleaned === 'non-veg' || cleaned === 'non_veg' || cleaned === 'nonveg' || cleaned === 'non-vegetarian') {
    return 'nonveg';
  }
  if (cleaned === 'jain') return 'jain';
  if (cleaned === 'eggetarian' || cleaned === 'egg' || cleaned === 'egg-only') return 'eggetarian';
  return SUPPORTED_DIETS.includes(cleaned as SupportedDiet) ? (cleaned as SupportedDiet) : null;
}

export function normalizeCity(input: string | undefined | null): string | null {
  if (!input) return null;
  const cleaned = input.trim().toLowerCase();
  if (cleaned === 'bangalore' || cleaned === 'bengaluru' || cleaned === 'blr') return 'Bengaluru';
  if (cleaned === 'mumbai' || cleaned === 'bombay' || cleaned === 'bom') return 'Mumbai';
  if (cleaned === 'delhi' || cleaned === 'new delhi' || cleaned === 'ncr' || cleaned === 'del') return 'Delhi';
  if (cleaned === 'hyderabad' || cleaned === 'hyd') return 'Hyderabad';
  if (cleaned === 'chennai' || cleaned === 'madras' || cleaned === 'maa') return 'Chennai';
  if (cleaned === 'pune' || cleaned === 'pnq') return 'Pune';

  const exact = Object.keys(CITY_COORDS).find((city) => city.toLowerCase() === cleaned);
  return exact || null;
}

export function getCityCoords(city: string): { lat: number; lng: number; defaultArea: string } {
  const normalized = normalizeCity(city);
  return CITY_COORDS[normalized || 'Bengaluru'];
}
