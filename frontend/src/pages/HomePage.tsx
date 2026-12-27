import React from 'react';
import { ArrowRight, ShieldCheck, Sparkles, Utensils, Zap } from 'lucide-react';
import type { AppPage, Restaurant, User } from '../types';
import { RestaurantCard } from '../components/RestaurantCard';

interface HomePageProps {
  user: User | null;
  restaurants: Restaurant[];
  onNavigate: (page: AppPage) => void;
  onAskGenie: (prompt: string) => void;
  onSelectRestaurant: (restaurant: Restaurant) => void;
}

const QUICK_PROMPTS = [
  'Spicy veg under ₹300 in 30 minutes, no peanuts',
  'Light Jain lunch',
  'Chicken biryani for two',
  'A dessert under ₹150',
];

export const HomePage: React.FC<HomePageProps> = ({
  user,
  restaurants,
  onNavigate,
  onAskGenie,
  onSelectRestaurant,
}) => {
  return (
    <div className="p-5 sm:p-7 space-y-7 max-w-6xl mx-auto">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1F1B18] via-[#2D251F] to-[#4A2511] p-7 sm:p-9 text-white shadow-elevated">
        <div className="absolute -right-12 -top-12 h-56 w-56 rounded-full bg-[#E85D04]/30 blur-3xl" />
        <div className="relative z-10 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs font-semibold text-amber-200">
            <Sparkles className="h-3.5 w-3.5" /> MCP-Powered AI Food Ordering
          </span>
          <h1 className="mt-4 font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            {user ? `Hungry, ${user.name.split(' ')[0]}?` : 'Order food at the speed of thought.'}
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-neutral-300 leading-relaxed">
            Tell Genie your cravings, diet, allergens, budget, and ETA across 6 Indian cities
            (120 restaurants, 3,000 dishes). Guardrails enforced in real backend code — always
            confirming before placing orders.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              onClick={() => onNavigate('genie')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#E85D04] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#F97316] transition-all shadow-lg"
            >
              <Sparkles className="h-4 w-4" /> Chat with Genie
            </button>
            <button
              onClick={() => onNavigate('discover')}
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 px-5 py-2.5 text-sm font-semibold text-white border border-white/15 transition-all"
            >
              Explore Restaurants <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Quick Prompts */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-lg font-bold text-[#1F1B18]">Try asking Genie</h2>
          <button
            onClick={() => onNavigate('genie')}
            className="text-xs font-semibold text-[#E85D04] hover:underline"
          >
            Open Assistant →
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              onClick={() => onAskGenie(prompt)}
              className="group text-left rounded-2xl bg-white border border-[#EFE9E1] p-4 shadow-card hover:border-[#E85D04] hover:bg-[#FFF9F2] transition-all"
            >
              <Sparkles className="h-4 w-4 text-[#E85D04] mb-2" />
              <p className="text-xs font-semibold text-[#1F1B18] leading-snug">“{prompt}”</p>
            </button>
          ))}
        </div>
      </section>

      {/* Platform Highlights */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-[#EFE9E1] p-5 shadow-card">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 mb-3">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h3 className="font-display text-sm font-bold text-[#1F1B18]">Hard Backend Guardrails</h3>
          <p className="mt-1 text-xs text-[#73695F]">
            Allergen blocking, diet compliance (veg, jain, eggetarian, nonveg), closed-restaurant
            rejection, and prompt-injection defense enforced in code.
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#EFE9E1] p-5 shadow-card">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF3E8] text-[#E85D04] mb-3">
            <Zap className="h-5 w-5" />
          </div>
          <h3 className="font-display text-sm font-bold text-[#1F1B18]">8 Standard MCP Tools</h3>
          <p className="mt-1 text-xs text-[#73695F]">
            Remote Streamable HTTP server at <code>/mcp</code> with Bearer auth — usable by Genie,
            MCP Inspector, Claude Desktop, and Cursor.
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#EFE9E1] p-5 shadow-card">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700 mb-3">
            <Utensils className="h-5 w-5" />
          </div>
          <h3 className="font-display text-sm font-bold text-[#1F1B18]">Expiring Order Tokens</h3>
          <p className="mt-1 text-xs text-[#73695F]">
            Orders cannot be placed without a valid, unexpired, cart-hashed confirmation ID, plus
            extra approval above ₹2,000.
          </p>
        </div>
      </section>

      {/* Featured Restaurants */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1F1B18]">
              Top Picks {user ? `in ${user.city}` : 'Across India'}
            </h2>
            <p className="text-xs text-[#8C8177]">Live ETA calculated from prep time + distance</p>
          </div>
          <button
            onClick={() => onNavigate('discover')}
            className="text-xs font-semibold text-[#E85D04] hover:underline"
          >
            View All →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {restaurants.slice(0, 6).map((r) => (
            <RestaurantCard key={r.id} restaurant={r} onSelect={onSelectRestaurant} />
          ))}
        </div>
      </section>
    </div>
  );
};
