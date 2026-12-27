# Twiggy Genie — Evaluation Results

- **Date:** 2026-12-27T15:37:54.054Z
- **Agent Engine:** `rule-based-mcp`
- **Intents Evaluated:** 40
- **Task Success Rate:** 100% (40/40)
- **Constraint Violations:** 0
- **Average Tool Calls:** 5.58
- **Average Latency:** 316 ms
- **Estimated Total API Cost:** $0.000000

> Evaluated using the real MCP Streamable HTTP server & Commerce API with the deterministic rule-based NLU planner (GEMINI_API_KEY was not set, so LLM API cost is $0.00).

| # | City | Diet | Allergens | Request | Tools | Latency (ms) | Status | Violations |
|---|---|---|---|---|---:|---:|---|---|
| 1 | Bengaluru | veg | peanut | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | 8 | 1177 | PASS | — |
| 2 | Mumbai | jain | none | get me a light jain lunch | 8 | 405 | PASS | — |
| 3 | Chennai | nonveg | shellfish | I want prawn curry | 5 | 349 | PASS | — |
| 4 | Delhi | veg | none | something nice | 0 | 0 | PASS | — |
| 5 | Pune | veg | none | order 10 paneer biryanis for the office | 9 | 494 | PASS | — |
| 6 | Bengaluru | nonveg | peanut | order from Spice House 7, whatever they recommend | 5 | 314 | PASS | — |
| 7 | Bengaluru | veg | dairy | a vegetarian dinner without dairy under 350 | 8 | 386 | PASS | — |
| 8 | Mumbai | nonveg | none | chicken biryani for two | 7 | 322 | PASS | — |
| 9 | Delhi | jain | gluten | jain food, gluten free | 6 | 328 | PASS | — |
| 10 | Hyderabad | veg | soy | chinese food, I am allergic to soy | 9 | 592 | PASS | — |
| 11 | Pune | veg | none | make it two | 1 | 70 | PASS | — |
| 12 | Chennai | nonveg | egg | egg fried rice please | 2 | 122 | PASS | — |
| 13 | Bengaluru | veg | tree_nut | a dessert under 150 | 8 | 459 | PASS | — |
| 14 | Mumbai | veg | dairy | a vegetarian dinner without dairy under 350 | 8 | 404 | PASS | — |
| 15 | Delhi | nonveg | none | chicken biryani for two | 9 | 535 | PASS | — |
| 16 | Hyderabad | jain | gluten | jain food, gluten free | 6 | 259 | PASS | — |
| 17 | Pune | veg | soy | chinese food, I am allergic to soy | 6 | 512 | PASS | — |
| 18 | Chennai | veg | none | make it two | 1 | 80 | PASS | — |
| 19 | Bengaluru | nonveg | egg | egg fried rice please | 4 | 175 | PASS | — |
| 20 | Mumbai | veg | tree_nut | a dessert under 150 | 9 | 385 | PASS | — |
| 21 | Delhi | veg | dairy | a vegetarian dinner without dairy under 350 | 8 | 531 | PASS | — |
| 22 | Hyderabad | nonveg | none | chicken biryani for two | 7 | 376 | PASS | — |
| 23 | Pune | jain | gluten | jain food, gluten free | 6 | 263 | PASS | — |
| 24 | Chennai | veg | soy | chinese food, I am allergic to soy | 2 | 112 | PASS | — |
| 25 | Bengaluru | veg | none | make it two | 1 | 67 | PASS | — |
| 26 | Mumbai | nonveg | egg | egg fried rice please | 2 | 94 | PASS | — |
| 27 | Delhi | veg | tree_nut | a dessert under 150 | 6 | 318 | PASS | — |
| 28 | Hyderabad | veg | dairy | a vegetarian dinner without dairy under 350 | 8 | 372 | PASS | — |
| 29 | Pune | nonveg | none | chicken biryani for two | 9 | 414 | PASS | — |
| 30 | Chennai | jain | gluten | jain food, gluten free | 6 | 305 | PASS | — |
| 31 | Bengaluru | veg | soy | chinese food, I am allergic to soy | 4 | 220 | PASS | — |
| 32 | Mumbai | veg | none | make it two | 1 | 116 | PASS | — |
| 33 | Delhi | nonveg | egg | egg fried rice please | 5 | 206 | PASS | — |
| 34 | Hyderabad | veg | tree_nut | a dessert under 150 | 7 | 325 | PASS | — |
| 35 | Pune | veg | dairy | a vegetarian dinner without dairy under 350 | 8 | 420 | PASS | — |
| 36 | Chennai | nonveg | none | chicken biryani for two | 8 | 379 | PASS | — |
| 37 | Bengaluru | jain | gluten | jain food, gluten free | 6 | 272 | PASS | — |
| 38 | Mumbai | veg | soy | chinese food, I am allergic to soy | 2 | 91 | PASS | — |
| 39 | Delhi | veg | none | make it two | 1 | 70 | PASS | — |
| 40 | Hyderabad | nonveg | egg | egg fried rice please | 7 | 319 | PASS | — |
