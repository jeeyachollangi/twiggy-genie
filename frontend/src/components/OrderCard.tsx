import React from 'react';
import { CheckCircle2, Clock, MapPin, XCircle } from 'lucide-react';
import type { Order, OrderStatus } from '../types';

interface OrderCardProps {
  order: Order;
  onCancel?: (orderId: string) => void;
  cancelling?: boolean;
}

const STEPS: OrderStatus[] = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

const STEP_LABELS: Record<OrderStatus, string> = {
  PLACED: 'Placed',
  ACCEPTED: 'Accepted',
  PREPARING: 'Preparing',
  OUT_FOR_DELIVERY: 'On the way',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export const OrderCard: React.FC<OrderCardProps> = ({ order, onCancel, cancelling }) => {
  const activeIdx = STEPS.indexOf(order.status);
  const canCancel = order.status === 'PLACED' || order.status === 'ACCEPTED';

  return (
    <div className="rounded-2xl bg-white border border-[#EFE9E1] p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#F4EFE8]">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-[#E85D04] bg-[#FFF3E8] px-2 py-0.5 rounded-md">
              {order.order_number}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                order.status === 'CANCELLED'
                  ? 'bg-red-100 text-red-700'
                  : order.status === 'DELIVERED'
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {STEP_LABELS[order.status]}
            </span>
          </div>
          <h3 className="mt-1.5 font-display text-base font-bold text-[#1F1B18]">
            {order.restaurant_name}
          </h3>
          <div className="mt-0.5 flex items-center gap-3 text-xs text-[#8C8177]">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" /> {order.delivery_address}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" /> ETA {order.estimated_eta_minutes} min
            </span>
          </div>
        </div>

        <div className="text-right">
          <div className="font-display text-lg font-extrabold text-[#1F1B18]">₹{order.total}</div>
          <div className="text-[11px] text-[#8C8177]">
            {new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </div>
        </div>
      </div>

      {/* Lifecycle Progress */}
      {order.status !== 'CANCELLED' ? (
        <div className="py-4">
          <div className="grid grid-cols-5 gap-1.5">
            {STEPS.map((step, idx) => {
              const reached = idx <= activeIdx;
              return (
                <div key={step} className="flex flex-col items-center text-center">
                  <div
                    className={`h-2 w-full rounded-full transition-all duration-500 ${
                      reached ? 'bg-[#E85D04]' : 'bg-[#EDE7DF]'
                    }`}
                  />
                  <span
                    className={`mt-1.5 text-[10px] font-semibold ${
                      reached ? 'text-[#C2410C]' : 'text-[#A3988C]'
                    }`}
                  >
                    {STEP_LABELS[step]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="my-3 flex items-center gap-2 rounded-xl bg-red-50 border border-red-100 px-3 py-2 text-xs text-red-700">
          <XCircle className="h-4 w-4 shrink-0" />
          Cancelled{order.cancelled_reason ? `: ${order.cancelled_reason}` : ''}
        </div>
      )}

      {/* Items */}
      <div className="space-y-1 text-xs text-[#5C534A]">
        {order.items.map((item) => (
          <div key={item.dish_id} className="flex items-center justify-between">
            <span>
              <strong className="text-[#1F1B18]">{item.quantity}×</strong> {item.dish_name}
            </span>
            <span className="font-medium">₹{item.line_total}</span>
          </div>
        ))}
      </div>

      <div className="mt-4 pt-3 border-t border-[#F4EFE8] flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] text-[#8C8177]">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          Subtotal ₹{order.subtotal} + Delivery ₹{order.delivery_fee}
        </div>
        {canCancel && onCancel && (
          <button
            onClick={() => onCancel(order.order_number)}
            disabled={cancelling}
            className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
          >
            {cancelling ? 'Cancelling…' : 'Cancel Order'}
          </button>
        )}
      </div>
    </div>
  );
};
