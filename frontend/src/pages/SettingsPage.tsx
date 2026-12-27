import React, { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Server, ShieldCheck } from 'lucide-react';
import type { User } from '../types';
import { api } from '../services/api';

interface SettingsPageProps {
  user: User | null;
  onRequireAuth: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ user, onRequireAuth }) => {
  const [health, setHealth] = useState<{
    status: string;
    database: string;
    restaurants: number;
    dishes: number;
    gemini_configured: boolean;
  } | null>(null);
  const [mcpToken, setMcpToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.health().then(setHealth).catch(() => {});
  }, []);

  const generateToken = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const res = await api.createMcpToken('External MCP Inspector');
    setMcpToken(res.token);
  };

  const copyToken = async () => {
    if (!mcpToken) return;
    await navigator.clipboard.writeText(mcpToken);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const mcpUrl = `${window.location.origin}/mcp`;

  return (
    <div className="p-5 sm:p-7 space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#1F1B18]">Settings & MCP Integration</h1>
        <p className="text-xs text-[#8C8177]">
          Connect MCP Inspector, Claude Desktop, or Cursor to your authenticated Twiggy MCP server.
        </p>
      </div>

      {/* System Status */}
      <div className="rounded-2xl bg-white border border-[#EFE9E1] p-6 shadow-card space-y-3">
        <div className="flex items-center gap-2 font-display text-base font-bold text-[#1F1B18]">
          <Server className="h-4 w-4 text-[#E85D04]" /> System Health
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-[#FAF8F5] border border-[#EFE9E1] p-3">
            <div className="text-[#8C8177]">Database</div>
            <div className="mt-1 font-bold text-emerald-700">
              {health?.database || 'checking…'}
            </div>
          </div>
          <div className="rounded-xl bg-[#FAF8F5] border border-[#EFE9E1] p-3">
            <div className="text-[#8C8177]">Restaurants</div>
            <div className="mt-1 font-bold text-[#1F1B18]">{health?.restaurants ?? '—'}</div>
          </div>
          <div className="rounded-xl bg-[#FAF8F5] border border-[#EFE9E1] p-3">
            <div className="text-[#8C8177]">Dishes</div>
            <div className="mt-1 font-bold text-[#1F1B18]">{health?.dishes ?? '—'}</div>
          </div>
          <div className="rounded-xl bg-[#FAF8F5] border border-[#EFE9E1] p-3">
            <div className="text-[#8C8177]">Agent Engine</div>
            <div className="mt-1 font-bold text-[#1F1B18]">
              {health?.gemini_configured ? 'Gemini + MCP' : 'Rule NLU + MCP'}
            </div>
          </div>
        </div>
      </div>

      {/* MCP Token Generator */}
      <div className="rounded-2xl bg-white border border-[#EFE9E1] p-6 shadow-card space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <div className="flex items-center gap-2 font-display text-base font-bold text-[#1F1B18]">
              <KeyRound className="h-4 w-4 text-[#E85D04]" /> MCP Bearer Token
            </div>
            <p className="text-xs text-[#8C8177] mt-0.5">
              Endpoint: <code className="rounded bg-[#F3EFEA] px-1.5 py-0.5 font-mono text-[#C2410C]">{mcpUrl}</code>
            </p>
          </div>
          <button
            onClick={generateToken}
            className="rounded-xl bg-[#E85D04] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C2410C]"
          >
            Generate MCP Token
          </button>
        </div>

        {mcpToken && (
          <div className="flex items-center gap-2 rounded-xl bg-[#FAF8F5] border border-[#E5DDD3] p-3">
            <code className="flex-1 truncate font-mono text-xs text-[#1F1B18]">{mcpToken}</code>
            <button
              onClick={copyToken}
              className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#E5DDD3] px-2.5 py-1.5 text-xs font-semibold text-[#5C534A] hover:bg-[#F3EFEA]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        )}

        <pre className="rounded-xl bg-[#1F1B18] p-4 text-[11px] text-amber-100 overflow-x-auto leading-relaxed">
{`// MCP Client Config (Cursor / Claude Desktop / MCP Inspector)
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://localhost:4000/mcp",
      "headers": {
        "Authorization": "Bearer ${mcpToken || '<your-bearer-token>'}"
      }
    }
  }
}`}
        </pre>
      </div>

      {/* Security Summary */}
      <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 flex items-start gap-3">
        <ShieldCheck className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
        <div className="text-xs text-emerald-900 space-y-1">
          <div className="font-bold">Active Backend Guardrails</div>
          <p>
            Allergen filtering, dietary compliance (veg/jain/eggetarian/nonveg), closed-restaurant
            blocking, prompt-injection sanitization, per-user isolation, and expiring cart-hashed
            confirmation tokens are enforced server-side for both REST and MCP requests.
          </p>
        </div>
      </div>
    </div>
  );
};
