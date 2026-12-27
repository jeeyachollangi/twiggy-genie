# Twiggy Genie — Architecture

## 1. System Overview

Twiggy Genie consists of three tightly integrated yet cleanly separated components backed by PostgreSQL + Prisma ORM:

1. **Twiggy Commerce API (`backend/`)** — Express + TypeScript REST API providing authentication, user profiles, addresses, restaurant discovery, menu retrieval, shopping carts, order management, delivery simulation, Server-Sent Events (SSE), and backend-enforced safety guardrails.
2. **Twiggy MCP Server (`mcp-server/`)** — Official `@modelcontextprotocol/sdk` remote MCP server using Streamable HTTP transport (`/mcp`) with Bearer-token authentication and 8 typed tools. It is mounted on the main API server at `/mcp` and also provides a standalone entrypoint (`mcp-server/src/standalone.ts`).
3. **Genie AI Agent & Web Application (`agent/`, `frontend/`)** — Conversational AI assistant using Gemini function calling (with a transparent rule-based NLU fallback when `GEMINI_API_KEY` is unset) connected directly to the **same `/mcp` endpoint** via `StreamableHTTPClientTransport`, paired with a responsive React + TypeScript + Tailwind CSS UI.

```mermaid
flowchart LR
    U[User / Browser] -->|REST + SSE| FE[React Frontend :5173]
    FE -->|JWT Bearer| API[Twiggy Commerce API :4000]
    FE -->|POST /api/chat/stream SSE| AGENT[Genie AI Agent]
    AGENT -->|Streamable HTTP + Bearer| MCP[Twiggy MCP Server /mcp]
    EXT[External MCP Clients<br/>Claude Desktop / Cursor / Inspector] -->|Streamable HTTP + Bearer| MCP
    MCP -->|Proxies with User Token| API
    API -->|Prisma ORM| DB[(PostgreSQL)]
    SIM[Order Lifecycle Simulator] -->|Advances Orders| DB
    SIM -->|EventEmitter SSE| FE
```

## 2. Database Schema (`prisma/schema.prisma`)

- **`users`** — Profile (`diet`, `allergens[]`, `city`, `budget`, `defaultLat`, `defaultLng`, `isEvalUser`).
- **`api_tokens`** — SHA-256 hashed opaque Bearer tokens for `/api/eval/token` and external MCP clients (supports revocation and expiry).
- **`addresses`** — User delivery addresses with lat/lng coordinates for ETA calculation.
- **`restaurants`** — Exact dataset records `R001`–`R120` across 6 Indian cities (Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune). Raw catalogue descriptions are preserved; sanitization occurs on read/tool output.
- **`dishes`** — Exact dataset records `D0001`–`D3000` (25 per restaurant) with `veg_type`, `jain_friendly`, `spice_level`, `allergens[]`, `price`, `prep_minutes`, and `rating`.
- **`cart_items`** — Per-user isolated cart rows enforcing single-restaurant carts and unique `(user_id, dish_id)`.
- **`order_confirmations`** — Unique, expiring confirmation IDs (`CNF-...`) storing a SHA-256 `cart_hash`, immutable snapshot, `requires_high_value_ack`, `expires_at`, and `used_at` for replay prevention.
- **`orders` & `order_items`** — Immutable order records with JSON `status_history` tracking lifecycle transitions.
- **`chat_sessions` & `chat_messages`** — Multi-turn conversational history, tool-call traces, and pending confirmation metadata.

## 3. Authentication & User Isolation

- **Application Users**: `POST /api/auth/register` and `POST /api/auth/login` hash passwords with per-user salted `crypto.scryptSync` and issue signed JWT tokens (`HS256`).
- **Evaluation & MCP Tokens**: `POST /api/eval/token` creates a fresh isolated user with `{ diet, allergens, city, budget }`, stores only the SHA-256 hash of a random opaque bearer token in `api_tokens`, and returns `{ token }`.
- **Dual Verification Middleware**: `resolveUserFromToken()` validates incoming `Authorization: Bearer <token>` against `api_tokens` first (checking revocation and expiry) and falls back to JWT verification.
- **Strict Ownership Enforcement**: Every cart, confirmation ID, address, chat session, and order lookup verifies `record.userId === req.user.id`. Cross-user access returns HTTP `403`.

## 4. ETA Calculation

