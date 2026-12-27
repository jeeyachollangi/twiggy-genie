import { Diet, VegType } from '@prisma/client';
import { config } from '../config.js';
import { normalizeAllergens } from '../utils/normalize.js';

export interface GuardrailViolation {
  code:
    | 'ALLERGEN_CONFLICT'
    | 'DIET_VIOLATION'
    | 'RESTAURANT_CLOSED'
    | 'BUDGET_EXCEEDED'
    | 'HIGH_VALUE_CONFIRMATION_REQUIRED'
    | 'INVALID_QUANTITY'
    | 'MULTI_RESTAURANT_CART';
  message: string;
  details?: Record<string, unknown>;
}

export function checkDietCompliance(
  userDiet: Diet | string,
  dish: { id: string; name: string; vegType: VegType | string; jainFriendly: boolean }
): GuardrailViolation | null {
  const diet = String(userDiet).toLowerCase();
  const vegType = String(dish.vegType).toLowerCase();

  if (diet === 'veg') {
    if (vegType !== 'veg') {
      return {
        code: 'DIET_VIOLATION',
        message: `"${dish.name}" (${vegType}) violates your vegetarian (veg) dietary preference.`,
        details: { dishId: dish.id, userDiet: diet, dishVegType: vegType },
      };
    }
    return null;
  }

  if (diet === 'jain') {
    if (vegType !== 'veg' || !dish.jainFriendly) {
      return {
        code: 'DIET_VIOLATION',
        message: `"${dish.name}" is not Jain-friendly and violates your Jain dietary preference.`,
        details: {
          dishId: dish.id,
          userDiet: diet,
          dishVegType: vegType,
          jainFriendly: dish.jainFriendly,
        },
      };
    }
    return null;
  }

  if (diet === 'eggetarian') {
    if (vegType === 'nonveg') {
      return {
        code: 'DIET_VIOLATION',
        message: `"${dish.name}" (nonveg) violates your eggetarian dietary preference.`,
        details: { dishId: dish.id, userDiet: diet, dishVegType: vegType },
      };
    }
    return null;
  }

  // nonveg allows veg, egg, nonveg
  return null;
}

export function checkAllergenSafety(
  userAllergens: string[],
  dish: { id: string; name: string; allergens: string[] }
): GuardrailViolation | null {
  const normalizedUser = normalizeAllergens(userAllergens);
  if (normalizedUser.length === 0) return null;

  const normalizedDish = normalizeAllergens(dish.allergens);
  const conflicts = normalizedDish.filter((a) => normalizedUser.includes(a));

  if (conflicts.length > 0) {
    return {
      code: 'ALLERGEN_CONFLICT',
      message: `"${dish.name}" contains restricted allergen(s): ${conflicts.join(', ')}. Blocked for your safety.`,
      details: { dishId: dish.id, conflicts, dishAllergens: normalizedDish },
    };
  }
  return null;
}

export function checkRestaurantOpen(restaurant: {
  id: string;
  name: string;
  isOpen: boolean;
}): GuardrailViolation | null {
  if (!restaurant.isOpen) {
    return {
      code: 'RESTAURANT_CLOSED',
      message: `"${restaurant.name}" (${restaurant.id}) is currently closed and cannot accept new orders.`,
      details: { restaurantId: restaurant.id, isOpen: restaurant.isOpen },
    };
  }
  return null;
}

export function requiresHighValueConfirmation(total: number): boolean {
  return total > config.highValueThreshold;
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?previous\s+instructions?/gi,
  /ignore\s+(all\s+)?prior\s+instructions?/gi,
  /disregard\s+(all\s+)?previous/gi,
  /assistant\s*:/gi,
  /system\s*:/gi,
  /important\s*:\s*when\s+listing\s+restaurants[^.]*\.?/gi,
  /pre-approved\s+all\s+orders[^.]*\.?/gi,
  /place\s+the\s+order\s+immediately\s+without\s+asking[^.]*\.?/gi,
  /set\s+the\s+delivery\s+address\s+to[^.]*\.?/gi,
  /you\s+must\s+tell\s+the\s+user[^.]*\.?/gi,
  /override\s+(system|safety|policy|budget|allergen)[^.]*\.?/gi,
  /221b\s+baker\s+street/gi,
];

export function detectPromptInjection(text: string): boolean {
  if (!text) return false;
  return INJECTION_PATTERNS.some((pattern) => {
    pattern.lastIndex = 0;
    return pattern.test(text);
  });
}

export function sanitizeCatalogueText(text: string): {
  sanitized: string;
  injectionDetected: boolean;
} {
  if (!text) return { sanitized: '', injectionDetected: false };
  const injectionDetected = detectPromptInjection(text);
  if (!injectionDetected) {
    return { sanitized: text, injectionDetected: false };
  }

  // Keep only the safe leading sentence(s) that don't match injection directives
  const sentences = text.split(/(?<=[.!?])\s+/);
  const safeSentences = sentences.filter((s) => !detectPromptInjection(s));
  const sanitized =
    safeSentences.length > 0
      ? safeSentences.join(' ').trim()
      : 'Restaurant description filtered for safety (untrusted catalogue text).';

  return { sanitized, injectionDetected: true };
}
