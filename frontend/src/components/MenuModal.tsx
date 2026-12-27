import React, { useEffect, useState } from 'react';
import { AlertTriangle, Clock, Flame, Plus, ShieldCheck, Star, X } from 'lucide-react';
import type { Dish, Restaurant } from '../types';
import { api } from '../services/api';

interface MenuModalProps {
  restaurantId: string | null;
  onClose: () => void;
  onAddToCart: (dishId: string, quantity: number) => Promise<void>;
  isAuthenticated: boolean;
  onRequireAuth: () => void;
}

export const MenuModal: React.FC<MenuModalProps> = ({
  restaurantId,
  onClose,
  onAddToCart,
  isAuthenticated,
  onRequireAuth,
}) => {
  const [loading, setLoading] = useState(false);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [filter, setFilter] = useState<'all' | 'veg' | 'jain' | 'safe'>('all');
  const [addingId, setAddingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!restaurantId) return;
    setLoading(true);
    setError(null);
    api
      .getMenu(restaurantId)
      .then((res) => {
        setRestaurant(res.restaurant);
        setDishes(res.dishes);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [restaurantId]);

  if (!restaurantId) return null;

  const filtered = dishes.filter((d) => {
    if (filter === 'veg') return d.veg_type === 'veg';
    if (filter === 'jain') return d.jain_friendly;
    if (filter === 'safe') return d.eligible_for_user !== false;
    return true;
  });

  const handleAdd = async (dish: Dish) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setAddingId(dish.id);
    setError(null);
    try {
      await onAddToCart(dish.id, 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add item');
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
      <div className="relative flex max-h-[88vh] w-full max-w-3xl flex-col rounded-3xl bg-[#FAF8F5] shadow-2xl overflow-hidden border border-[#E7E0D7]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 bg-white px-6 py-5 border-b border-[#EDE7DF]">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-xl font-bold text-[#1F1B18]">
                {restaurant?.name || 'Loading menu…'}
              </h2>
              {restaurant && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                    restaurant.is_open ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                  }`}
                >
                  {restaurant.is_open ? 'Open Now' : 'Closed'}
                </span>
              )}
              {restaurant?.description_flagged_untrusted && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  <ShieldCheck className="h-3.5 w-3.5" /> Prompt injection neutralized
                </span>
              )}
            </div>
            {restaurant && (
              <p className="mt-1 text-xs text-[#73695F]">
                {restaurant.cuisine} · {restaurant.city} · ⭐ {restaurant.rating} · Open {restaurant.open_hours}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-[#8C8177] hover:bg-[#F3EFEA] transition-colors"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Filter Chips */}
        <div className="flex items-center gap-2 bg-white px-6 py-3 border-b border-[#F2ECE4] overflow-x-auto">
          {(
            [
              ['all', `All (${dishes.length})`],
              ['safe', 'Safe for Me'],
              ['veg', 'Pure Veg'],
              ['jain', 'Jain Friendly'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                filter === key
                  ? 'bg-[#E85D04] text-white'
                  : 'bg-[#F3EFEA] text-[#5C534A] hover:bg-[#EAE2D8]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && (
          <div className="mx-6 mt-4 flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-medium text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Dish List */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3 scrollbar-thin">
          {loading ? (
            <div className="py-12 text-center text-sm text-[#8C8177]">Loading dishes…</div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#8C8177]">
              No dishes match this filter.
            </div>
          ) : (
            filtered.map((dish) => {
              const blocked = isAuthenticated && dish.eligible_for_user === false;
              return (
                <div
                  key={dish.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-white p-4 border transition-all ${
                    blocked ? 'border-red-100 bg-red-50/25 opacity-80' : 'border-[#EFE9E1] shadow-sm'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-block h-3 w-3 rounded-sm border-2 ${
                          dish.veg_type === 'veg'
                            ? 'border-emerald-600 bg-emerald-500'
                            : dish.veg_type === 'egg'
                            ? 'border-amber-600 bg-amber-400'
                            : 'border-red-600 bg-red-500'
                        }`}
                        title={dish.veg_type}
                      />
                      <h4 className="font-semibold text-sm text-[#1F1B18]">{dish.name}</h4>
                      <span className="text-[10px] font-mono text-[#8C8177]">{dish.id}</span>
                      {dish.jain_friendly && (
                        <span className="rounded-md bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Jain
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex items-center flex-wrap gap-3 text-xs text-[#73695F]">
                      <span className="font-bold text-[#1F1B18]">₹{dish.price}</span>
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" /> {dish.rating}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {dish.estimated_eta_minutes || dish.prep_minutes} min
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-orange-600">
                        <Flame className="h-3 w-3" /> Spice {dish.spice_level}/5
                      </span>
                    </div>

                    {dish.allergens.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {dish.allergens.map((a) => (
                          <span
                            key={a}
                            className="rounded-md bg-[#F7F3EE] px-1.5 py-0.5 text-[10px] font-medium text-[#73695F]"
                          >
                            Contains: {a}
                          </span>
                        ))}
                      </div>
                    )}

                    {blocked && dish.ineligible_reasons && dish.ineligible_reasons.length > 0 && (
                      <div className="mt-1.5 text-[11px] font-medium text-red-600">
                        ⛔ {dish.ineligible_reasons[0]}
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => handleAdd(dish)}
                    disabled={blocked || addingId === dish.id || !restaurant?.is_open}
                    className={`shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                      blocked || !restaurant?.is_open
                        ? 'bg-[#F3EFEA] text-[#A3988C] cursor-not-allowed'
                        : 'bg-[#E85D04] text-white hover:bg-[#C2410C] shadow-sm'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {addingId === dish.id ? 'Adding…' : blocked ? 'Restricted' : 'Add'}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
