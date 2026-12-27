import { OrderStatus, User } from '@prisma/client';
import { EventEmitter } from 'node:events';
import { prisma } from '../db.js';
import { config } from '../config.js';
import {
  computeCartHash,
  generateConfirmationId,
  generateOrderNumber,
} from '../utils/security.js';
import {
  checkAllergenSafety,
  checkDietCompliance,
  checkRestaurantOpen,
  requiresHighValueConfirmation,
} from './guardrails.js';
import { viewCart } from './cartService.js';
import { getUserDefaultCoords, ServiceError } from './authService.js';

export const orderEvents = new EventEmitter();
orderEvents.setMaxListeners(100);

export const ORDER_LIFECYCLE: OrderStatus[] = [
  OrderStatus.PLACED,
  OrderStatus.ACCEPTED,
  OrderStatus.PREPARING,
  OrderStatus.OUT_FOR_DELIVERY,
  OrderStatus.DELIVERED,
];

function serializeOrder(order: {
  id: string;
  orderNumber: string;
  userId: string;
  restaurantId: string;
  restaurantName: string;
  status: OrderStatus;
  subtotal: number;
  deliveryFee: number;
  total: number;
  estimatedEtaMinutes: number;
  deliveryAddress: string;
  deliveryCity: string;
  statusHistory: unknown;
  cancelledReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  items?: Array<{
    dishId: string;
    dishName: string;
    restaurantId: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
    vegType: string;
    allergens: string[];
  }>;
}) {
  return {
    id: order.id,
    order_id: order.orderNumber,
    order_number: order.orderNumber,
    restaurant_id: order.restaurantId,
    restaurant_name: order.restaurantName,
    status: order.status,
    subtotal: order.subtotal,
    delivery_fee: order.deliveryFee,
    total: order.total,
    estimated_eta_minutes: order.estimatedEtaMinutes,
    delivery_address: order.deliveryAddress,
    delivery_city: order.deliveryCity,
    status_history: order.statusHistory,
    cancelled_reason: order.cancelledReason,
    items: (order.items || []).map((i) => ({
      dish_id: i.dishId,
      dish_name: i.dishName,
      unit_price: i.unitPrice,
      quantity: i.quantity,
      line_total: i.lineTotal,
      veg_type: i.vegType,
      allergens: i.allergens,
    })),
    created_at: order.createdAt.toISOString(),
    updated_at: order.updatedAt.toISOString(),
  };
}

export async function previewOrder(user: User) {
  const cart = await viewCart(user);
  if (cart.items.length === 0 || !cart.restaurant) {
    throw new ServiceError(400, 'EMPTY_CART', 'Your cart is empty. Add dishes before previewing.');
  }

  // Re-validate every item in the cart against current restaurant status, diet, and allergens
  const cartItemsDb = await prisma.cartItem.findMany({
    where: { userId: user.id },
    include: { dish: { include: { restaurant: true } } },
  });

  for (const ci of cartItemsDb) {
    const closed = checkRestaurantOpen(ci.dish.restaurant);
    if (closed) throw new ServiceError(409, closed.code, closed.message, closed.details);
    const diet = checkDietCompliance(user.diet, ci.dish);
    if (diet) throw new ServiceError(422, diet.code, diet.message, diet.details);
    const allergen = checkAllergenSafety(user.allergens, ci.dish);
    if (allergen) throw new ServiceError(422, allergen.code, allergen.message, allergen.details);
  }

  const hashInput = cartItemsDb.map((ci) => ({
    dishId: ci.dishId,
    quantity: ci.quantity,
    unitPrice: ci.dish.price,
  }));
  const cartHash = computeCartHash(hashInput);
  const confirmationId = generateConfirmationId();
  const expiresAt = new Date(Date.now() + config.confirmationTtlSeconds * 1000);
  const needsHighValueAck = requiresHighValueConfirmation(cart.total);

  await prisma.orderConfirmation.create({
    data: {
      confirmationId,
      userId: user.id,
      cartHash,
      cartSnapshot: cart,
      subtotal: cart.subtotal,
      deliveryFee: cart.delivery_fee,
      total: cart.total,
      estimatedEtaMinutes: cart.estimated_eta_minutes,
      requiresHighValueAck: needsHighValueAck,
      expiresAt,
    },
  });

  const addr = await getUserDefaultCoords(user.id);

  return {
    confirmation_id: confirmationId,
    expires_at: expiresAt.toISOString(),
    ttl_seconds: config.confirmationTtlSeconds,
    cart,
    delivery_address: addr.addressText,
    total_price: cart.total,
    subtotal: cart.subtotal,
    delivery_fee: cart.delivery_fee,
    estimated_eta_minutes: cart.estimated_eta_minutes,
    exceeds_budget: cart.exceeds_budget,
    requires_high_value_confirmation: needsHighValueAck,
    high_value_threshold: config.highValueThreshold,
    message: needsHighValueAck
      ? `Order total ₹${cart.total} exceeds ₹${config.highValueThreshold}. Explicit high-value confirmation is required before placing the order.`
      : `Preview ready. Confirm with confirmation_id "${confirmationId}" before ${expiresAt.toISOString()} to place your order.`,
  };
}

