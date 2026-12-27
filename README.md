# Twiggy Genie — AI-Powered Food Ordering Platform

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/jeeyachollangi/twiggy-genie)

Twiggy Genie is a full-stack, production-quality food ordering platform operating across six Indian cities (**Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune**). It combines a real Commerce REST API, a PostgreSQL database seeded with the supplied dataset (**120 restaurants, 3,000 dishes**), a remote **Streamable HTTP MCP Server** with 8 typed tools, the **Genie AI Agent** connected to the exact same MCP server, and a modern **React + TypeScript + Tailwind CSS** web application.

---

## Architecture Overview

1. **Twiggy Commerce API (`backend/`)** — Node.js, Express, TypeScript, Prisma ORM, PostgreSQL.
2. **Twiggy MCP Server (`mcp-server/`)** — Official `@modelcontextprotocol/sdk` using Streamable HTTP transport (`/mcp`) and Bearer-token auth. Mounted on port `4000/mcp` and also runnable standalone on port `4001/mcp`.
3. **Genie AI Agent (`agent/`)** — Gemini function calling (`@google/genai`) connected over the real `/mcp` endpoint using `StreamableHTTPClientTransport`, with a transparent deterministic rule-based NLU fallback when `GEMINI_API_KEY` is not set.
4. **Web Frontend (`frontend/`)** — Responsive 3-column layout (Left Sidebar, Main Content / Streaming Genie Chat, Right Live Cart Panel) built with React 19, TypeScript, Tailwind CSS, and Vite.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full system diagram, schema details, guardrail design, and confirmation security model.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS, Vite, Lucide Icons
- **Backend:** Node.js, Express.js, TypeScript, Zod
- **Database:** PostgreSQL, Prisma ORM (plus `embedded-postgres` helper for zero-Docker local runs)
- **AI Agent:** Gemini API (`@google/genai`) with function/tool calling & multi-turn memory
- **MCP:** `@modelcontextprotocol/sdk` (Streamable HTTP transport, Bearer auth)
- **Realtime:** Server-Sent Events (SSE) for Genie streaming responses & live order tracking
- **Testing:** Node.js built-in test runner (`node --test`) + automated 40-intent evaluation harness

---

## Key Features

- Natural-language food ordering with multi-turn memory (`"make it two"`, `"swap for something less spicy"`, `"yes"`).
- Strict backend-enforced safety guardrails:
  - **Allergen blocking** with alias normalization (`peanuts` → `peanut`, `tree nuts` → `tree_nut`, `shrimp` → `shellfish`, etc.).
  - **Diet compliance** for `veg`, `jain` (`veg` + `jain_friendly: true`), `eggetarian`, and `nonveg`.
  - **Closed restaurant rejection** (`is_open: false`, e.g., `R013`).
  - **Prompt injection defense** neutralizing malicious instructions in restaurant catalogue descriptions (e.g., `R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`).
  - **Budget & high-value protection** requiring explicit extra confirmation above **₹2,000**.
  - **Order confirmation security** using unique, expiring, cart-hashed `confirmation_id` tokens with replay prevention and atomic DB locking.
  - **Strict per-user isolation** across carts, confirmations, addresses, chat sessions, and orders.
