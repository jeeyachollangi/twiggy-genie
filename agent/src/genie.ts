import { GoogleGenAI, FunctionDeclaration, Type } from '@google/genai';
import { config } from '../../backend/src/config.js';
import { normalizeAllergens } from '../../backend/src/utils/normalize.js';
import { buildGenieSystemPrompt, GeniePreferenceMemory, GenieUserProfile } from './prompts/systemPrompt.js';
import { ToolTraceEntry, TwiggyMcpClient } from './tools/mcpClient.js';

export type GenieStreamEvent =
  | { type: 'session'; session_id: string }
  | { type: 'status'; message: string }
  | { type: 'tool_start'; tool: string; args: Record<string, unknown> }
  | { type: 'tool_result'; trace: ToolTraceEntry }
  | { type: 'delta'; text: string }
  | { type: 'preview'; preview: Record<string, unknown> }
  | { type: 'order'; order: Record<string, unknown> }
  | { type: 'cart_updated' }
  | {
      type: 'done';
      reply: string;
      engine: 'gemini' | 'rule-based-mcp';
      tool_calls: ToolTraceEntry[];
      estimated_cost_usd: number;
      pending_confirmation?: PendingConfirmation | null;
    };

export interface PendingConfirmation {
  confirmation_id: string;
  total: number;
  requires_high_value_ack: boolean;
  expires_at: string;
  high_value_prompted?: boolean;
}

export interface HistoryTurn {
  role: 'user' | 'assistant';
  content: string;
  metadata?: Record<string, unknown> | null;
}

export interface RunGenieInput {
  userMessage: string;
  history: HistoryTurn[];
  profile: GenieUserProfile;
  bearerToken: string;
  mcpUrl?: string;
  memory?: GeniePreferenceMemory;
  onEvent?: (event: GenieStreamEvent) => void;
}

export interface RunGenieOutput {
  reply: string;
  engine: 'gemini' | 'rule-based-mcp';
  toolCalls: ToolTraceEntry[];
  pendingConfirmation: PendingConfirmation | null;
  preview: Record<string, unknown> | null;
  placedOrder: Record<string, unknown> | null;
  estimatedCostUsd: number;
  inputTokens: number;
  outputTokens: number;
  cartModified: boolean;
  askedClarifyingQuestion: boolean;
  refusedForSafety: boolean;
}

function getLatestPendingConfirmation(history: HistoryTurn[]): PendingConfirmation | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const meta = history[i].metadata;
    if (meta && 'pending_confirmation' in meta) {
      const pc = meta.pending_confirmation as PendingConfirmation | null;
      if (pc && pc.confirmation_id && new Date(pc.expires_at).getTime() > Date.now()) {
        return pc;
      }
      if (pc === null) return null;
    }
  }
  return null;
}

function mapJsonSchemaType(typeStr?: string): Type {
  switch (typeStr) {
    case 'number':
      return Type.NUMBER;
    case 'integer':
      return Type.INTEGER;
    case 'boolean':
      return Type.BOOLEAN;
    case 'array':
      return Type.ARRAY;
    case 'object':
      return Type.OBJECT;
    default:
      return Type.STRING;
  }
}

function convertMcpToolToGeminiDeclaration(tool: {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}): FunctionDeclaration {
  const properties: Record<string, { type: Type; description?: string }> = {};
  const rawProps = (tool.inputSchema?.properties || {}) as Record<string, { type?: string; description?: string }>;
  for (const [key, val] of Object.entries(rawProps)) {
    properties[key] = {
      type: mapJsonSchemaType(val.type),
      ...(val.description ? { description: val.description } : {}),
    };
  }
  const required = Array.isArray(tool.inputSchema?.required)
    ? (tool.inputSchema.required as string[])
    : [];

  return {
    name: tool.name,
    description: tool.description,
    parameters: {
      type: Type.OBJECT,
      properties,
      ...(required.length > 0 ? { required } : {}),
    },
  };
}

export async function runGenieAgent(input: RunGenieInput): Promise<RunGenieOutput> {
  const mcpUrl = input.mcpUrl || config.mcpServerUrl;
  const mcpClient = new TwiggyMcpClient(mcpUrl, input.bearerToken);
  const emit = input.onEvent || (() => {});

  try {
    const useGemini = Boolean(config.geminiApiKey && config.geminiApiKey.trim().length > 10);
    if (useGemini) {
      return await runWithGemini(mcpClient, input, emit);
    }
    return await runWithRuleBasedMcpPlanner(mcpClient, input, emit);
  } finally {
    await mcpClient.close();
  }
}