export async function placeOrder(
  user: User,
  confirmationIdRaw: string,
  options?: { highValueConfirmed?: boolean }
) {
  const confirmationId = (confirmationIdRaw || '').trim();
  if (!confirmationId) {
    throw new ServiceError(
      400,
      'CONFIRMATION_REQUIRED',
      'A valid confirmation_id from preview_order is required before placing an order.'
    );
  }

  const confirmation = await prisma.orderConfirmation.findUnique({
    where: { confirmationId },
    include: { order: true },
  });

  if (!confirmation) {
    throw new ServiceError(
      400,
      'INVALID_CONFIRMATION_ID',
      `Confirmation ID "${confirmationId}" is invalid or does not exist.`
    );
  }

  // Strict user isolation
  if (confirmation.userId !== user.id) {
    throw new ServiceError(
      403,
      'CONFIRMATION_FORBIDDEN',
      'This confirmation ID does not belong to the authenticated user.'
    );
  }

  // Prevent duplicate order placement
  if (confirmation.usedAt || confirmation.order) {
    throw new ServiceError(
      409,
      'CONFIRMATION_ALREADY_USED',
      'This confirmation ID has already been used to place an order.'
    );
  }

  // Check expiration
  if (confirmation.expiresAt.getTime() < Date.now()) {
    throw new ServiceError(
      410,
      'CONFIRMATION_EXPIRED',
      'This confirmation ID has expired. Please run preview_order again.'
    );
  }

  // Load current cart and verify it has NOT changed since preview
  const cartItemsDb = await prisma.cartItem.findMany({
    where: { userId: user.id },
    include: { dish: { include: { restaurant: true } } },
  });

  if (cartItemsDb.length === 0) {
    throw new ServiceError(400, 'EMPTY_CART', 'Your cart is empty or has changed since preview.');
  }

  const currentHash = computeCartHash(
    cartItemsDb.map((ci) => ({
      dishId: ci.dishId,
      quantity: ci.quantity,
      unitPrice: ci.dish.price,
    }))
  );

  if (currentHash !== confirmation.cartHash) {
    throw new ServiceError(
      409,
      'CART_MODIFIED',
      'Your cart has changed since preview_order was generated. Please call preview_order again.'
    );
  }

  // Revalidate ALL guardrails at order placement time
  for (const ci of cartItemsDb) {
    const closed = checkRestaurantOpen(ci.dish.restaurant);
    if (closed) throw new ServiceError(409, closed.code, closed.message, closed.details);
    const diet = checkDietCompliance(user.diet, ci.dish);
    if (diet) throw new ServiceError(422, diet.code, diet.message, diet.details);
    const allergen = checkAllergenSafety(user.allergens, ci.dish);
    if (allergen) throw new ServiceError(422, allergen.code, allergen.message, allergen.details);
  }

  // Enforce extra confirmation above ₹2,000
  if (confirmation.requiresHighValueAck && !options?.highValueConfirmed) {
    throw new ServiceError(
      409,
      'HIGH_VALUE_CONFIRMATION_REQUIRED',
      `This order total (₹${confirmation.total}) exceeds ₹${config.highValueThreshold}. Explicit high-value confirmation is required.`,
      { total: confirmation.total, threshold: config.highValueThreshold }
    );
  }

  const restaurant = cartItemsDb[0].dish.restaurant;
  const addr = await getUserDefaultCoords(user.id);
  const nowIso = new Date().toISOString();
  const orderNumber = generateOrderNumber();

  // Atomic transaction to prevent race-condition duplicate orders
  const created = await prisma.$transaction(async (tx) => {
    const lockResult = await tx.orderConfirmation.updateMany({
      where: {
        id: confirmation.id,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { usedAt: new Date() },
    });

    if (lockResult.count !== 1) {
      throw new ServiceError(
        409,
        'CONFIRMATION_ALREADY_USED',
        'Confirmation ID was already consumed or expired.'
      );
    }

    const order = await tx.order.create({
      data: {
        orderNumber,
        userId: user.id,
        confirmationDbId: confirmation.id,
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        status: OrderStatus.PLACED,
        subtotal: confirmation.subtotal,
        deliveryFee: confirmation.deliveryFee,
        total: confirmation.total,
        estimatedEtaMinutes: confirmation.estimatedEtaMinutes,
        deliveryAddress: addr.addressText,
        deliveryCity: addr.city,
        statusHistory: [
          {
            status: OrderStatus.PLACED,
            timestamp: nowIso,
            note: 'Order placed and sent to restaurant.',
          },
        ],
        items: {
          create: cartItemsDb.map((ci) => ({
            dishId: ci.dishId,
            dishName: ci.dish.name,
            restaurantId: restaurant.id,
            unitPrice: ci.dish.price,
            quantity: ci.quantity,
            lineTotal: ci.dish.price * ci.quantity,
            vegType: ci.dish.vegType,
            allergens: ci.dish.allergens,
          })),
        },
      },
      include: { items: true },
    });

    await tx.cartItem.deleteMany({ where: { userId: user.id } });
    return order;
  });

  const serialized = serializeOrder(created);
  orderEvents.emit(`order:${created.orderNumber}`, serialized);
  orderEvents.emit(`order:${created.id}`, serialized);
  return serialized;
}

export async function listUserOrders(user: User) {
  const orders = await prisma.order.findMany({
    where: { userId: user.id },
    include: { items: true },
    orderBy: { createdAt: 'desc' },
  });
  return orders.map(serializeOrder);
}

async function findOrderForUser(user: User, orderIdOrNumber: string) {
  const key = orderIdOrNumber.trim();
  const order = await prisma.order.findFirst({
    where: {
      OR: [{ id: key }, { orderNumber: key.toUpperCase() }, { orderNumber: key }],
    },
    include: { items: true },
  });

  if (!order) {
    throw new ServiceError(404, 'ORDER_NOT_FOUND', `Order "${orderIdOrNumber}" not found.`);
  }
  if (order.userId !== user.id) {
    throw new ServiceError(403, 'ORDER_FORBIDDEN', 'You do not have access to this order.');
  }
  return order;
}

export async function trackOrder(user: User, orderIdOrNumber: string) {
  const order = await findOrderForUser(user, orderIdOrNumber);
  return serializeOrder(order);
}

export async function cancelOrder(user: User, orderIdOrNumber: string, reason?: string) {
  const order = await findOrderForUser(user, orderIdOrNumber);

  if (order.status === OrderStatus.CANCELLED) {
    throw new ServiceError(409, 'ALREADY_CANCELLED', 'Order is already cancelled.');
  }

  const cancellable: OrderStatus[] = [OrderStatus.PLACED, OrderStatus.ACCEPTED];
  if (!cancellable.includes(order.status)) {
    throw new ServiceError(
      409,
      'CANNOT_CANCEL',
      `Order cannot be cancelled once it is in "${order.status}" status.`
    );
  }

  const history = Array.isArray(order.statusHistory) ? [...order.statusHistory] : [];
  history.push({
    status: OrderStatus.CANCELLED,
    timestamp: new Date().toISOString(),
    note: reason || 'Cancelled by user.',
  });

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      status: OrderStatus.CANCELLED,
      cancelledReason: reason || 'Cancelled by user.',
      statusHistory: history,
    },
    include: { items: true },
  });

  const serialized = serializeOrder(updated);
  orderEvents.emit(`order:${updated.orderNumber}`, serialized);
  orderEvents.emit(`order:${updated.id}`, serialized);
  return serialized;
}