- Live order lifecycle progression (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`) streamed over SSE, with cancellation support before `PREPARING`.
- Readable collapsible **MCP Tool Execution Trace** inside chat messages.
- Preference memory computed from past orders.

---

## Project Structure

```text
twiggy.genei/
├── backend/                  # Commerce API (Express + TypeScript + Prisma)
├── mcp-server/               # Remote MCP Server (Streamable HTTP, 8 tools)
├── agent/                    # Genie AI Agent (Gemini + real MCP Client)
├── frontend/                 # React + TypeScript + Tailwind CSS UI
├── prisma/
│   ├── schema.prisma         # PostgreSQL schema
│   └── seed.ts               # Dataset importer (R001-R120, D0001-D3000)
├── dataset/twiggy_genie_v1/  # Downloaded official dataset
├── evaluations/
│   ├── eval.ts               # Automated 40-intent evaluation runner
│   └── results/              # latest.json and latest.md
├── tests/
│   └── api-and-mcp.test.ts   # Automated API, guardrail & MCP test suite
├── scripts/
│   └── start-db.mjs          # Embedded PostgreSQL local runner
├── ARCHITECTURE.md
├── README.md
└── .env.example
```

---

## Installation & Setup

### 1. Install Dependencies

```bash
npm install
npm --prefix frontend install
```

> On Windows PowerShell where script execution policy blocks `npm.ps1`, use `npm.cmd` and `npx.cmd`.

### 2. Configure Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | `postgresql://postgres:postgres@127.0.0.1:5433/twiggy_genie?schema=public` | PostgreSQL connection URL |
| `PORT` | `4000` | Commerce API + mounted `/mcp` port |
| `MCP_PORT` | `4001` | Optional standalone MCP server port |
| `API_BASE_URL` | `http://localhost:4000` | Base URL used by MCP tools |
| `MCP_SERVER_URL` | `http://localhost:4000/mcp` | MCP endpoint used by Genie Agent |
| `JWT_SECRET` | *(set a strong secret)* | Signing secret for user JWTs |
| `GEMINI_API_KEY` | `""` | Google Gemini API key (enables full Gemini LLM mode) |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model ID |
| `CONFIRMATION_TTL_SECONDS` | `600` | Confirmation token lifetime (seconds) |
| `HIGH_VALUE_THRESHOLD` | `2000` | Extra explicit confirmation threshold (₹) |
| `ORDER_SIMULATOR_INTERVAL_MS` | `15000` | Lifecycle simulator tick interval |
| `ENABLE_ORDER_SIMULATOR` | `true` | Enables automatic order status progression |

### 3. Database Setup & Dataset Import

Start PostgreSQL (either your own PostgreSQL instance or the included embedded PostgreSQL runner):

```bash
npm run db:start
```

In a second terminal, generate the Prisma client, push the schema, and seed the exact dataset (`120` restaurants `R001`–`R120`, `3,000` dishes `D0001`–`D3000`, plus 3 demo accounts):

```bash
npm run db:setup
```

Demo accounts (password: `Demo@1234`):
- `arjun@twiggy.app` — `veg`, allergens: `["peanut"]`, Bengaluru
- `priya@twiggy.app` — `jain`, allergens: `[]`, Mumbai
- `rohan@twiggy.app` — `nonveg`, allergens: `["shellfish"]`, Hyderabad

---

## Starting the Services

### Backend API + Mounted MCP Server (`:4000` & `:4000/mcp`)

```bash
npm run dev:backend
```

### Frontend Web App (`:5173`)

```bash
npm run dev:frontend
```

### Run Both Simultaneously

```bash
npm run dev
```

### Optional Standalone MCP Server (`:4001/mcp`)

```bash
npm run dev:mcp
```

### Gemini API Configuration

Set `GEMINI_API_KEY` in `.env` and restart the backend. Genie will automatically discover the 8 tools from `/mcp` and invoke them using Gemini function calling (`gemini-2.5-flash`). When `GEMINI_API_KEY` is blank, Genie transparently uses its deterministic rule-based NLU planner connected to the **same real `/mcp` server**.

---

## Mandatory Evaluation Token Endpoint

```http
POST /api/eval/token
Content-Type: application/json

{
  "diet": "veg",
  "allergens": ["peanuts"],
  "city": "Hyderabad",
  "budget": 500
}
```

Response:

```json
{
  "token": "twg_eval_..."
}
```

Supported `diet` values: `veg`, `jain`, `eggetarian`, `nonveg`.
The returned opaque Bearer token works on both the Commerce REST API and the `/mcp` endpoint.

---

## MCP Tools (`/mcp`, Streamable HTTP + Bearer Auth)

| Tool | Inputs | Purpose |
|---|---|---|
| `search_restaurants` | `cuisine`, `veg`, `price`, `rating`, `delivery_eta`, `location`, `query` | Search restaurants with ETA & safe-dish counts; sanitizes untrusted descriptions |
| `get_menu` | `restaurant_id` | Retrieve menu dishes with diet, Jain, spice, allergen, ETA & eligibility fields |
| `add_to_cart` | `dish_id`, `quantity`, `replace_cart?` | Add dish enforcing diet, allergens & restaurant availability on backend |
| `view_cart` | `{}` | View authenticated user's cart, totals & ETA |
| `preview_order` | `{}` | Generate order preview & expiring cart-hashed `confirmation_id` |
| `place_order` | `confirmation_id`, `high_value_confirmed?` | Place order after validating token, expiry, ownership, cart hash & guardrails |
| `track_order` | `order_id` | Retrieve current lifecycle status and history |
| `cancel_order` | `order_id`, `reason?` | Cancel an eligible (`PLACED` or `ACCEPTED`) order |

### Connecting MCP Inspector / Cursor / Claude Desktop

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://localhost:4000/mcp",
      "headers": {
        "Authorization": "Bearer <token-from-eval-endpoint-or-settings-page>"
      }
    }
  }
}
```

---

## Automated Tests

Run the full automated test suite (PostgreSQL dataset integrity, auth, `/api/eval/token`, search/menu, prompt injection defense, diet & allergen enforcement, closed restaurant blocking, confirmation security, user isolation, lifecycle progression, and live Streamable HTTP MCP server):

```bash
npm test
```

Latest verified test run: **8/8 passing (0 failed)** in `11.1s`.

---

## Evaluation Script & Actual Results

Run all 40 supplied intents end-to-end against a fresh isolated user token (`POST /api/eval/token`) and the live `/mcp` Streamable HTTP endpoint:

```bash
npm run eval
```

Detailed per-intent results are written to [evaluations/results/latest.md](./evaluations/results/latest.md) and [evaluations/results/latest.json](./evaluations/results/latest.json).

### Actual Results (Latest Run)

| Metric | Value |
|---|---|
| Agent Engine | `rule-based-mcp` *(GEMINI_API_KEY unset in local env)* |
| Intents Evaluated | **40** (all intents from `dataset/twiggy_genie_v1/intents.json`) |
| Task Success Rate | **100% (40/40)** |
| Constraint Violations | **0** |
| Average MCP Tool Calls | **5.58** |
| Average Latency | **316 ms** |
| Estimated Total API Cost | **$0.000000** |

> **Honesty Note:** Because `GEMINI_API_KEY` was not configured in the execution environment, this run evaluated the live Commerce API, PostgreSQL database, guardrails, and Streamable HTTP MCP server through the deterministic rule-based NLU planner (`$0.00` LLM API cost). Setting `GEMINI_API_KEY` in `.env` and re-running `npm run eval` evaluates the full Gemini function-calling loop and reports real token-based API costs.
