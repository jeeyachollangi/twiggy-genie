import { prisma } from '../db.js';

export async function getUserPreferenceMemory(userId: string) {
  const recentOrders = await prisma.order.findMany({
    where: { userId, status: { not: 'CANCELLED' } },
    include: { items: true },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });

  if (recentOrders.length === 0) {
    return {
      total_past_orders: 0,
      favorite_restaurants: [],
      favorite_dishes: [],
      average_order_value: 0,
    };
  }

  const restCounts = new Map<string, number>();
  const dishCounts = new Map<string, number>();
  let totalSpent = 0;

  for (const order of recentOrders) {
    totalSpent += order.total;
    restCounts.set(order.restaurantName, (restCounts.get(order.restaurantName) || 0) + 1);
    for (const item of order.items) {
      dishCounts.set(item.dishName, (dishCounts.get(item.dishName) || 0) + item.quantity);
    }
  }

  const favoriteRestaurants = [...restCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, count]) => ({ name, orders: count }));

  const favoriteDishes = [...dishCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, count }));

  return {
    total_past_orders: recentOrders.length,
    favorite_restaurants: favoriteRestaurants,
    favorite_dishes: favoriteDishes,
    average_order_value: Math.round(totalSpent / recentOrders.length),
  };
}
