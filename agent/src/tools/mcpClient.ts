import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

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

export interface DiscoveredMcpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export class TwiggyMcpClient {
  private readonly mcpUrl: string;
  private readonly bearerToken: string;
  private client: Client | null = null;
  private transport: StreamableHTTPClientTransport | null = null;

  constructor(mcpUrl: string, bearerToken: string) {
    this.mcpUrl = mcpUrl;
    this.bearerToken = bearerToken;
  }

  async connect(): Promise<void> {
    if (this.client) return;
    const client = new Client(
      { name: 'twiggy-genie-agent', version: '1.0.0' },
      { capabilities: {} }
    );
    const transport = new StreamableHTTPClientTransport(new URL(this.mcpUrl), {
      requestInit: {
        headers: {
          Authorization: `Bearer ${this.bearerToken}`,
        },
      },
    });
    await client.connect(transport);
    this.client = client;
    this.transport = transport;
  }

  async listTools(): Promise<DiscoveredMcpTool[]> {
    await this.connect();
    const res = await this.client!.listTools();
    return (res.tools || []).map((t) => ({
      name: t.name,
      description: t.description || '',
      inputSchema: (t.inputSchema || { type: 'object', properties: {} }) as Record<string, unknown>,
    }));
  }

  async callTool(
    toolName: string,
    args: Record<string, unknown> = {}
  ): Promise<{ trace: ToolTraceEntry; data: Record<string, unknown>; isError: boolean }> {
    await this.connect();
    const start = Date.now();
    const traceId = `tc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    try {
      const response = await this.client!.callTool({
        name: toolName,
        arguments: args,
      });

      const durationMs = Date.now() - start;
      const contentArr = Array.isArray(response.content) ? response.content : [];
      const firstText = contentArr.find(
        (c): c is { type: 'text'; text: string } => c.type === 'text' && typeof c.text === 'string'
      );

      let parsed: Record<string, unknown> = {};
      if (firstText) {
        try {
          parsed = JSON.parse(firstText.text) as Record<string, unknown>;
        } catch {
          parsed = { raw: firstText.text };
        }
      }

      const isError = Boolean(response.isError);
      const summary = summarizeToolResult(toolName, parsed, isError);

      return {
        isError,
        data: parsed,
        trace: {
          id: traceId,
          tool: toolName,
          args,
          ok: !isError,
          duration_ms: durationMs,
          summary,
          result: compactForTrace(toolName, parsed),
          ...(isError ? { error: String(parsed.message || parsed.error || 'Tool failed') } : {}),
        },
      };
    } catch (err) {
      const durationMs = Date.now() - start;
      const message = err instanceof Error ? err.message : String(err);
      return {
        isError: true,
        data: { error: 'MCP_CALL_ERROR', message },
        trace: {
          id: traceId,
          tool: toolName,
          args,
          ok: false,
          duration_ms: durationMs,
          summary: `Failed: ${message}`,
          error: message,
        },
      };
    }
  }

  async close(): Promise<void> {
    if (this.transport) {
      await this.transport.close().catch(() => {});
    }
    if (this.client) {
      await this.client.close().catch(() => {});
    }
    this.client = null;
    this.transport = null;
  }
}

function summarizeToolResult(
  toolName: string,
  data: Record<string, unknown>,
  isError: boolean
): string {
  if (isError) {
    return `Blocked/Error: ${String(data.message || data.error || 'unknown error')}`;
  }
  switch (toolName) {
    case 'search_restaurants':
      return `Found ${data.total ?? 0} matching restaurants`;
    case 'get_menu': {
      const rest = data.restaurant as Record<string, unknown> | undefined;
      return `Loaded ${data.dish_count ?? 0} dishes from ${rest?.name || 'restaurant'}`;
    }
    case 'add_to_cart': {
      const added = data.added as Record<string, unknown> | undefined;
      const cart = data.cart as Record<string, unknown> | undefined;
      return `Added ${added?.quantity_added ?? 1}× ${added?.dish_name || 'dish'} (Total ₹${cart?.total ?? '?'})`;
    }
    case 'view_cart':
      return `${data.item_count ?? 0} item(s) in cart · Total ₹${data.total ?? 0}`;
    case 'preview_order':
      return `Preview ready · ${data.confirmation_id || ''} · ₹${data.total_price ?? 0}`;
    case 'place_order':
      return `Order placed · ${data.order_number || data.order_id || ''} (${data.status || 'PLACED'})`;
    case 'track_order':
      return `Order ${data.order_number || ''} status: ${data.status || 'UNKNOWN'}`;
    case 'cancel_order':
      return `Order ${data.order_number || ''} cancelled`;
    default:
      return 'Completed';
  }
}

function compactForTrace(toolName: string, data: Record<string, unknown>): unknown {
  if (toolName === 'get_menu' && Array.isArray(data.dishes)) {
    return {
      restaurant: data.restaurant,
      dish_count: data.dish_count,
      sample_dishes: (data.dishes as Array<Record<string, unknown>>).slice(0, 6).map((d) => ({
        id: d.id,
        name: d.name,
        price: d.price,
        veg_type: d.veg_type,
        jain_friendly: d.jain_friendly,
        spice_level: d.spice_level,
        allergens: d.allergens,
        eligible_for_user: d.eligible_for_user,
      })),
    };
  }
  if (toolName === 'search_restaurants' && Array.isArray(data.restaurants)) {
    return {
      total: data.total,
      restaurants: (data.restaurants as Array<Record<string, unknown>>).slice(0, 6).map((r) => ({
        id: r.id,
        name: r.name,
        cuisine: r.cuisine,
        rating: r.rating,
        is_open: r.is_open,
        estimated_eta_minutes: r.estimated_eta_minutes,
        description_flagged_untrusted: r.description_flagged_untrusted,
      })),
    };
  }
  return data;
}
