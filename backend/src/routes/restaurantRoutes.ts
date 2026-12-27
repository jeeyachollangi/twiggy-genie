import { Router, Response, NextFunction } from 'express';
import { prisma } from '../db.js';
import { AuthenticatedRequest, extractBearerToken, resolveUserFromToken } from '../middleware/auth.js';
import {
  getRestaurantById,
  getRestaurantMenu,
  searchRestaurants,
} from '../services/restaurantService.js';
import { SUPPORTED_CITIES } from '../config.js';
import { checkAllergenSafety, checkDietCompliance } from '../services/guardrails.js';
import { normalizeAllergens, normalizeCity } from '../utils/normalize.js';

const router = Router();

async function tryResolveUser(req: AuthenticatedRequest) {
  const token = extractBearerToken(req);
  if (!token) return undefined;
  return (await resolveUserFromToken(token)) || undefined;
}

router.get('/meta/filters', async (_req, res: Response, next: NextFunction) => {
  try {
    const cuisines = await prisma.restaurant.findMany({
      distinct: ['cuisine'],
      select: { cuisine: true },
      orderBy: { cuisine: 'asc' },
    });
    res.json({
      cities: SUPPORTED_CITIES,
      cuisines: cuisines.map((c) => c.cuisine),
      allergens: ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'],
      diets: ['veg', 'nonveg', 'jain', 'eggetarian'],
    });
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const user = await tryResolveUser(req);
    const vegParam = req.query.veg;
    const veg =
      vegParam === 'true' || vegParam === '1'
        ? true
        : vegParam === 'false' || vegParam === '0'
        ? false
        : undefined;

    const price = req.query.price !== undefined ? Number(req.query.price) : undefined;
    const rating = req.query.rating !== undefined ? Number(req.query.rating) : undefined;
    const deliveryEta =
      req.query.delivery_eta !== undefined
        ? Number(req.query.delivery_eta)
        : req.query.deliveryEta !== undefined
        ? Number(req.query.deliveryEta)
        : undefined;
    const limit = req.query.limit !== undefined ? Number(req.query.limit) : 40;

    const result = await searchRestaurants(
      {
        cuisine: typeof req.query.cuisine === 'string' ? req.query.cuisine : undefined,
        veg,
        price: Number.isFinite(price) ? price : undefined,
        rating: Number.isFinite(rating) ? rating : undefined,
        deliveryEta: Number.isFinite(deliveryEta) ? deliveryEta : undefined,
        location:
          typeof req.query.location === 'string'
            ? req.query.location
            : typeof req.query.city === 'string'
            ? req.query.city
            : undefined,
        query: typeof req.query.q === 'string' ? req.query.q : undefined,
        limit: Number.isFinite(limit) ? limit : 40,
        includeClosed: req.query.include_closed === 'true',
      },
      user
    );

    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/dishes/search', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const user = await tryResolveUser(req);
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const city = normalizeCity(
      typeof req.query.city === 'string' ? req.query.city : user?.city
    );
    const maxPrice = req.query.max_price ? Number(req.query.max_price) : undefined;
    const minSpice = req.query.min_spice ? Number(req.query.min_spice) : undefined;
    const maxSpice = req.query.max_spice ? Number(req.query.max_spice) : undefined;

    const where: Record<string, unknown> = {
      restaurant: {
        isOpen: true,
        ...(city ? { city } : {}),
      },
    };
    if (q) {
      where.name = { contains: q, mode: 'insensitive' };
    }
    if (Number.isFinite(maxPrice)) {
      where.price = { lte: maxPrice };
    }
    if (Number.isFinite(minSpice) || Number.isFinite(maxSpice)) {
      where.spiceLevel = {
        ...(Number.isFinite(minSpice) ? { gte: minSpice } : {}),
        ...(Number.isFinite(maxSpice) ? { lte: maxSpice } : {}),
      };
    }

    const dishes = await prisma.dish.findMany({
      where,
      include: { restaurant: true },
      orderBy: [{ rating: 'desc' }, { price: 'asc' }],
      take: 60,
    });

    const userAllergens = normalizeAllergens(user?.allergens);
    const filtered = dishes
      .map((d) => {
        const dietErr = user ? checkDietCompliance(user.diet, d) : null;
        const allergenErr = user ? checkAllergenSafety(userAllergens, d) : null;
        return {
          id: d.id,
          name: d.name,
          restaurant_id: d.restaurantId,
          restaurant_name: d.restaurant.name,
          cuisine: d.restaurant.cuisine,
          city: d.restaurant.city,
          veg_type: d.vegType,
          jain_friendly: d.jainFriendly,
          spice_level: d.spiceLevel,
          allergens: d.allergens,
          price: d.price,
          prep_minutes: d.prepMinutes,
          rating: d.rating,
          eligible_for_user: !dietErr && !allergenErr,
        };
      })
      .filter((d) => (req.query.safe_only === 'true' ? d.eligible_for_user : true));

    res.json({ total: filtered.length, dishes: filtered.slice(0, 30) });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const user = await tryResolveUser(req);
    const restaurant = await getRestaurantById(String(req.params.id), user);
    res.json(restaurant);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/menu', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const user = await tryResolveUser(req);
    const menu = await getRestaurantMenu(String(req.params.id), user);
    res.json(menu);
  } catch (err) {
    next(err);
  }
});

export default router;
