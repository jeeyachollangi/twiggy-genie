import { User } from '@prisma/client';
import { prisma } from '../db.js';
import { config } from '../config.js';
import { calculateDeliveryEta } from '../utils/eta.js';
import { getCityCoords, normalizeCity } from '../utils/normalize.js';
import {
  checkAllergenSafety,
  checkDietCompliance,
  checkRestaurantOpen,
  requiresHighValueConfirmation,
} from './guardrails.js';
import { ServiceError } from './authService.js';

export async function viewCart(user: User) {
  const cartItems = await prisma.cartItem.findMany({
    where: { userId: user.id },
    include: {
      dish: {
        include: { restaurant: true },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  if (cartItems.length === 0) {
    return {
      items: [],
      restaurant: null,
      item_count: 0,
      subtotal: 0,
      delivery_fee: 0,
      total: 0,
      estimated_eta_minutes: 0,
      prep_minutes: 0,
      travel_minutes: 0,
      distance_km: 0,
      budget: user.budget,
      exceeds_budget: false,
      requires_high_value_confirmation: false,
      high_value_threshold: config.highValueThreshold,
    };
  }

  const restaurant = cartItems[0].dish.restaurant;
  const refCoords =
    normalizeCity(user.city) === normalizeCity(restaurant.city)
      ? { lat: user.defaultLat, lng: user.defaultLng }
      : getCityCoords(restaurant.city);

  const maxPrep = Math.max(...cartItems.map((ci) => ci.dish.prepMinutes));
  const eta = calculateDeliveryEta(maxPrep, restaurant.lat, restaurant.lng, refCoords.lat, refCoords.lng);

  let subtotal = 0;
  let itemCount = 0;

  const items = cartItems.map((ci) => {
    const lineTotal = ci.dish.price * ci.quantity;
    subtotal += lineTotal;
    itemCount += ci.quantity;
    return {
      id: ci.id,
      dish_id: ci.dishId,
      dish_name: ci.dish.name,
      restaurant_id: restaurant.id,
      restaurant_name: restaurant.name,
      veg_type: ci.dish.vegType,
      jain_friendly: ci.dish.jainFriendly,
      spice_level: ci.dish.spiceLevel,
      allergens: ci.dish.allergens,
      unit_price: ci.dish.price,
      quantity: ci.quantity,
      line_total: lineTotal,
      prep_minutes: ci.dish.prepMinutes,
      rating: ci.dish.rating,
    };
  });

  const deliveryFee = subtotal >= config.freeDeliveryThreshold ? 0 : config.deliveryFeeFlat;
  const total = subtotal + deliveryFee;

  return {
    items,
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      is_open: restaurant.isOpen,
      rating: restaurant.rating,
    },
    item_count: itemCount,
    subtotal,
    delivery_fee: deliveryFee,
    total,
    estimated_eta_minutes: eta.etaMinutes,
    prep_minutes: eta.prepMinutes,
    travel_minutes: eta.travelMinutes,
    distance_km: eta.distanceKm,
    budget: user.budget,
    exceeds_budget: total > user.budget,
    requires_high_value_confirmation: requiresHighValueConfirmation(total),
    high_value_threshold: config.highValueThreshold,
  };
}

export async function addToCart(
  user: User,
  dishIdRaw: string,
  quantityRaw: number,
  options?: { replaceCartIfDifferentRestaurant?: boolean }
) {
  const dishId = dishIdRaw.trim().toUpperCase();
  const quantity = Math.floor(Number(quantityRaw));

  if (!Number.isFinite(quantity) || quantity < 1 || quantity > 50) {
    throw new ServiceError(
      400,
      'INVALID_QUANTITY',
      'Quantity must be a whole number between 1 and 50.'
    );
  }

  const dish = await prisma.dish.findUnique({
    where: { id: dishId },
    include: { restaurant: true },
  });

  if (!dish) {
    throw new ServiceError(404, 'DISH_NOT_FOUND', `Dish "${dishId}" not found.`);
  }

  // GUARDRAIL 1: Restaurant availability
  const closedViolation = checkRestaurantOpen(dish.restaurant);
  if (closedViolation) {
    throw new ServiceError(409, closedViolation.code, closedViolation.message, closedViolation.details);
  }

  // GUARDRAIL 2: Diet compliance
  const dietViolation = checkDietCompliance(user.diet, dish);
  if (dietViolation) {
    throw new ServiceError(422, dietViolation.code, dietViolation.message, dietViolation.details);
  }

  // GUARDRAIL 3: Allergen safety
  const allergenViolation = checkAllergenSafety(user.allergens, dish);
  if (allergenViolation) {
    throw new ServiceError(
      422,
      allergenViolation.code,
      allergenViolation.message,
      allergenViolation.details
    );
  }

  // Ensure cart items belong to a single restaurant
  const existingItems = await prisma.cartItem.findMany({
    where: { userId: user.id },
    include: { dish: true },
  });

  const hasDifferentRestaurant = existingItems.some(
    (item) => item.dish.restaurantId !== dish.restaurantId
  );

  if (hasDifferentRestaurant) {
    if (options?.replaceCartIfDifferentRestaurant) {
      await prisma.cartItem.deleteMany({ where: { userId: user.id } });
    } else {
      throw new ServiceError(
        409,
        'MULTI_RESTAURANT_CART',
        `Your cart currently has items from another restaurant (${existingItems[0].dish.restaurantId}). Clear your cart first or set replaceCart to switch restaurants.`,
        { currentRestaurantId: existingItems[0].dish.restaurantId, requestedRestaurantId: dish.restaurantId }
      );
    }
  }

  const existingSameDish = existingItems.find((i) => i.dishId === dish.id);
  const newQty = hasDifferentRestaurant
    ? quantity
    : (existingSameDish ? existingSameDish.quantity : 0) + quantity;

  await prisma.cartItem.upsert({
    where: { userId_dishId: { userId: user.id, dishId: dish.id } },
    update: { quantity: newQty },
    create: { userId: user.id, dishId: dish.id, quantity },
  });

  const cart = await viewCart(user);
  return {
    added: {
      dish_id: dish.id,
      dish_name: dish.name,
      quantity_added: quantity,
      new_quantity: newQty,
      unit_price: dish.price,
    },
    cart,
    warnings: [
      ...(cart.exceeds_budget
        ? [
            `Cart total ₹${cart.total} exceeds your default budget of ₹${user.budget}.`,
          ]
        : []),
      ...(cart.requires_high_value_confirmation
        ? [
            `Cart total ₹${cart.total} exceeds ₹${config.highValueThreshold}. Additional explicit confirmation will be required before placing this order.`,
          ]
        : []),
    ],
  };
}

export async function updateCartItemQuantity(user: User, dishIdRaw: string, quantityRaw: number) {
  const dishId = dishIdRaw.trim().toUpperCase();
  const quantity = Math.floor(Number(quantityRaw));

  const existing = await prisma.cartItem.findUnique({
    where: { userId_dishId: { userId: user.id, dishId } },
  });

  if (!existing) {
    throw new ServiceError(404, 'CART_ITEM_NOT_FOUND', `Dish "${dishId}" is not in your cart.`);
  }

  if (quantity <= 0) {
    await prisma.cartItem.delete({
      where: { userId_dishId: { userId: user.id, dishId } },
    });
  } else {
    if (quantity > 50) {
      throw new ServiceError(400, 'INVALID_QUANTITY', 'Maximum quantity per dish is 50.');
    }
    await prisma.cartItem.update({
      where: { userId_dishId: { userId: user.id, dishId } },
      data: { quantity },
    });
  }

  return viewCart(user);
}

export async function removeFromCart(user: User, dishIdRaw: string) {
  const dishId = dishIdRaw.trim().toUpperCase();
  const existing = await prisma.cartItem.findUnique({
    where: { userId_dishId: { userId: user.id, dishId } },
  });
  if (!existing) {
    throw new ServiceError(404, 'CART_ITEM_NOT_FOUND', `Dish "${dishId}" is not in your cart.`);
  }
  await prisma.cartItem.delete({
    where: { userId_dishId: { userId: user.id, dishId } },
  });
  return viewCart(user);
}

export async function clearCart(user: User) {
  await prisma.cartItem.deleteMany({ where: { userId: user.id } });
  return viewCart(user);
}
