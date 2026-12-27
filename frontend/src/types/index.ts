export type Diet = 'veg' | 'nonveg' | 'jain' | 'eggetarian';
export type VegType = 'veg' | 'egg' | 'nonveg';
export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface User {
  id: string;
  email: string;
  name: string;
  diet: Diet;
  allergens: string[];
  city: string;
  budget: number;
  defaultLat: number;
  defaultLng: number;
  isEvalUser?: boolean;
  createdAt?: string;
}

export interface Address {
  id: string;
  label: string;
  line1: string;
  city: string;
  lat: number;
  lng: number;
  isDefault: boolean;
}

export interface PreferenceMemory {
  total_past_orders: number;
  favorite_restaurants: Array<{ name: string; orders: number }>;
  favorite_dishes: Array<{ name: string; count: number }>;
  average_order_value: number;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  description_flagged_untrusted?: boolean;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  min_price?: number;
  max_price?: number;
  avg_price?: number;
  distance_km?: number;
  prep_minutes?: number;
  travel_minutes?: number;
  estimated_eta_minutes?: number;
  veg_dish_count?: number;
  jain_dish_count?: number;
  safe_dish_count?: number;
}

export interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  travel_minutes?: number;
  estimated_eta_minutes?: number;
  rating: number;
  eligible_for_user?: boolean;
  ineligible_reasons?: string[];
}

export interface CartItem {
  id: string;
  dish_id: string;
  dish_name: string;
  restaurant_id: string;
  restaurant_name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  unit_price: number;
  quantity: number;
  line_total: number;
  prep_minutes: number;
  rating: number;
}

export interface CartData {
  items: CartItem[];
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    is_open: boolean;
    rating: number;
  } | null;
  item_count: number;
  subtotal: number;
  delivery_fee: number;
  total: number;
  estimated_eta_minutes: number;
  prep_minutes: number;
  travel_minutes: number;
  distance_km: number;
  budget: number;
  exceeds_budget: boolean;
  requires_high_value_confirmation: boolean;
  high_value_threshold: number;
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  ttl_seconds: number;
  cart: CartData;
  delivery_address: string;
  total_price: number;
  subtotal: number;
  delivery_fee: number;
  estimated_eta_minutes: number;
  exceeds_budget: boolean;
  requires_high_value_confirmation: boolean;
  high_value_threshold: number;
  message: string;
}

export interface Order {
  id: string;
  order_id: string;
  order_number: string;
  restaurant_id: string;
  restaurant_name: string;
  status: OrderStatus;
  subtotal: number;
  delivery_fee: number;
  total: number;
  estimated_eta_minutes: number;
  delivery_address: string;
  delivery_city: string;
  status_history: Array<{ status: OrderStatus; timestamp: string; note?: string }>;
  cancelled_reason?: string | null;
  items: Array<{
    dish_id: string;
    dish_name: string;
    unit_price: number;
    quantity: number;
    line_total: number;
    veg_type: VegType;
    allergens: string[];
  }>;
  created_at: string;
  updated_at: string;
}

export interface ToolTraceEntry {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  duration_ms: number;
  summary: string;
  result?: unknown;
  error?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolCalls?: ToolTraceEntry[];
  engine?: string;
  createdAt?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  updatedAt: string;
  _count?: { messages: number };
}

export type AppPage = 'home' | 'discover' | 'genie' | 'orders' | 'profile' | 'settings';
