import React, { useState } from 'react';
import { UtensilsCrossed, X } from 'lucide-react';
import { api, setStoredToken } from '../services/api';
import type { Diet, User } from '../types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (user: User, token: string) => void;
}

const ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'];
const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'];
const DIETS: Diet[] = ['veg', 'jain', 'eggetarian', 'nonveg'];

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('arjun@twiggy.app');
  const [password, setPassword] = useState('Demo@1234');
  const [name, setName] = useState('');
  const [diet, setDiet] = useState<Diet>('veg');
  const [city, setCity] = useState('Bengaluru');
  const [budget, setBudget] = useState(500);
  const [allergens, setAllergens] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (mode === 'login') {
        const res = await api.login(email, password);
        setStoredToken(res.token);
        onSuccess(res.user, res.token);
      } else {
        const res = await api.register({ email, name, password, diet, city, budget, allergens });
        setStoredToken(res.token);
        onSuccess(res.user, res.token);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (demoEmail: string) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword('Demo@1234');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-[#EFE9E1]">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E85D04] text-white">
              <UtensilsCrossed className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#1F1B18]">
                {mode === 'login' ? 'Welcome back' : 'Create your Twiggy account'}
              </h2>
              <p className="text-xs text-[#8C8177]">Personalized dietary guardrails & MCP cart</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-[#8C8177] hover:bg-[#F3EFEA]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F3EFEA] p-1 mb-4">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`rounded-lg py-1.5 text-xs font-semibold transition-all ${
              mode === 'login' ? 'bg-white text-[#1F1B18] shadow-sm' : 'text-[#73695F]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`rounded-lg py-1.5 text-xs font-semibold transition-all ${
              mode === 'register' ? 'bg-white text-[#1F1B18] shadow-sm' : 'text-[#73695F]'
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'register' && (
            <div>
              <label className="text-xs font-medium text-[#5C534A]">Full Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="mt-1 w-full rounded-xl border border-[#E5DDD3] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#E85D04]/30 focus:border-[#E85D04]"
              />
            </div>
          )}

          <div>
            <label className="text-xs font-medium text-[#5C534A]">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5DDD3] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#E85D04]/30 focus:border-[#E85D04]"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-[#5C534A]">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5DDD3] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#E85D04]/30 focus:border-[#E85D04]"
            />
          </div>

          {mode === 'register' && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-medium text-[#5C534A]">Diet</label>
                  <select
                    value={diet}
                    onChange={(e) => setDiet(e.target.value as Diet)}
                    className="mt-1 w-full rounded-xl border border-[#E5DDD3] px-2.5 py-2 text-sm bg-white"
                  >
                    {DIETS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-[#5C534A]">City</label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5DDD3] px-2.5 py-2 text-sm bg-white"
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-[#5C534A]">Default Budget (₹)</label>
                <input
                  type="number"
                  min={50}
                  value={budget}
                  onChange={(e) => setBudget(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#E5DDD3] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-[#5C534A]">Allergens to block</label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {ALLERGENS.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => toggleAllergen(a)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors ${
                        allergens.includes(a)
                          ? 'bg-red-50 border-red-300 text-red-700'
                          : 'bg-[#FAF8F5] border-[#E5DDD3] text-[#5C534A]'
                      }`}
                    >
                      {a}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#E85D04] py-2.5 text-sm font-semibold text-white hover:bg-[#C2410C] transition-colors shadow-sm disabled:opacity-60"
          >
            {loading ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        {mode === 'login' && (
          <div className="mt-4 pt-3 border-t border-[#F2ECE4]">
            <div className="text-[11px] font-medium text-[#8C8177] mb-2">
              Quick demo accounts (password: <code className="font-mono">Demo@1234</code>):
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => fillDemo('arjun@twiggy.app')}
                className="rounded-lg bg-[#FFF3E8] px-2.5 py-1 text-[11px] font-medium text-[#C2410C] hover:bg-[#FFE5CE]"
              >
                Arjun (Veg, no peanut, BLR)
              </button>
              <button
                type="button"
                onClick={() => fillDemo('priya@twiggy.app')}
                className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
              >
                Priya (Jain, BOM)
              </button>
              <button
                type="button"
                onClick={() => fillDemo('rohan@twiggy.app')}
                className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-100"
              >
                Rohan (Nonveg, no shellfish, HYD)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