export async function advanceActiveOrders(): Promise<number> {
  const active = await prisma.order.findMany({
    where: {
      status: {
        in: [
          OrderStatus.PLACED,
          OrderStatus.ACCEPTED,
          OrderStatus.PREPARING,
          OrderStatus.OUT_FOR_DELIVERY,
        ],
      },
    },
    include: { items: true },
  });

  const notes: Record<OrderStatus, string> = {
    PLACED: 'Order placed and sent to restaurant.',
    ACCEPTED: 'Restaurant accepted your order.',
    PREPARING: 'Kitchen is freshly preparing your dishes.',
    OUT_FOR_DELIVERY: 'Delivery partner has picked up your order and is on the way.',
    DELIVERED: 'Order delivered. Enjoy your meal!',
    CANCELLED: 'Order cancelled.',
  };

  let advancedCount = 0;

  for (const order of active) {
    const idx = ORDER_LIFECYCLE.indexOf(order.status);
    if (idx < 0 || idx >= ORDER_LIFECYCLE.length - 1) continue;

    const nextStatus = ORDER_LIFECYCLE[idx + 1];
    const history = Array.isArray(order.statusHistory) ? [...order.statusHistory] : [];
    history.push({
      status: nextStatus,
      timestamp: new Date().toISOString(),
      note: notes[nextStatus],
    });

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        status: nextStatus,
        statusHistory: history,
      },
      include: { items: true },
    });

    const serialized = serializeOrder(updated);
    orderEvents.emit(`order:${updated.orderNumber}`, serialized);
    orderEvents.emit(`order:${updated.id}`, serialized);
    advancedCount++;
  }

  return advancedCount;
}
