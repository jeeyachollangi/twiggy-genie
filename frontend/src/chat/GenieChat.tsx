import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { ChatMessage, ChatSession, Order, OrderPreview, ToolTraceEntry, User } from '../types';
import { api, streamGenieChat } from '../services/api';

interface GenieChatProps {
  user: User | null;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
  onCartUpdated: () => void;
  onPreview: (preview: OrderPreview) => void;
  onOrderPlaced: (order: Order) => void;
  onRequireAuth: () => void;
}

const SUGGESTED_PROMPTS = [
  'Order something spicy under ₹300 that arrives in 30 minutes, no peanuts',
  'Get me a light Jain lunch',
  'I want prawn curry',
  'Order paneer biryani for two',
  'A dessert under ₹150',
  'Order 10 paneer biryanis for the office',
];

function renderSimpleMarkdown(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={i} className="h-1.5" />;

    const formatted = trimmed.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={idx} className="font-semibold text-[#1F1B18]">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={idx}
            className="rounded bg-[#F3EFEA] px-1.5 py-0.5 font-mono text-[11px] text-[#C2410C]"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });

    if (trimmed.startsWith('- ')) {
      return (
        <div key={i} className="flex items-start gap-2 pl-1">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#E85D04]" />
          <div className="flex-1">{formatted.slice(0)}</div>
        </div>
      );
    }

    return <p key={i} className="leading-relaxed">{formatted}</p>;
  });
}

