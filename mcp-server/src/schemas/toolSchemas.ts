import { z } from 'zod';

export const searchRestaurantsInputSchema = {
  cuisine: z.string().optional().describe('Cuisine type, e.g. South Indian, Chinese, Biryani, North Indian, Desserts, Healthy, Seafood, Street Food'),
  veg: z.boolean().optional().describe('If true, only include restaurants with vegetarian dishes'),
  price: z.number().optional().describe('Max dish price in INR (e.g. 300) or price band (1 to 4)'),
  rating: z.number().min(0).max(5).optional().describe('Minimum restaurant rating (0 to 5)'),
  delivery_eta: z.number().positive().optional().describe('Maximum estimated delivery time in minutes'),
  location: z.string().optional().describe('City name: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, or Pune'),
  query: z.string().optional().describe('Optional keyword to match restaurant name, cuisine, or dish name'),
};

export const getMenuInputSchema = {
  restaurant_id: z.string().min(1).describe('Restaurant ID, e.g. R001'),
};

export const addToCartInputSchema = {
  dish_id: z.string().min(1).describe('Dish ID, e.g. D0001'),
  quantity: z.number().int().min(1).max(50).default(1).describe('Quantity to add (1-50)'),
  replace_cart: z.boolean().optional().describe('If true, clears existing cart when switching restaurants'),
};

export const viewCartInputSchema = {};

export const previewOrderInputSchema = {};

export const placeOrderInputSchema = {
  confirmation_id: z.string().min(1).describe('Unique expiring confirmation ID returned by preview_order'),
  high_value_confirmed: z.boolean().optional().describe('Must be true only after explicit user confirmation when order total exceeds ₹2,000'),
};

export const trackOrderInputSchema = {
  order_id: z.string().min(1).describe('Order ID or order number (e.g. TWG-...)'),
};

export const cancelOrderInputSchema = {
  order_id: z.string().min(1).describe('Order ID or order number to cancel'),
  reason: z.string().max(200).optional().describe('Optional cancellation reason'),
};

export const MCP_TOOL_NAMES = [
  'search_restaurants',
  'get_menu',
  'add_to_cart',
  'view_cart',
  'preview_order',
  'place_order',
  'track_order',
  'cancel_order',
] as const;

export type McpToolName = (typeof MCP_TOOL_NAMES)[number];
