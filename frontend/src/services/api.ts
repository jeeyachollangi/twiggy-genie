import type {
  Address,
  CartData,
  ChatSession,
  Dish,
  Order,
  OrderPreview,
  PreferenceMemory,
  Restaurant,
  ToolTraceEntry,
  User,
} from '../types';

const TOKEN_KEY = 'twiggy_genie_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  health: () =>
    apiRequest<{
      status: string;
      database: string;
      restaurants: number;
      dishes: number;
      gemini_configured: boolean;
    }>('/health'),

  register: (payload: {
    email: string;
    name: string;
    password: string;
    diet: string;
    allergens: string[];
    city: string;
    budget: number;
    addressLine?: string;
  }) => apiRequest<{ user: User; addresses: Address[]; token: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),

  login: (email: string, password: string) =>
    apiRequest<{ user: User; addresses: Address[]; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () =>
    apiRequest<{ user: User; addresses: Address[]; preference_memory: PreferenceMemory }>(
      '/api/auth/me'
    ),

  updateProfile: (payload: Partial<Pick<User, 'name' | 'diet' | 'allergens' | 'city' | 'budget'>>) =>
    apiRequest<{ user: User }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  addAddress: (payload: { label: string; line1: string; city: string; isDefault?: boolean }) =>
    apiRequest<{ address: Address }>('/api/auth/addresses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteAddress: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/api/auth/addresses/${id}`, { method: 'DELETE' }),

  createMcpToken: (label: string) =>
    apiRequest<{ token: string; expiresAt: string; label: string }>('/api/auth/mcp-token', {
      method: 'POST',
      body: JSON.stringify({ label }),
    }),

  createEvalToken: (payload: { diet: string; allergens: string[]; city: string; budget: number }) =>
    apiRequest<{ token: string }>('/api/eval/token', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getFiltersMeta: () =>
    apiRequest<{ cities: string[]; cuisines: string[]; allergens: string[]; diets: string[] }>(
      '/api/restaurants/meta/filters'
    ),

  searchRestaurants: (params: Record<string, string | number | boolean | undefined>) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== null) qs.set(k, String(v));
    });
    return apiRequest<{ total: number; restaurants: Restaurant[] }>(
      `/api/restaurants?${qs.toString()}`
    );
  },

  getMenu: (restaurantId: string) =>
    apiRequest<{ restaurant: Restaurant; dish_count: number; dishes: Dish[] }>(
      `/api/restaurants/${encodeURIComponent(restaurantId)}/menu`
    ),

  getCart: () => apiRequest<CartData>('/api/cart'),

  addToCart: (dishId: string, quantity = 1, replaceCart = false) =>
    apiRequest<{ cart: CartData; warnings: string[] }>('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify({ dish_id: dishId, quantity, replace_cart: replaceCart }),
    }),

  updateCartItem: (dishId: string, quantity: number) =>
    apiRequest<CartData>(`/api/cart/items/${encodeURIComponent(dishId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    }),

  removeCartItem: (dishId: string) =>
    apiRequest<CartData>(`/api/cart/items/${encodeURIComponent(dishId)}`, {
      method: 'DELETE',
    }),

  clearCart: () => apiRequest<CartData>('/api/cart', { method: 'DELETE' }),

  previewOrder: () => apiRequest<OrderPreview>('/api/orders/preview', { method: 'POST' }),

  placeOrder: (confirmationId: string, highValueConfirmed = false) =>
    apiRequest<Order>('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        confirmation_id: confirmationId,
        high_value_confirmed: highValueConfirmed,
      }),
    }),

  listOrders: () => apiRequest<{ orders: Order[] }>('/api/orders'),

  trackOrder: (orderId: string) =>
    apiRequest<Order>(`/api/orders/${encodeURIComponent(orderId)}`),

  cancelOrder: (orderId: string, reason?: string) =>
    apiRequest<Order>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  listSessions: () => apiRequest<{ sessions: ChatSession[] }>('/api/chat/sessions'),

  getSession: (sessionId: string) =>
    apiRequest<{
      session: {
        id: string;
        title: string;
        messages: Array<{
          id: string;
          role: 'user' | 'assistant';
          content: string;
          toolCalls?: ToolTraceEntry[];
          metadata?: { engine?: string };
          createdAt: string;
        }>;
      };
    }>(`/api/chat/sessions/${encodeURIComponent(sessionId)}`),

  deleteSession: (sessionId: string) =>
    apiRequest<{ deleted: boolean }>(`/api/chat/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    }),
};

export interface ChatStreamCallbacks {
  onSession?: (sessionId: string) => void;
  onStatus?: (message: string) => void;
  onToolStart?: (tool: string, args: Record<string, unknown>) => void;
  onToolResult?: (trace: ToolTraceEntry) => void;
  onDelta?: (text: string) => void;
  onPreview?: (preview: OrderPreview) => void;
  onOrder?: (order: Order) => void;
  onCartUpdated?: () => void;
  onDone?: (payload: {
    session_id: string;
    reply: string;
    engine: string;
    tool_calls: ToolTraceEntry[];
    preview?: OrderPreview | null;
    order?: Order | null;
  }) => void;
  onError?: (message: string) => void;
}

export async function streamGenieChat(
  message: string,
  sessionId: string | undefined,
  callbacks: ChatStreamCallbacks
) {
  const token = getStoredToken();
  const res = await fetch('/api/chat/stream', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ message, session_id: sessionId }),
  });

  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({ message: `HTTP ${res.status}` }));
    callbacks.onError?.(err.message || 'Failed to connect to Genie');
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';

    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;
      try {
        const evt = JSON.parse(jsonStr);
        switch (evt.type) {
          case 'session':
            callbacks.onSession?.(evt.session_id);
            break;
          case 'status':
            callbacks.onStatus?.(evt.message);
            break;
          case 'tool_start':
            callbacks.onToolStart?.(evt.tool, evt.args || {});
            break;
          case 'tool_result':
            callbacks.onToolResult?.(evt.trace);
            break;
          case 'delta':
            callbacks.onDelta?.(evt.text);
            break;
          case 'preview':
            callbacks.onPreview?.(evt.preview);
            break;
          case 'order':
            callbacks.onOrder?.(evt.order);
            break;
          case 'cart_updated':
            callbacks.onCartUpdated?.();
            break;
          case 'done':
            callbacks.onDone?.(evt);
            break;
          case 'error':
            callbacks.onError?.(evt.message);
            break;
        }
      } catch {
        // Ignore malformed SSE chunk
      }
    }
  }
}

export function subscribeOrderStream(
  orderId: string,
  onOrder: (order: Order) => void
): () => void {
  const token = getStoredToken();
  if (!token) return () => {};
  const source = new EventSource(
    `/api/orders/${encodeURIComponent(orderId)}/stream?token=${encodeURIComponent(token)}`
  );
  source.onmessage = (event) => {
    try {
      const order = JSON.parse(event.data) as Order;
      onOrder(order);
      if (order.status === 'DELIVERED' || order.status === 'CANCELLED') {
        source.close();
      }
    } catch {
      // ignore
    }
  };
  source.onerror = () => {
    source.close();
  };
  return () => source.close();
}