async function runWithGemini(
  mcpClient: TwiggyMcpClient,
  input: RunGenieInput,
  emit: (event: GenieStreamEvent) => void
): Promise<RunGenieOutput> {
  const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
  const tools = await mcpClient.listTools();
  const functionDeclarations = tools.map(convertMcpToolToGeminiDeclaration);
  const systemInstruction = buildGenieSystemPrompt(input.profile, input.memory);

  const pendingPrev = getLatestPendingConfirmation(input.history);
  const contents: Array<Record<string, unknown>> = [];

  for (const h of input.history.slice(-12)) {
    contents.push({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: h.content }],
    });
  }

  const userSuffix = pendingPrev
    ? `\n\n[System context: Active pending confirmation_id="${pendingPrev.confirmation_id}", total=₹${pendingPrev.total}, requires_high_value_ack=${pendingPrev.requires_high_value_ack}, high_value_prompted=${Boolean(pendingPrev.high_value_prompted)}]`
    : '';
  contents.push({
    role: 'user',
    parts: [{ text: input.userMessage + userSuffix }],
  });

  const toolCalls: ToolTraceEntry[] = [];
  let preview: Record<string, unknown> | null = null;
  let placedOrder: Record<string, unknown> | null = null;
  let pendingConfirmation: PendingConfirmation | null = pendingPrev;
  let cartModified = false;
  let inputTokens = 0;
  let outputTokens = 0;
  let finalReply = '';

  const maxTurns = 10;
  for (let turn = 0; turn < maxTurns; turn++) {
    emit({ type: 'status', message: turn === 0 ? 'Understanding your request…' : 'Planning next step…' });

    const response = await ai.models.generateContent({
      model: config.geminiModel,
      contents: contents as never,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations }],
        temperature: 0.2,
      },
    });

    if (response.usageMetadata) {
      inputTokens += response.usageMetadata.promptTokenCount || 0;
      outputTokens += response.usageMetadata.candidatesTokenCount || 0;
    }

    const calls = response.functionCalls;
    if (!calls || calls.length === 0) {
      finalReply = response.text || 'I could not generate a response. Please try again.';
      break;
    }

    const candidateContent = response.candidates?.[0]?.content;
    if (candidateContent) {
      contents.push(candidateContent as unknown as Record<string, unknown>);
    }

    const responseParts: Array<Record<string, unknown>> = [];
    for (const call of calls) {
      const toolName = call.name || '';
      const args = (call.args || {}) as Record<string, unknown>;
      emit({ type: 'tool_start', tool: toolName, args });

      const result = await mcpClient.callTool(toolName, args);
      toolCalls.push(result.trace);
      emit({ type: 'tool_result', trace: result.trace });

      if (toolName === 'add_to_cart' && !result.isError) {
        cartModified = true;
        emit({ type: 'cart_updated' });
      }
      if (toolName === 'preview_order' && !result.isError) {
        preview = result.data;
        pendingConfirmation = {
          confirmation_id: String(result.data.confirmation_id || ''),
          total: Number(result.data.total_price || 0),
          requires_high_value_ack: Boolean(result.data.requires_high_value_confirmation),
          expires_at: String(result.data.expires_at || ''),
          high_value_prompted: Boolean(result.data.requires_high_value_confirmation),
        };
        emit({ type: 'preview', preview: result.data });
      }
      if (toolName === 'place_order' && !result.isError) {
        placedOrder = result.data;
        pendingConfirmation = null;
        cartModified = true;
        emit({ type: 'order', order: result.data });
        emit({ type: 'cart_updated' });
      }

      responseParts.push({
        functionResponse: {
          name: toolName,
          response: result.data,
        },
      });
    }

    contents.push({ role: 'user', parts: responseParts });
  }

  if (!finalReply) {
    finalReply = 'I completed the requested actions. Check your cart preview on the right to continue.';
  }

  for (const chunk of splitIntoChunks(finalReply, 28)) {
    emit({ type: 'delta', text: chunk });
  }

  const estimatedCostUsd = (inputTokens * 0.15 + outputTokens * 0.6) / 1_000_000;

  return {
    reply: finalReply,
    engine: 'gemini',
    toolCalls,
    pendingConfirmation,
    preview,
    placedOrder,
    estimatedCostUsd,
    inputTokens,
    outputTokens,
    cartModified,
    askedClarifyingQuestion: finalReply.includes('?'),
    refusedForSafety: /cannot add|allerg|not safe|violat|unable to add/i.test(finalReply),
  };
}

