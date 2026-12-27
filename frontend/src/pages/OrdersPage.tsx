import React, { useEffect, useState } from 'react';
import { Package, RefreshCw } from 'lucide-react';
import type { Order, User } from '../types';
import { api, subscribeOrderStream } from '../services/api';
import { OrderCard } from '../components/OrderCard';

interface OrdersPageProps {
  user: User | null;
  orders: Order[];
  onRefresh: () => void;
  onUpdateOrder: (order: Order) => void;
  onRequireAuth: () => void;
}

export const OrdersPage: React.FC<OrdersPageProps> = ({
  user,
  orders,
  onRefresh,
  onUpdateOrder,
  onRequireAuth,
}) => {
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Subscribe to SSE live updates for every active order
  useEffect(() => {
    if (!user) return;
    const unsubs = orders
      .filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED')
      .map((o) => subscribeOrderStream(o.order_number, onUpdateOrder));
    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [user?.id, orders.map((o) => `${o.order_number}:${o.status}`).join(',')]);

  const handleCancel = async (orderNumber: string) => {
    setCancellingId(orderNumber);
    setError(null);
    try {
      const updated = await api.cancelOrder(orderNumber, 'Cancelled by user from My Orders');
      onUpdateOrder(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel order');
    } finally {
      setCancellingId(null);
    }
  };

  if (!user) {
    return (
      <div className="p-8 text-center max-w-md mx-auto mt-16">
        <Package className="mx-auto h-12 w-12 text-[#D8CFC4]" />
        <h2 className="mt-4 font-display text-xl font-bold text-[#1F1B18]">Sign in to view orders</h2>
        <p className="mt-1 text-xs text-[#8C8177]">
          Track live order lifecycles via Server-Sent Events.
        </p>
        <button
          onClick={onRequireAuth}
          className="mt-5 rounded-xl bg-[#E85D04] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#C2410C]"
        >
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="p-5 sm:p-7 space-y-5 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1F1B18]">My Orders</h1>
          <p className="text-xs text-[#8C8177]">
            Live updates streamed via SSE · PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED
          </p>
        </div>
        <button
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5DDD3] bg-white px-3.5 py-2 text-xs font-semibold text-[#5C534A] hover:bg-[#F3EFEA]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      {orders.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#EFE9E1] p-12 text-center">
          <Package className="mx-auto h-10 w-10 text-[#D8CFC4]" />
          <p className="mt-3 text-sm font-semibold text-[#1F1B18]">No orders yet</p>
          <p className="mt-1 text-xs text-[#8C8177]">
            Ask Genie to prepare your first meal and confirm it from the cart panel.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              onCancel={handleCancel}
              cancelling={cancellingId === order.order_number}
            />
          ))}
        </div>
      )}
    </div>
  );
};
