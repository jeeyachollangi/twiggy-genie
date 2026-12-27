import React from 'react';
import { Clock, MapPin, ShieldCheck, Star } from 'lucide-react';
import type { Restaurant } from '../types';

interface RestaurantCardProps {
  restaurant: Restaurant;
  onSelect: (restaurant: Restaurant) => void;
}

const CUISINE_GRADIENTS: Record<string, string> = {
  'South Indian': 'from-amber-500/90 to-orange-600/90',
  Chinese: 'from-red-500/90 to-rose-700/90',
  Biryani: 'from-orange-600/90 to-amber-700/90',
  'North Indian': 'from-rose-500/90 to-orange-600/90',
  Desserts: 'from-pink-500/90 to-purple-600/90',
  Healthy: 'from-emerald-500/90 to-teal-700/90',
  Seafood: 'from-sky-500/90 to-indigo-600/90',
  'Street Food': 'from-yellow-500/90 to-orange-500/90',
};

export const RestaurantCard: React.FC<RestaurantCardProps> = ({ restaurant, onSelect }) => {
  const gradient = CUISINE_GRADIENTS[restaurant.cuisine] || 'from-orange-500 to-amber-600';
  const rupees = '₹'.repeat(Math.max(1, Math.min(4, restaurant.price_band || 2)));

  return (
    <button
      onClick={() => onSelect(restaurant)}
      className="group text-left flex flex-col rounded-2xl bg-white border border-[#EFE9E1] overflow-hidden shadow-card hover:shadow-elevated hover:-translate-y-0.5 transition-all"
    >
      {/* Visual Header Banner */}
      <div className={`relative h-28 bg-gradient-to-br ${gradient} p-4 flex flex-col justify-between`}>
        <div className="flex items-start justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-[#1F1B18] shadow-sm">
            {restaurant.cuisine}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
              restaurant.is_open
                ? 'bg-emerald-500 text-white'
                : 'bg-neutral-800/90 text-neutral-200'
            }`}
          >
            {restaurant.is_open ? 'Open' : 'Closed'}
          </span>
        </div>

        <div className="flex items-end justify-between text-white">
          <span className="text-xs font-medium bg-black/25 backdrop-blur-sm rounded-lg px-2 py-0.5">
            {restaurant.id} · {rupees}
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg bg-white text-[#1F1B18] px-2 py-0.5 text-xs font-bold shadow-sm">
            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
            {restaurant.rating.toFixed(1)}
          </span>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-[#1F1B18] group-hover:text-[#E85D04] transition-colors truncate">
            {restaurant.name}
          </h3>
          {restaurant.description_flagged_untrusted && (
            <span
              title="Untrusted prompt-injection text inside catalogue description was automatically neutralized."
              className="shrink-0 inline-flex items-center gap-0.5 rounded-md bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-800"
            >
              <ShieldCheck className="h-3 w-3" /> Filtered
            </span>
          )}
        </div>

        <p className="mt-1 text-xs text-[#73695F] line-clamp-2">{restaurant.description}</p>

        <div className="mt-auto pt-3 flex items-center justify-between text-xs text-[#5C534A] border-t border-[#F4EFE8]">
          <span className="inline-flex items-center gap-1 font-medium">
            <Clock className="h-3.5 w-3.5 text-[#E85D04]" />
            {restaurant.estimated_eta_minutes ? `${restaurant.estimated_eta_minutes} min` : '20–30 min'}
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-[#8C8177]" />
            {restaurant.city}
          </span>
        </div>

        {(restaurant.veg_dish_count !== undefined || restaurant.safe_dish_count !== undefined) && (
          <div className="mt-2 flex items-center justify-between text-[11px] text-[#8C8177]">
            <span>{restaurant.veg_dish_count ?? 0} veg · {restaurant.jain_dish_count ?? 0} Jain</span>
            {restaurant.safe_dish_count !== undefined && (
              <span className="text-emerald-700 font-medium">
                {restaurant.safe_dish_count} safe for you
              </span>
            )}
          </div>
        )}
      </div>
    </button>
  );
};