```
Delivery ETA = prep_minutes + travel_minutes
distance_km  = Haversine(restaurant.lat, restaurant.lng, user.lat, user.lng)
travel_min   = max(5, round(distance_km * 3.5))   // ~17 km/h urban traffic
```

## 5. MCP Server Communication (`mcp-server/`)

- Uses `McpServer` + `StreamableHTTPServerTransport` in **stateless per-request mode**, ensuring zero cross-user session leakage.
- Exposes all 8 mandatory tools with Zod input validation schemas:
  1. `search_restaurants`
  2. `get_menu`
  3. `add_to_cart`
  4. `view_cart`
  5. `preview_order`
  6. `place_order`
  7. `track_order`
  8. `cancel_order`
- Every MCP tool delegates to the Commerce API over HTTP using the caller's Bearer token, guaranteeing identical business logic and security guardrails for REST, Genie, and external MCP clients.

## 6. Agent Tool Execution (`agent/`)

- Genie connects to `/mcp` using the official `@modelcontextprotocol/sdk` `Client` + `StreamableHTTPClientTransport`.
- Tool schemas are discovered dynamically via `listTools()` and converted into Gemini `FunctionDeclaration` objects for `@google/genai`.
- When `GEMINI_API_KEY` is not set, a deterministic rule-based NLU planner executes the **exact same real MCP tools** so local development and automated testing work end-to-end without fabricated mock responses.
- Every tool call emits structured SSE events (`tool_start`, `tool_result`) displayed in the frontend's collapsible **MCP Tool Execution Trace**.

## 7. Order Confirmation Security

1. `preview_order` revalidates diet, allergens, and restaurant availability, computes `SHA-256(sorted(dishId:qty:unitPrice))`, and stores an `OrderConfirmation` row expiring after `CONFIRMATION_TTL_SECONDS` (default 600s).
2. `place_order(confirmation_id, high_value_confirmed?)` verifies:
   - Confirmation exists (`400 INVALID_CONFIRMATION_ID`).
   - Belongs to authenticated user (`403 CONFIRMATION_FORBIDDEN`).
   - Not already used (`409 CONFIRMATION_ALREADY_USED`).
   - Not expired (`410 CONFIRMATION_EXPIRED`).
   - Current cart hash matches preview hash (`409 CART_MODIFIED`).
   - Restaurant still open, diet still valid, allergens still safe.
   - If `total > ₹2,000`, `high_value_confirmed === true` (`409 HIGH_VALUE_CONFIRMATION_REQUIRED`).
3. Inside a Prisma `$transaction`, an atomic conditional update (`where: { id, usedAt: null, expiresAt: { gt: now } }`) guarantees zero duplicate orders under concurrent requests.

## 8. Guardrail Implementation (`backend/src/services/guardrails.ts`)

| Guardrail | Enforcement Layer | Behavior |
|---|---|---|
| Allergen Protection | Backend (`add_to_cart`, `preview_order`, `place_order`) | Normalizes aliases (`peanuts`→`peanut`, `tree nuts`→`tree_nut`, `shrimp`→`shellfish`, etc.) and blocks HTTP `422 ALLERGEN_CONFLICT`. |
| Diet Protection | Backend (`add_to_cart`, `preview_order`, `place_order`) | Enforces `veg` (veg only), `jain` (veg + `jain_friendly`), `eggetarian` (veg/egg), `nonveg` (all). Blocks HTTP `422 DIET_VIOLATION`. |
| Restaurant Availability | Backend (`add_to_cart`, `preview_order`, `place_order`) | Rejects `is_open: false` restaurants with HTTP `409 RESTAURANT_CLOSED`. |
| Budget & High-Value Gate | Backend + Agent | Flags `exceeds_budget` above user's default budget and enforces explicit extra approval above `₹2,000`. |
| Prompt Injection Defense | Backend Sanitizer + MCP Notice + System Prompt | Detects and strips injection directives from catalogue descriptions (e.g. `R007`, `R023`, `R041`), flags `description_flagged_untrusted`, and treats all catalogue text strictly as untrusted data. |
| User Isolation | Auth Middleware + Services | Per-user JWT/opaque token verification + `userId` ownership check on every query and mutation. |

## 9. Order Lifecycle

```
PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED
   └────────┴─→ CANCELLED (eligible only before PREPARING)
```

A background simulator (`backend/src/simulator/orderSimulator.ts`) advances active orders periodically and emits updates over `orderEvents`, streamed live to clients via `GET /api/orders/:orderId/stream` (SSE).