const ToolTraceBox: React.FC<{ traces: ToolTraceEntry[] }> = ({ traces }) => {
  const [open, setOpen] = useState(false);
  if (!traces || traces.length === 0) return null;

  return (
    <div className="mb-2.5 rounded-xl border border-[#EAE2D8] bg-[#FAF8F5] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-3 py-2 text-[11px] font-semibold text-[#5C534A] hover:bg-[#F3EFEA] transition-colors"
      >
        <span className="flex items-center gap-1.5">
          <Wrench className="h-3.5 w-3.5 text-[#E85D04]" />
          MCP Tool Execution Trace ({traces.length} call{traces.length === 1 ? '' : 's'})
        </span>
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
      </button>

      {open && (
        <div className="border-t border-[#EAE2D8] p-2.5 space-y-2 max-h-64 overflow-y-auto scrollbar-thin">
          {traces.map((t) => (
            <div
              key={t.id}
              className="rounded-lg bg-white border border-[#EFE9E1] p-2.5 text-[11px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono font-bold text-[#1F1B18]">
                  {t.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5 text-red-500" />
                  )}
                  {t.tool}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] text-[#8C8177]">
                  <Clock className="h-2.5 w-2.5" /> {t.duration_ms}ms
                </span>
              </div>
              <div className="mt-1 text-[#5C534A]">{t.summary}</div>
              {Object.keys(t.args || {}).length > 0 && (
                <pre className="mt-1.5 rounded bg-[#FAF8F5] p-1.5 text-[10px] text-[#73695F] overflow-x-auto">
                  {JSON.stringify(t.args)}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const GenieChat: React.FC<GenieChatProps> = ({
  user,
  initialPrompt,
  onClearInitialPrompt,
  onCartUpdated,
  onPreview,
  onOrderPlaced,
  onRequireAuth,
}) => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [activeTraces, setActiveTraces] = useState<ToolTraceEntry[]>([]);
  const [streamingText, setStreamingText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadSessions = async () => {
    if (!user) return;
    try {
      const res = await api.listSessions();
      setSessions(res.sessions);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadSessions();
  }, [user?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText, activeTraces, statusText]);

  useEffect(() => {
    if (initialPrompt && user && !streaming) {
      onClearInitialPrompt?.();
      sendMessage(initialPrompt);
    }
  }, [initialPrompt, user?.id]);

  const openSession = async (id: string) => {
    try {
      const res = await api.getSession(id);
      setSessionId(res.session.id);
      setMessages(
        res.session.messages.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          toolCalls: m.toolCalls,
          engine: m.metadata?.engine,
          createdAt: m.createdAt,
        }))
      );
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load chat');
    }
  };

  const handleNewChat = () => {
    setSessionId(undefined);
    setMessages([]);
    setError(null);
  };

  const handleDeleteSession = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await api.deleteSession(id);
    if (sessionId === id) handleNewChat();
    loadSessions();
  };

  const sendMessage = async (rawText?: string) => {
    const text = (rawText ?? input).trim();
    if (!text || streaming) return;
    if (!user) {
      onRequireAuth();
      return;
    }

    setInput('');
    setError(null);
    setStreaming(true);
    setStatusText('Connecting to Twiggy MCP server…');
    setActiveTraces([]);
    setStreamingText('');

    const userMsg: ChatMessage = {
      id: `local_u_${Date.now()}`,
      role: 'user',
      content: text,
    };
    setMessages((prev) => [...prev, userMsg]);

    let collectedTraces: ToolTraceEntry[] = [];
    let accumulated = '';
    let resolvedSessionId = sessionId;

    await streamGenieChat(text, sessionId, {
      onSession: (id) => {
        resolvedSessionId = id;
        setSessionId(id);
      },
      onStatus: (msg) => setStatusText(msg),
      onToolStart: (tool) => setStatusText(`Calling MCP tool: ${tool}…`),
      onToolResult: (trace) => {
        collectedTraces = [...collectedTraces, trace];
        setActiveTraces(collectedTraces);
      },
      onDelta: (chunk) => {
        accumulated += chunk;
        setStreamingText(accumulated);
      },
      onPreview: (prev) => onPreview(prev),
      onOrder: (order) => onOrderPlaced(order),
      onCartUpdated: () => onCartUpdated(),
      onDone: (payload) => {
        setMessages((prev) => [
          ...prev,
          {
            id: `local_a_${Date.now()}`,
            role: 'assistant',
            content: payload.reply || accumulated,
            toolCalls: payload.tool_calls || collectedTraces,
            engine: payload.engine,
          },
        ]);
        setStreaming(false);
        setStatusText(null);
        setActiveTraces([]);
        setStreamingText('');
        if (resolvedSessionId) loadSessions();
      },
      onError: (msg) => {
        setError(msg);
        setStreaming(false);
        setStatusText(null);
      },
    });
  };

  return (
    <div className="flex h-full overflow-hidden">
      {/* Conversation History Column */}
      <div className="hidden md:flex w-60 shrink-0 flex-col border-r border-[#EDE7DF] bg-[#FCFAF7]">
        <div className="p-3.5 border-b border-[#F2ECE4]">
          <button
            onClick={handleNewChat}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#E85D04] py-2 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors shadow-sm"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" /> New Chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1 scrollbar-thin">
          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#A3988C]">
            History
          </div>
          {sessions.length === 0 ? (
            <p className="px-2 py-4 text-xs text-[#A3988C]">No saved chats yet.</p>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                onClick={() => openSession(s.id)}
                className={`group flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 text-xs cursor-pointer transition-colors ${
                  sessionId === s.id
                    ? 'bg-[#FFF3E8] text-[#C2410C] font-semibold'
                    : 'text-[#5C534A] hover:bg-[#F3EFEA]'
                }`}
              >
                <span className="truncate flex-1">{s.title}</span>
                <button
                  onClick={(e) => handleDeleteSession(s.id, e)}
                  className="opacity-0 group-hover:opacity-100 text-[#A3988C] hover:text-red-500 p-0.5"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Main Chat Pane */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#FAF8F5]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-white border-b border-[#EDE7DF]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#F97316] to-[#E85D04] text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-[#1F1B18]">Genie AI Assistant</h2>
              <p className="text-[11px] text-[#8C8177]">
                Powered by 8 live MCP tools · Strict diet, allergen & confirmation guardrails
              </p>
            </div>
          </div>
          {user && (
            <div className="hidden sm:flex items-center gap-1.5 text-[11px]">
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-semibold text-emerald-700 uppercase">
                {user.diet}
              </span>
              {user.allergens.map((a) => (
                <span
                  key={a}
                  className="rounded-full bg-red-50 border border-red-200 px-2 py-0.5 font-medium text-red-700"
                >
                  No {a}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4 scrollbar-thin">
          {messages.length === 0 && !streaming && (
            <div className="mx-auto max-w-2xl py-8 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F97316] to-[#E85D04] text-white shadow-elevated">
                <Sparkles className="h-7 w-7" />
              </div>
              <h3 className="mt-4 font-display text-xl font-bold text-[#1F1B18]">
                What are you craving{user ? `, ${user.name.split(' ')[0]}` : ''}?
              </h3>
              <p className="mt-1.5 text-sm text-[#73695F]">
                Order naturally with your diet, allergens, spice, ETA, and budget. Genie prepares
                your cart via MCP and always waits for your confirmation.
              </p>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {SUGGESTED_PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => sendMessage(p)}
                    className="rounded-2xl border border-[#EAE2D8] bg-white px-4 py-3 text-xs font-medium text-[#3D352E] hover:border-[#E85D04] hover:bg-[#FFF9F2] transition-all shadow-sm"
                  >
                    “{p}”
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] lg:max-w-[75%] rounded-2xl px-4 py-3 text-sm ${
                  msg.role === 'user'
                    ? 'bg-[#E85D04] text-white rounded-br-md shadow-sm'
                    : 'bg-white border border-[#EDE7DF] text-[#3A322B] rounded-bl-md shadow-card'
                }`}
              >
                {msg.role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0 && (
                  <ToolTraceBox traces={msg.toolCalls} />
                )}
                <div className="space-y-1">
                  {msg.role === 'assistant' ? renderSimpleMarkdown(msg.content) : msg.content}
                </div>
                {msg.role === 'assistant' && msg.engine && (
                  <div className="mt-2 pt-1.5 border-t border-[#F4EFE8] text-[10px] text-[#A3988C]">
                    Engine: {msg.engine === 'gemini' ? 'Gemini + MCP' : 'MCP Tool Planner'}
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Live Streaming Bubble */}
          {streaming && (
            <div className="flex justify-start">
              <div className="max-w-[85%] lg:max-w-[75%] rounded-2xl rounded-bl-md bg-white border border-[#EDE7DF] px-4 py-3 shadow-card text-sm text-[#3A322B]">
                {activeTraces.length > 0 && <ToolTraceBox traces={activeTraces} />}
                {streamingText ? (
                  <div className="space-y-1">{renderSimpleMarkdown(streamingText)}</div>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-[#73695F]">
                    <div className="flex gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#E85D04] typing-dot" />
                      <span className="h-1.5 w-1.5 rounded-full bg-[#E85D04] typing-dot" />
                      <span className="h-1.5 w-1.5 rounded-full bg-[#E85D04] typing-dot" />
                    </div>
                    <span>{statusText || 'Thinking…'}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="mx-auto max-w-lg flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-4 bg-white border-t border-[#EDE7DF]"
        >
          <div className="mx-auto max-w-3xl flex items-center gap-2.5 rounded-2xl border border-[#DFD6CB] bg-[#FAF8F5] px-4 py-2 focus-within:border-[#E85D04] focus-within:ring-2 focus-within:ring-[#E85D04]/20 transition-all">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={streaming}
              placeholder={
                user
                  ? 'Ask Genie: "Spicy veg under ₹300 in 30 mins" or "Yes" to confirm…'
                  : 'Sign in to start ordering with Genie…'
              }
              className="flex-1 bg-transparent text-sm text-[#1F1B18] placeholder:text-[#9A8F84] focus:outline-none"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E85D04] text-white hover:bg-[#C2410C] transition-colors disabled:opacity-40"
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-1.5 text-center text-[10px] text-[#A3988C]">
            Genie executes real MCP tools and never places an order without your explicit confirmation.
          </div>
        </form>
      </div>
    </div>
  );
};
