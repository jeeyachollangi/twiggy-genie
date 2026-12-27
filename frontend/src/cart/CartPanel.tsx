import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  ShieldAlert,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import type { CartData, OrderPreview } from '../types';

interface CartPanelProps {
  cart: CartData | null;
  preview: OrderPreview | null;
  isAuthenticated: boolean;
  onUpdateQty: (dishId: string, qty: number) => Promise<void>;
  onRemove: (dishId: string) => Promise<void>;
  onClear: () => Promise<void>;
  onPreview: () => Promise<void>;
  onConfirmOrder: (confirmationId: string, highValueConfirmed: boolean) => Promise<void>;
  onRequireAuth: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const CartPanel: React.FC<CartPanelProps> = ({
  cart,
  preview,
  isAuthenticated,
  onUpdateQty,
  onRemove,
  onClear,
  onPreview,
  onConfirmOrder,
  onRequireAuth,
  mobileOpen,
  onCloseMobile,
}) => {
  const [busy, setBusy] = useState(false);
  const [highValueAck, setHighValueAck] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePreview = async () => {
    setBusy(true);
    setError(null);
    try {
      await onPreview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirmOrder(preview.confirmation_id, highValueAck);
      setHighValueAck(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order failed');
    } finally {
      setBusy(false);
    }
  };

  const body = (
    <div className="flex h-full flex-col bg-white border-l border-[#EDE7DF]">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#F2ECE4]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFF3E8] text-[#E85D04]">
            <ShoppingBag className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-[#1F1B18]">Live Cart</h3>
            <p className="text-[11px] text-[#8C8177]">
              {cart?.item_count ? `${cart.item_count} item(s)` : 'Empty'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {cart && cart.items.length > 0 && (
            <button
              onClick={() => onClear()}
              className="rounded-lg p-1.5 text-[#8C8177] hover:bg-red-50 hover:text-red-600 transition-colors"
              title="Clear cart"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          {onCloseMobile && (
            <button
              onClick={onCloseMobile}
              className="xl:hidden rounded-lg p-1.5 text-[#8C8177] hover:bg-[#F3EFEA]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-5 py-4 scrollbar-thin">
        {!isAuthenticated ? (
          <div className="py-12 text-center">
            <ShoppingBag className="mx-auto h-10 w-10 text-[#D8CFC4]" />
            <p className="mt-3 text-sm font-semibold text-[#1F1B18]">Sign in to use your cart</p>
            <p className="mt-1 text-xs text-[#8C8177]">
              Every cart is strictly isolated to its authenticated user.
            </p>
            <button
              onClick={onRequireAuth}
              className="mt-4 rounded-xl bg-[#E85D04] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C2410C]"
            >
              Sign In
            </button>
          </div>
        ) : !cart || cart.items.length === 0 ? (
          <div className="py-14 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FAF8F5] border border-[#EFE9E1]">
              <ShoppingBag className="h-6 w-6 text-[#C5BBB0]" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#1F1B18]">Your cart is empty</p>
            <p className="mt-1 text-xs text-[#8C8177] px-4">
              Ask Genie to build a safe meal or pick dishes from Discover Restaurants.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Restaurant info */}
            {cart.restaurant && (
              <div className="rounded-xl bg-[#FAF8F5] p-3 border border-[#EFE9E1]">
                <div className="text-xs font-bold text-[#1F1B18]">{cart.restaurant.name}</div>
                <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#8C8177]">
                  <span>{cart.restaurant.cuisine}</span>
                  <span>·</span>
                  <span>{cart.restaurant.city}</span>
                </div>
              </div>
            )}

            {/* Items */}
            <div className="space-y-2.5">
              {cart.items.map((item) => (
                <div
                  key={item.dish_id}
                  className="rounded-xl border border-[#EFE9E1] bg-white p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-block h-2.5 w-2.5 rounded-sm ${
                            item.veg_type === 'veg'
                              ? 'bg-emerald-500'
                              : item.veg_type === 'egg'
                              ? 'bg-amber-400'
                              : 'bg-red-500'
                          }`}
                        />
                        <span className="truncate text-xs font-semibold text-[#1F1B18]">
                          {item.dish_name}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#8C8177]">
                        ₹{item.unit_price} each · Spice {item.spice_level}/5
                      </div>
                    </div>
                    <button
                      onClick={() => onRemove(item.dish_id)}
                      className="text-[#B8AEA2] hover:text-red-500"
                      title="Remove item"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between">
                    <div className="inline-flex items-center rounded-lg border border-[#E5DDD3] bg-[#FAF8F5]">
                      <button
                        onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                        className="p-1.5 text-[#5C534A] hover:text-[#1F1B18]"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="px-2.5 text-xs font-bold text-[#1F1B18]">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                        className="p-1.5 text-[#5C534A] hover:text-[#1F1B18]"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="text-xs font-bold text-[#1F1B18]">₹{item.line_total}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Warnings */}
            {cart.exceeds_budget && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Total ₹{cart.total} exceeds your default budget of ₹{cart.budget}.
                </span>
              </div>
            )}

            {cart.requires_high_value_confirmation && (
              <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-[11px] text-red-800">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Order exceeds <strong>₹{cart.high_value_threshold}</strong>. Extra explicit
                  confirmation is required before placing.
                </span>
              </div>
            )}

            {/* Preview Confirmation Status */}
            {preview && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" />
                  Order Preview Ready
                </div>
                <div className="text-[11px] text-emerald-700 font-mono break-all">
                  ID: {preview.confirmation_id}
                </div>
                <div className="text-[10px] text-emerald-700">
                  Expires at{' '}
                  {new Date(preview.expires_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
                {preview.requires_high_value_confirmation && (
                  <label className="mt-2 flex items-start gap-2 pt-2 border-t border-emerald-200 text-[11px] font-medium text-emerald-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={highValueAck}
                      onChange={(e) => setHighValueAck(e.target.checked)}
                      className="mt-0.5 accent-[#E85D04]"
                    />
                    I explicitly confirm placing this high-value order (₹{preview.total_price}).
                  </label>
                )}
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 text-[11px] text-red-700">
                {error}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Totals & Actions */}
      {isAuthenticated && cart && cart.items.length > 0 && (
        <div className="p-5 border-t border-[#F2ECE4] bg-[#FAF8F5] space-y-3">
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-[#5C534A]">
              <span>Subtotal</span>
              <span>₹{cart.subtotal}</span>
            </div>
            <div className="flex justify-between text-[#5C534A]">
              <span>Delivery Fee</span>
              <span>{cart.delivery_fee === 0 ? 'FREE' : `₹${cart.delivery_fee}`}</span>
            </div>
            <div className="flex justify-between items-center text-[#5C534A]">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3 text-[#E85D04]" /> Est. Delivery
              </span>
              <span className="font-medium text-[#1F1B18]">
                {cart.estimated_eta_minutes} min
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#E5DDD3] text-sm font-bold text-[#1F1B18]">
              <span>Total</span>
              <span>₹{cart.total}</span>
            </div>
          </div>

          {!preview ? (
            <button
              onClick={handlePreview}
              disabled={busy}
              className="w-full rounded-xl bg-[#1F1B18] py-2.5 text-xs font-semibold text-white hover:bg-[#3A332E] transition-colors disabled:opacity-60"
            >
              {busy ? 'Validating…' : 'Generate Order Preview'}
            </button>
          ) : (
            <button
              onClick={handleConfirm}
              disabled={busy || (preview.requires_high_value_confirmation && !highValueAck)}
              className="w-full rounded-xl bg-[#E85D04] py-2.5 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {busy ? 'Placing Order…' : `Confirm & Place Order · ₹${preview.total_price}`}
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside className="hidden xl:block w-80 shrink-0 h-full">{body}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 xl:hidden flex justify-end">
          <div className="fixed inset-0 bg-black/40" onClick={onCloseMobile} />
          <div className="relative z-10 w-80 max-w-[90vw] h-full shadow-2xl">{body}</div>
        </div>
      )}
    </>
  );
};
