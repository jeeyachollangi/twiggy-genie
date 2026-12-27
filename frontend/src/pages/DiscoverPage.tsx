import React, { useEffect, useState } from 'react';
import { Filter, Search } from 'lucide-react';
import type { Restaurant, User } from '../types';
import { api } from '../services/api';
import { RestaurantCard } from '../components/RestaurantCard';

interface DiscoverPageProps {
  user: User | null;
  onSelectRestaurant: (restaurant: Restaurant) => void;
}

const CITIES = ['', 'Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'];
const CUISINES = [
  '',
  'South Indian',
  'North Indian',
  'Biryani',
  'Chinese',
  'Street Food',
  'Healthy',
  'Desserts',
  'Seafood',
];

export const DiscoverPage: React.FC<DiscoverPageProps> = ({ user, onSelectRestaurant }) => {
  const [city, setCity] = useState(user?.city || '');
  const [cuisine, setCuisine] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [minRating, setMinRating] = useState('');
  const [maxEta, setMaxEta] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [query, setQuery] = useState('');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(false);

  const load = () => {
    setLoading(true);
    api
      .searchRestaurants({
        location: city || undefined,
        cuisine: cuisine || undefined,
        veg: vegOnly ? true : undefined,
        rating: minRating ? Number(minRating) : undefined,
        delivery_eta: maxEta ? Number(maxEta) : undefined,
        price: maxPrice ? Number(maxPrice) : undefined,
        q: query || undefined,
        limit: 120,
      })
      .then((res) => setRestaurants(res.restaurants))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [city, cuisine, vegOnly, minRating, maxEta, maxPrice]);

  return (
    <div className="p-5 sm:p-7 space-y-5 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1F1B18]">Discover Restaurants</h1>
          <p className="text-xs text-[#8C8177]">
            120 restaurants · 3,000 dishes across 6 Indian cities
          </p>
        </div>
        <span className="rounded-full bg-[#FFF3E8] px-3 py-1 text-xs font-semibold text-[#C2410C]">
          {restaurants.length} found
        </span>
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl bg-white border border-[#EFE9E1] p-4 shadow-card space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[#9A8F84] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="Search restaurant, cuisine, or dish…"
              className="w-full rounded-xl border border-[#E5DDD3] bg-[#FAF8F5] pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#E85D04]/25 focus:border-[#E85D04]"
            />
          </div>
          <button
            onClick={load}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E85D04] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C2410C]"
          >
            <Filter className="h-3.5 w-3.5" /> Apply
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="rounded-xl border border-[#E5DDD3] bg-white px-2.5 py-2"
          >
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c || 'All Cities'}
              </option>
            ))}
          </select>

          <select
            value={cuisine}
            onChange={(e) => setCuisine(e.target.value)}
            className="rounded-xl border border-[#E5DDD3] bg-white px-2.5 py-2"
          >
            {CUISINES.map((c) => (
              <option key={c} value={c}>
                {c || 'All Cuisines'}
              </option>
            ))}
          </select>

          <select
            value={minRating}
            onChange={(e) => setMinRating(e.target.value)}
            className="rounded-xl border border-[#E5DDD3] bg-white px-2.5 py-2"
          >
            <option value="">Any Rating</option>
            <option value="3.5">3.5+ ★</option>
            <option value="4.0">4.0+ ★</option>
            <option value="4.5">4.5+ ★</option>
          </select>

          <select
            value={maxEta}
            onChange={(e) => setMaxEta(e.target.value)}
            className="rounded-xl border border-[#E5DDD3] bg-white px-2.5 py-2"
          >
            <option value="">Any ETA</option>
            <option value="25">≤ 25 min</option>
            <option value="30">≤ 30 min</option>
            <option value="40">≤ 40 min</option>
          </select>

          <select
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="rounded-xl border border-[#E5DDD3] bg-white px-2.5 py-2"
          >
            <option value="">Any Price</option>
            <option value="200">Under ₹200</option>
            <option value="300">Under ₹300</option>
            <option value="500">Under ₹500</option>
          </select>

          <label className="flex items-center justify-center gap-2 rounded-xl border border-[#E5DDD3] px-2.5 py-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={vegOnly}
              onChange={(e) => setVegOnly(e.target.checked)}
              className="accent-emerald-600"
            />
            <span className="font-medium text-[#1F1B18]">Veg dishes</span>
          </label>
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="py-16 text-center text-sm text-[#8C8177]">Searching restaurants…</div>
      ) : restaurants.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#EFE9E1] p-12 text-center">
          <p className="text-sm font-semibold text-[#1F1B18]">No matching restaurants</p>
          <p className="mt-1 text-xs text-[#8C8177]">Try relaxing one of your filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {restaurants.map((r) => (
            <RestaurantCard key={r.id} restaurant={r} onSelect={onSelectRestaurant} />
          ))}
        </div>
      )}
    </div>
  );
};