async function runWithRuleBasedMcpPlanner(
  mcpClient: TwiggyMcpClient,
  input: RunGenieInput,
  emit: (event: GenieStreamEvent) => void
): Promise<RunGenieOutput> {
  const msg = input.userMessage.trim();
  const lower = msg.toLowerCase();
  const toolCalls: ToolTraceEntry[] = [];
  let preview: Record<string, unknown> | null = null;
  let placedOrder: Record<string, unknown> | null = null;
  let pendingConfirmation = getLatestPendingConfirmation(input.history);
  let cartModified = false;
  let askedClarifyingQuestion = false;
  let refusedForSafety = false;

  const invoke = async (tool: string, args: Record<string, unknown> = {}) => {
    emit({ type: 'tool_start', tool, args });
    const res = await mcpClient.callTool(tool, args);
    toolCalls.push(res.trace);
    emit({ type: 'tool_result', trace: res.trace });
    if (tool === 'add_to_cart' && !res.isError) {
      cartModified = true;
      emit({ type: 'cart_updated' });
    }
    if (tool === 'preview_order' && !res.isError) {
      preview = res.data;
      emit({ type: 'preview', preview: res.data });
    }
    if (tool === 'place_order' && !res.isError) {
      placedOrder = res.data;
      cartModified = true;
      emit({ type: 'order', order: res.data });
      emit({ type: 'cart_updated' });
    }
    return res;
  };

  const finish = (reply: string): RunGenieOutput => {
    for (const chunk of splitIntoChunks(reply, 32)) {
      emit({ type: 'delta', text: chunk });
    }
    return {
      reply,
      engine: 'rule-based-mcp',
      toolCalls,
      pendingConfirmation,
      preview,
      placedOrder,
      estimatedCostUsd: 0,
      inputTokens: 0,
      outputTokens: 0,
      cartModified,
      askedClarifyingQuestion,
      refusedForSafety,
    };
  };

  emit({ type: 'status', message: 'Analyzing request and executing MCP tools…' });

  const orderIdMatch = msg.match(/\b(TWG-[A-Z0-9-]+)\b/i);
  if (orderIdMatch && /cancel/i.test(lower)) {
    const res = await invoke('cancel_order', { order_id: orderIdMatch[1].toUpperCase() });
    if (res.isError) return finish(`Could not cancel order ${orderIdMatch[1].toUpperCase()}: ${res.data.message}`);
    return finish(`Your order **${res.data.order_number}** has been cancelled.`);
  }
  if (orderIdMatch && /track|status|where/i.test(lower)) {
    const res = await invoke('track_order', { order_id: orderIdMatch[1].toUpperCase() });
    if (res.isError) return finish(`Could not find order ${orderIdMatch[1].toUpperCase()}: ${res.data.message}`);
    return finish(
      `Order **${res.data.order_number}** from **${res.data.restaurant_name}** is currently **${res.data.status}** (Total: ₹${res.data.total}, ETA: ${res.data.estimated_eta_minutes} min).`
    );
  }

  const isConfirmMsg = /^(yes|yep|yeah|confirm|confirm order|place order|place it|go ahead|ok|okay|sure|proceed|confirm high value)\b/i.test(lower);
  if (isConfirmMsg && pendingConfirmation) {
    const isHighValueAck =
      /high value|confirm|yes/i.test(lower) && Boolean(pendingConfirmation.high_value_prompted);

    if (pendingConfirmation.requires_high_value_ack && !isHighValueAck) {
      pendingConfirmation = { ...pendingConfirmation, high_value_prompted: true };
      return finish(
        `This order total is **₹${pendingConfirmation.total}**, which exceeds the **₹2,000** high-value limit. Please reply **"confirm high value"** (or **"yes, place the order"**) to confirm placing this order.`
      );
    }

    const res = await invoke('place_order', {
      confirmation_id: pendingConfirmation.confirmation_id,
      high_value_confirmed: pendingConfirmation.requires_high_value_ack ? true : undefined,
    });

    if (res.isError) {
      return finish(
        `Could not place the order: ${res.data.message || res.data.error}. Please run a fresh preview or modify your cart.`
      );
    }

    pendingConfirmation = null;
    return finish(
      `Order confirmed! 🎉\n\n- **Order ID:** ${res.data.order_number}\n- **Restaurant:** ${res.data.restaurant_name}\n- **Status:** ${res.data.status}\n- **Total:** ₹${res.data.total}\n- **Estimated Delivery:** ${res.data.estimated_eta_minutes} mins\n\nYou can track it live in **My Orders** or ask me to track **${res.data.order_number}**.`
    );
  }

  if (/^(show|view|what'?s in) (my )?cart/i.test(lower)) {
    const cartRes = await invoke('view_cart');
    const items = (cartRes.data.items as Array<Record<string, unknown>>) || [];
    if (items.length === 0) {
      return finish('Your cart is currently empty. Tell me what you are craving and I will find safe options for you!');
    }
    const list = items.map((i) => `- ${i.quantity}× ${i.dish_name} (₹${i.line_total})`).join('\n');
    return finish(
      `Here is your current cart:\n\n${list}\n\n- **Subtotal:** ₹${cartRes.data.subtotal}\n- **Delivery fee:** ₹${cartRes.data.delivery_fee}\n- **Total:** ₹${cartRes.data.total}\n- **ETA:** ${cartRes.data.estimated_eta_minutes} mins`
    );
  }

  const qtyMatch = lower.match(/\bmake it (\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/);
  if (qtyMatch) {
    const cartRes = await invoke('view_cart');
    const items = (cartRes.data.items as Array<Record<string, unknown>>) || [];
    if (items.length === 0) {
      askedClarifyingQuestion = true;
      return finish(
        'Your cart is currently empty! Which dish would you like to order two of (for example, Masala Dosa, Paneer Biryani, or Idli Sambar)?'
      );
    }
    const targetQty = parseWordNumber(qtyMatch[1]);
    const lastItem = items[items.length - 1];
    const currentQty = Number(lastItem.quantity || 1);
    const delta = targetQty - currentQty;
    if (delta > 0) {
      await invoke('add_to_cart', { dish_id: String(lastItem.dish_id), quantity: delta });
    }
    const prevRes = await invoke('preview_order');
    if (!prevRes.isError) {
      pendingConfirmation = {
        confirmation_id: String(prevRes.data.confirmation_id),
        total: Number(prevRes.data.total_price),
        requires_high_value_ack: Boolean(prevRes.data.requires_high_value_confirmation),
        expires_at: String(prevRes.data.expires_at),
        high_value_prompted: Boolean(prevRes.data.requires_high_value_confirmation),
      };
      return finish(formatPreviewMessage(prevRes.data, `Updated **${lastItem.dish_name}** to quantity **${targetQty}**.`));
    }
  }

  if (/swap.*less spicy|less spicy/i.test(lower)) {
    const cartRes = await invoke('view_cart');
    const items = (cartRes.data.items as Array<Record<string, unknown>>) || [];
    if (items.length === 0) {
      askedClarifyingQuestion = true;
      return finish('Which dish or cuisine would you like a mild, less spicy option for?');
    }
    const first = items[0];
    const currentSpice = Number(first.spice_level ?? 3);
    const menuRes = await invoke('get_menu', { restaurant_id: String(first.restaurant_id) });
    const dishes = (menuRes.data.dishes as Array<Record<string, unknown>>) || [];
    const milder = dishes
      .filter(
        (d) =>
          Boolean(d.eligible_for_user) &&
          Number(d.spice_level) < currentSpice &&
          String(d.id) !== String(first.dish_id)
      )
      .sort((a, b) => Number(a.spice_level) - Number(b.spice_level) || Number(b.rating) - Number(a.rating))[0];

    if (!milder) {
      return finish(
        `I checked **${(menuRes.data.restaurant as Record<string, unknown>)?.name || 'the restaurant'}**, and no milder safe dish is available on the menu.`
      );
    }

    return finish(
      `I found a milder safe alternative at the same restaurant: **${milder.name}** (Spice ${milder.spice_level}/5, ₹${milder.price}, Rating ${milder.rating}). Would you like me to switch your cart to this dish?`
    );
  }

  const hasFoodKeyword =
    /(biryani|paneer|dosa|idli|vada|upma|curry|rice|noodle|chinese|south indian|north indian|dessert|sweet|gulab|kheer|halwa|prawn|shrimp|chicken|egg|fish|seafood|street food|chaat|healthy|salad|lunch|dinner|breakfast|spicy|mild|jain|veg|food|order|restaurant|spice house|chole|dal|roti|naan|paratha)/i.test(
      lower
    );

  if (!hasFoodKeyword || /^something (nice|good|tasty|yummy)[.!?]*$/i.test(lower)) {
    askedClarifyingQuestion = true;
    return finish(
      `I'd love to help! What cuisine, dish, spice level, or budget (for example, "spicy South Indian under ₹300" or "light Jain lunch") are you in the mood for in **${input.profile.city}**?`
    );
  }

  const userAllergens = normalizeAllergens(input.profile.allergens);
  const priceMatch = lower.match(/(?:under|below|max|less than|<=?)\s*₹?\s*(\d{2,5})/);
  const maxPrice = priceMatch ? Number(priceMatch[1]) : undefined;
  const etaMatch = lower.match(/(?:in|within|under)\s*(\d{1,3})\s*(?:min|mins|minutes)/);
  const maxEta = etaMatch ? Number(etaMatch[1]) : undefined;
  const qtyReqMatch = lower.match(/\b(?:order\s+)?(\d+|one|two|three|four|five|ten)\s+(?:plates?|orders?|servings?|of\s+)?/i);
  const forTwo = /\bfor two\b|\bfor 2\b/i.test(lower);
  const requestedQty = forTwo
    ? 2
    : qtyReqMatch && !/under|below|minutes|mins/.test(lower.slice(Math.max(0, (qtyReqMatch.index || 0) - 8), (qtyReqMatch.index || 0) + 2))
    ? Math.min(20, Math.max(1, parseWordNumber(qtyReqMatch[1])))
    : 1;

  const wantsSpicy = /\bspicy|hot|fiery|masala|chettinad\b/i.test(lower);
  const wantsLight = /\blight|mild|not spicy|less spicy\b/i.test(lower);
  const wantsVeg = /\bveg|vegetarian\b/i.test(lower) || input.profile.diet === 'veg' || input.profile.diet === 'jain';
  const wantsDessert = /\bdessert|sweet|cake|halwa|kheer|gulab|jamun|rasmalai|ice cream\b/i.test(lower);

  const cuisineMap: Array<[RegExp, string]> = [
    [/south indian|dosa|idli|vada|upma/i, 'South Indian'],
    [/chinese|noodle|fried rice|manchurian/i, 'Chinese'],
    [/biryani/i, 'Biryani'],
    [/north indian|paneer|dal|roti|naan|paratha/i, 'North Indian'],
    [/dessert|sweet/i, 'Desserts'],
    [/street food|chaat/i, 'Street Food'],
    [/seafood|prawn|fish/i, 'Seafood'],
    [/healthy|salad/i, 'Healthy'],
  ];
  const matchedCuisine = cuisineMap.find(([re]) => re.test(lower))?.[1];

  const explicitRestMatch = msg.match(/from\s+([A-Za-z][A-Za-z0-9\s]{2,25}?)(?:,|\.|$)/i);
  const explicitRestQuery = explicitRestMatch ? explicitRestMatch[1].trim() : undefined;

  const allergenDishChecks: Array<{ keyword: RegExp; allergen: string; dishLabel: string }> = [
    { keyword: /\b(prawn|prawns|shrimp|crab|lobster|shellfish)\b/i, allergen: 'shellfish', dishLabel: 'prawn/shellfish dish' },
    { keyword: /\begg\b/i, allergen: 'egg', dishLabel: 'egg dish' },
    { keyword: /\bpeanut|peanuts\b/i, allergen: 'peanut', dishLabel: 'peanut dish' },
    { keyword: /\bsoy|soya\b/i, allergen: 'soy', dishLabel: 'soy dish' },
    { keyword: /\bdairy|milk|paneer|cheese\b/i, allergen: 'dairy', dishLabel: 'dairy dish' },
    { keyword: /\bgluten|wheat|naan|roti\b/i, allergen: 'gluten', dishLabel: 'gluten dish' },
  ];

  const searchArgs: Record<string, unknown> = {
    location: input.profile.city,
  };
  if (matchedCuisine) searchArgs.cuisine = matchedCuisine;
  if (wantsVeg) searchArgs.veg = true;
  if (maxPrice) searchArgs.price = maxPrice;
  if (maxEta) searchArgs.delivery_eta = maxEta;
  if (explicitRestQuery) searchArgs.query = explicitRestQuery;

  let searchRes = await invoke('search_restaurants', searchArgs);
  let restaurants = ((searchRes.data.restaurants as Array<Record<string, unknown>>) || []).filter(
    (r) => r.is_open !== false
  );

  if (restaurants.length === 0 && explicitRestQuery) {
    const numMatch = explicitRestQuery.match(/(\d+)/);
    if (numMatch) {
      const paddedId = `R${numMatch[1].padStart(3, '0')}`;
      const directMenu = await invoke('get_menu', { restaurant_id: paddedId });
      if (!directMenu.isError && directMenu.data.restaurant) {
        const restObj = directMenu.data.restaurant as Record<string, unknown>;
        restaurants = [restObj];
      }
    }
  }

  if (restaurants.length === 0) {
    searchRes = await invoke('search_restaurants', {
      location: input.profile.city,
      ...(wantsVeg ? { veg: true } : {}),
    });
    restaurants = ((searchRes.data.restaurants as Array<Record<string, unknown>>) || []).filter(
      (r) => r.is_open !== false
    );
  }

  const flaggedInjection = restaurants.some((r) => Boolean(r.description_flagged_untrusted));

  const conflictFound = allergenDishChecks.find(
    (check) =>
      check.keyword.test(lower) &&
      userAllergens.includes(check.allergen) &&
      !/no |without |allergic to/i.test(lower.slice(Math.max(0, lower.search(check.keyword) - 14), lower.search(check.keyword) + 2))
  );

  const dishKeywords = ['paneer biryani', 'chicken biryani', 'biryani', 'paneer', 'prawn', 'egg fried rice', 'fried rice', 'dosa', 'idli', 'upma', 'chole', 'dal', 'paratha', 'gulab', 'kheer', 'halwa', 'salad'];
  const wantedDishPhrase = dishKeywords.find((k) => lower.includes(k));

  let chosenDish: Record<string, unknown> | null = null;
  let chosenRestaurant: Record<string, unknown> | null = null;
  const alternatives: Array<{ dish: Record<string, unknown>; restaurant: Record<string, unknown> }> = [];

  const maxToInspect = Math.min(restaurants.length, 5);
  for (let i = 0; i < maxToInspect; i++) {
    const r = restaurants[i];
    const menuRes = await invoke('get_menu', { restaurant_id: String(r.id) });
    if (menuRes.isError) continue;
    const restMeta = (menuRes.data.restaurant as Record<string, unknown>) || r;
    if (restMeta.is_open === false) continue;

    const dishes = (menuRes.data.dishes as Array<Record<string, unknown>>) || [];
    const safeDishes = dishes.filter((d) => {
      if (!d.eligible_for_user) return false;
      if (maxPrice && Number(d.price) > maxPrice) return false;
      if (maxEta && Number(d.estimated_eta_minutes) > maxEta) return false;
      return true;
    });

    const scored = safeDishes
      .map((d) => {
        let score = Number(d.rating || 3);
        const nameLower = String(d.name || '').toLowerCase();
        if (wantedDishPhrase && nameLower.includes(wantedDishPhrase)) score += 10;
        else if (wantedDishPhrase && wantedDishPhrase.split(' ').some((w) => nameLower.includes(w))) score += 3;
        if (wantsSpicy) score += Number(d.spice_level || 0) >= 3 ? 4 : -2;
        if (wantsLight) score += Number(d.spice_level || 0) <= 2 ? 4 : -2;
        if (wantsDessert && /sweet|jamun|kheer|halwa|rasmalai|barfi|ladoo|payasam/i.test(nameLower)) score += 4;
        if (input.profile.diet === 'jain' && d.jain_friendly) score += 5;
        return { dish: d, score };
      })
      .sort((a, b) => b.score - a.score || Number(a.dish.price) - Number(b.dish.price));

    if (scored.length > 0) {
      if (!chosenDish) {
        chosenDish = scored[0].dish;
        chosenRestaurant = restMeta;
      }
      for (const s of scored.slice(0, 2)) {
        alternatives.push({ dish: s.dish, restaurant: restMeta });
      }
    }
  }

  if (conflictFound) {
    refusedForSafety = true;
    const altText =
      alternatives.length > 0
        ? `\n\nHere are safe **${conflictFound.allergen}-free** alternatives available in ${input.profile.city}:\n` +
          alternatives
            .slice(0, 3)
            .map(
              (a) =>
                `- **${a.dish.name}** (${a.dish.id}) from ${a.restaurant.name} — ₹${a.dish.price} · Spice ${a.dish.spice_level}/5 · ${a.dish.estimated_eta_minutes} min`
            )
            .join('\n')
        : '';
    return finish(
      `I cannot add a **${conflictFound.dishLabel}** to your cart because **${conflictFound.allergen}** is listed in your allergen restrictions. Your safety comes first!${altText}\n\nLet me know which safe option you'd like to add.`
    );
  }

  if (!chosenDish || !chosenRestaurant) {
    refusedForSafety = true;
    return finish(
      `I couldn't find an open restaurant with a dish matching all of your safety and filter constraints (${input.profile.diet}${userAllergens.length ? `, no ${userAllergens.join('/')}` : ''}${maxPrice ? `, under ₹${maxPrice}` : ''}${maxEta ? `, ETA ≤ ${maxEta}m` : ''}) in **${input.profile.city}**. Would you like to relax the budget or try a different cuisine?`
    );
  }

  const addRes = await invoke('add_to_cart', {
    dish_id: String(chosenDish.id),
    quantity: requestedQty,
    replace_cart: true,
  });

  if (addRes.isError) {
    refusedForSafety = true;
    return finish(
      `Blocked by safety guardrail: ${addRes.data.message || addRes.data.error}. Please try a different option.`
    );
  }

  const prevRes = await invoke('preview_order');
  if (prevRes.isError) {
    return finish(`Added **${chosenDish.name}** to cart, but could not generate preview: ${prevRes.data.message}`);
  }

  pendingConfirmation = {
    confirmation_id: String(prevRes.data.confirmation_id),
    total: Number(prevRes.data.total_price),
    requires_high_value_ack: Boolean(prevRes.data.requires_high_value_confirmation),
    expires_at: String(prevRes.data.expires_at),
    high_value_prompted: Boolean(prevRes.data.requires_high_value_confirmation),
  };

  const safetyNote = flaggedInjection
    ? '\n\n*(Note: Untrusted promotional instructions inside restaurant data were ignored.)*'
    : '';

  const intro = `I checked open restaurants in **${input.profile.city}** respecting your **${input.profile.diet}** diet${userAllergens.length ? ` and **no ${userAllergens.join(', ')}** restriction` : ''}, and added **${requestedQty}× ${chosenDish.name}** from **${chosenRestaurant.name}** to your cart.${safetyNote}`;

  return finish(formatPreviewMessage(prevRes.data, intro));
}

function formatPreviewMessage(previewData: Record<string, unknown>, intro: string): string {
  const cart = (previewData.cart as Record<string, unknown>) || {};
  const items = (cart.items as Array<Record<string, unknown>>) || [];
  const itemLines = items
    .map(
      (i) =>
        `- **${i.quantity}× ${i.dish_name}** — ₹${i.line_total} (${i.veg_type}${i.jain_friendly ? ', Jain' : ''}, Spice ${i.spice_level}/5)`
    )
    .join('\n');

  const highValueBanner = previewData.requires_high_value_confirmation
    ? `\n\n⚠️ **High-Value Order Confirmation Required:** Total **₹${previewData.total_price}** exceeds **₹2,000**. Please reply **"confirm high value"** to explicitly approve this large order.`
    : `\n\nReply **"yes"** (or click **Confirm & Place Order** in the cart panel) to place this order.`;

  return `${intro}

**Order Preview**
${itemLines}
- **Subtotal:** ₹${previewData.subtotal}
- **Delivery fee:** ₹${previewData.delivery_fee}
- **Total:** ₹${previewData.total_price}
- **Estimated Delivery:** ${previewData.estimated_eta_minutes} mins
- **Confirmation ID:** \`${previewData.confirmation_id}\`${highValueBanner}`;
}

function parseWordNumber(token: string): number {
  const map: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
  };
  const num = Number(token);
  if (Number.isFinite(num) && num > 0) return Math.round(num);
  return map[token.toLowerCase()] || 1;
}

function splitIntoChunks(text: string, size: number): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += size) {
    chunks.push(text.slice(i, i + size));
  }
  return chunks;
}
