import React, { useState } from 'react';
import { Check, MapPin, Plus, Trash2 } from 'lucide-react';
import type { Address, Diet, PreferenceMemory, User } from '../types';
import { api } from '../services/api';

interface ProfilePageProps {
  user: User | null;
  addresses: Address[];
  memory: PreferenceMemory | null;
  onUserUpdated: (user: User) => void;
  onAddressesChanged: () => void;
  onRequireAuth: () => void;
}

const ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'];
const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'];
const DIETS: Diet[] = ['veg', 'jain', 'eggetarian', 'nonveg'];

export const ProfilePage: React.FC<ProfilePageProps> = ({
  user,
  addresses,
  memory,
  onUserUpdated,
  onAddressesChanged,
  onRequireAuth,
}) => {
  const [name, setName] = useState(user?.name || '');
  const [diet, setDiet] = useState<Diet>(user?.diet || 'veg');
  const [city, setCity] = useState(user?.city || 'Bengaluru');
  const [budget, setBudget] = useState(user?.budget || 500);
  const [allergens, setAllergens] = useState<string[]>(user?.allergens || []);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newLabel, setNewLabel] = useState('Work');
  const [newLine, setNewLine] = useState('');
  const [newCity, setNewCity] = useState(user?.city || 'Bengaluru');

  if (!user) {
    return (
      <div className="p-8 text-center max-w-md mx-auto mt-16">
        <h2 className="font-display text-xl font-bold text-[#1F1B18]">Profile & Dietary Rules</h2>
        <p className="mt-1 text-xs text-[#8C8177]">Sign in to manage your diet, allergens, and addresses.</p>
        <button
          onClick={onRequireAuth}
          className="mt-5 rounded-xl bg-[#E85D04] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#C2410C]"
        >
          Sign In
        </button>
      </div>
    );
  }

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    try {
      const res = await api.updateProfile({ name, diet, city, budget, allergens });
      onUserUpdated(res.user);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLine.trim()) return;
    await api.addAddress({ label: newLabel, line1: newLine, city: newCity, isDefault: true });
    setNewLine('');
    onAddressesChanged();
  };

  return (
    <div className="p-5 sm:p-7 space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#1F1B18]">Profile & Safety Rules</h1>
        <p className="text-xs text-[#8C8177]">
          Changes apply immediately to both REST API, Genie AI, and MCP server validations.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-white border border-[#EFE9E1] p-6 shadow-card space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-[#5C534A]">Full Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5DDD3] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[#5C534A]">Email</label>
            <input
              disabled
              value={user.email}
              className="mt-1 w-full rounded-xl border border-[#EFE9E1] bg-[#FAF8F5] px-3 py-2 text-sm text-[#8C8177]"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[#5C534A]">Diet Preference</label>
            <select
              value={diet}
              onChange={(e) => setDiet(e.target.value as Diet)}
              className="mt-1 w-full rounded-xl border border-[#E5DDD3] bg-white px-3 py-2 text-sm"
            >
              {DIETS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-[#5C534A]">Primary City</label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5DDD3] bg-white px-3 py-2 text-sm"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-[#5C534A]">Default Budget (₹)</label>
            <input
              type="number"
              min={50}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-[#E5DDD3] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-[#5C534A]">Blocked Allergens</label>
          <div className="mt-2 flex flex-wrap gap-2">
            {ALLERGENS.map((a) => (
              <button
                type="button"
                key={a}
                onClick={() => toggleAllergen(a)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors ${
                  allergens.includes(a)
                    ? 'bg-red-50 border-red-300 text-red-700'
                    : 'bg-[#FAF8F5] border-[#E5DDD3] text-[#5C534A] hover:bg-[#F3EFEA]'
                }`}
              >
                {allergens.includes(a) ? `✕ No ${a}` : a}
              </button>
            ))}
          </div>
        </div>

        {error && <div className="text-xs text-red-600">{error}</div>}

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            className="rounded-xl bg-[#E85D04] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#C2410C]"
          >
            Save Preferences
          </button>
          {saved && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <Check className="h-4 w-4" /> Saved
            </span>
          )}
        </div>
      </form>

      {/* Preference Memory */}
      {memory && memory.total_past_orders > 0 && (
        <div className="rounded-2xl bg-white border border-[#EFE9E1] p-6 shadow-card">
          <h2 className="font-display text-base font-bold text-[#1F1B18]">Genie Preference Memory</h2>
          <p className="text-xs text-[#8C8177] mt-0.5">
            Learned automatically from your {memory.total_past_orders} past orders (avg ₹{memory.average_order_value}).
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {memory.favorite_dishes.map((d) => (
              <span
                key={d.name}
                className="rounded-full bg-[#FFF3E8] px-3 py-1 text-xs font-medium text-[#C2410C]"
              >
                {d.name} ({d.count}×)
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Addresses */}
      <div className="rounded-2xl bg-white border border-[#EFE9E1] p-6 shadow-card space-y-4">
        <h2 className="font-display text-base font-bold text-[#1F1B18]">Saved Addresses</h2>
        <div className="space-y-2">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className="flex items-center justify-between rounded-xl border border-[#EFE9E1] bg-[#FAF8F5] px-4 py-3 text-xs"
            >
              <div className="flex items-center gap-2.5">
                <MapPin className="h-4 w-4 text-[#E85D04]" />
                <div>
                  <div className="font-bold text-[#1F1B18]">
                    {addr.label}{' '}
                    {addr.isDefault && (
                      <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-700">
                        Default
                      </span>
                    )}
                  </div>
                  <div className="text-[#73695F]">
                    {addr.line1}, {addr.city}
                  </div>
                </div>
              </div>
              <button
                onClick={async () => {
                  await api.deleteAddress(addr.id);
                  onAddressesChanged();
                }}
                className="text-[#A3988C] hover:text-red-500"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddAddress} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-2">
          <input
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Label (Home/Work)"
            className="rounded-xl border border-[#E5DDD3] px-3 py-2 text-xs"
          />
          <input
            value={newLine}
            onChange={(e) => setNewLine(e.target.value)}
            placeholder="Street address"
            className="sm:col-span-2 rounded-xl border border-[#E5DDD3] px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#1F1B18] px-3 py-2 text-xs font-semibold text-white hover:bg-[#3A332E]"
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </form>
      </div>
    </div>
  );
};
