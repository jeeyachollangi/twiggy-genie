import React, { useEffect, useState } from 'react';
import { Menu, ShoppingBag, Sparkles, UtensilsCrossed } from 'lucide-react';
import type {
  Address,
  AppPage,
  CartData,
  Order,
  OrderPreview,
  PreferenceMemory,
  Restaurant,
  User,
} from './types';
import { api, getStoredToken, setStoredToken } from './services/api';
import { Sidebar } from './components/Sidebar';
import { CartPanel } from './cart/CartPanel';
import { AuthModal } from './components/AuthModal';
import { MenuModal } from './components/MenuModal';
import { GenieChat } from './chat/GenieChat';
import { HomePage } from './pages/HomePage';
import { DiscoverPage } from './pages/DiscoverPage';
import { OrdersPage } from './pages/OrdersPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const [page, setPage] = useState<AppPage>('home');
  const [user, setUser] = useState<User | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [memory, setMemory] = useState<PreferenceMemory | null>(null);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [cart, setCart] = useState<CartData | null>(null);
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [initialGeniePrompt, setInitialGeniePrompt] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadUserData = async () => {
    if (!getStoredToken()) return;
    try {
      const [meRes, cartRes, ordersRes] = await Promise.all([
        api.me(),
        api.getCart(),
        api.listOrders(),
      ]);
      setUser(meRes.user);
      setAddresses(meRes.addresses);
      setMemory(meRes.preference_memory);
      setCart(cartRes);
      setOrders(ordersRes.orders);
    } catch {
      setStoredToken(null);
      setUser(null);
    }
  };

  const refreshCart = async () => {
    if (!getStoredToken()) return;
    try {
      const c = await api.getCart();
      setCart(c);
    } catch {
      // ignore
    }
  };

  const refreshOrders = async () => {
    if (!getStoredToken()) return;
    try {
      const res = await api.listOrders();
      setOrders(res.orders);
    } catch {
      // ignore
    }
  };

  const loadFeaturedRestaurants = (city?: string) => {
    api
      .searchRestaurants({ location: city || undefined, limit: 12 })
      .then((res) => setRestaurants(res.restaurants))
      .catch(() => {});
  };

  useEffect(() => {
    loadUserData().then(() => loadFeaturedRestaurants());
  }, []);

  useEffect(() => {
    loadFeaturedRestaurants(user?.city);
  }, [user?.city]);

  const handleAuthSuccess = async (loggedInUser: User) => {
    setUser(loggedInUser);
    await loadUserData();
    showToast(`Welcome, ${loggedInUser.name}!`);
  };

  const handleLogout = () => {
    setStoredToken(null);
    setUser(null);
    setAddresses([]);
    setMemory(null);
    setCart(null);
    setPreview(null);
    setOrders([]);
    showToast('Signed out.');
  };

  const handleAddToCart = async (dishId: string, qty: number) => {
    const res = await api.addToCart(dishId, qty, true);
    setCart(res.cart);
    setPreview(null);
    showToast('Added to cart!');
  };

  const handleUpdateQty = async (dishId: string, qty: number) => {
    const updated = await api.updateCartItem(dishId, qty);
    setCart(updated);
    setPreview(null);
  };

  const handleRemoveItem = async (dishId: string) => {
    const updated = await api.removeCartItem(dishId);
    setCart(updated);
    setPreview(null);
  };

  const handleClearCart = async () => {
    const updated = await api.clearCart();
    setCart(updated);
    setPreview(null);
  };

  const handlePreviewOrder = async () => {
    const prev = await api.previewOrder();
    setPreview(prev);
    showToast('Order preview generated. Confirm to place!');
  };

  const handleConfirmOrder = async (confirmationId: string, highValueConfirmed: boolean) => {
    const placed = await api.placeOrder(confirmationId, highValueConfirmed);
    setPreview(null);
    setOrders((prev) => [placed, ...prev]);
    await refreshCart();
    showToast(`Order ${placed.order_number} placed!`);
    setPage('orders');
  };

  const handleAskGenie = (prompt: string) => {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    setInitialGeniePrompt(prompt);
    setPage('genie');
  };

  const handleUpdateOrder = (updated: Order) => {
    setOrders((prev) => {
      const exists = prev.some((o) => o.order_number === updated.order_number);
      if (exists) return prev.map((o) => (o.order_number === updated.order_number ? updated : o));
      return [updated, ...prev];
    });
  };

  const activeOrderCount = orders.filter(
    (o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED'
  ).length;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#FAF8F5]">
      {/* Left Sidebar */}
      <Sidebar
        activePage={page}
        onNavigate={setPage}
        user={user}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
        activeOrderCount={activeOrderCount}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      {/* Center Shell */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Mobile/Tablet Top Bar */}
        <header className="flex xl:hidden items-center justify-between px-4 py-3 bg-white border-b border-[#EDE7DF]">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden rounded-lg p-1.5 text-[#5C534A] hover:bg-[#F3EFEA]"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 font-display text-base font-extrabold text-[#1F1B18]">
              <UtensilsCrossed className="h-4 w-4 text-[#E85D04]" /> Twiggy Genie
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage('genie')}
              className="inline-flex items-center gap-1 rounded-xl bg-[#FFF3E8] px-3 py-1.5 text-xs font-semibold text-[#C2410C]"
            >
              <Sparkles className="h-3.5 w-3.5" /> Genie
            </button>
            <button
              onClick={() => setMobileCartOpen(true)}
              className="relative inline-flex items-center gap-1 rounded-xl bg-[#1F1B18] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>{cart?.item_count || 0}</span>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className={`flex-1 min-h-0 ${page === 'genie' ? 'overflow-hidden' : 'overflow-y-auto scrollbar-thin'}`}>
          {page === 'home' && (
            <HomePage
              user={user}
              restaurants={restaurants}
              onNavigate={setPage}
              onAskGenie={handleAskGenie}
              onSelectRestaurant={(r) => setSelectedRestaurantId(r.id)}
            />
          )}

          {page === 'discover' && (
            <DiscoverPage user={user} onSelectRestaurant={(r) => setSelectedRestaurantId(r.id)} />
          )}

          {page === 'genie' && (
            <GenieChat
              user={user}
              initialPrompt={initialGeniePrompt}
              onClearInitialPrompt={() => setInitialGeniePrompt(null)}
              onCartUpdated={refreshCart}
              onPreview={setPreview}
              onOrderPlaced={(o) => {
                handleUpdateOrder(o);
                showToast(`Order ${o.order_number} placed!`);
              }}
              onRequireAuth={() => setAuthOpen(true)}
            />
          )}

          {page === 'orders' && (
            <OrdersPage
              user={user}
              orders={orders}
              onRefresh={refreshOrders}
              onUpdateOrder={handleUpdateOrder}
              onRequireAuth={() => setAuthOpen(true)}
            />
          )}

          {page === 'profile' && (
            <ProfilePage
              user={user}
              addresses={addresses}
              memory={memory}
              onUserUpdated={(updated) => {
                setUser(updated);
                showToast('Profile updated!');
              }}
              onAddressesChanged={loadUserData}
              onRequireAuth={() => setAuthOpen(true)}
            />
          )}

          {page === 'settings' && (
            <SettingsPage user={user} onRequireAuth={() => setAuthOpen(true)} />
          )}
        </main>
      </div>

      {/* Right Live Cart Panel */}
      <CartPanel
        cart={cart}
        preview={preview}
        isAuthenticated={Boolean(user)}
        onUpdateQty={handleUpdateQty}
        onRemove={handleRemoveItem}
        onClear={handleClearCart}
        onPreview={handlePreviewOrder}
        onConfirmOrder={handleConfirmOrder}
        onRequireAuth={() => setAuthOpen(true)}
        mobileOpen={mobileCartOpen}
        onCloseMobile={() => setMobileCartOpen(false)}
      />

      {/* Modals */}
      <MenuModal
        restaurantId={selectedRestaurantId}
        onClose={() => setSelectedRestaurantId(null)}
        onAddToCart={handleAddToCart}
        isAuthenticated={Boolean(user)}
        onRequireAuth={() => {
          setSelectedRestaurantId(null);
          setAuthOpen(true);
        }}
      />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={handleAuthSuccess}
      />

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] rounded-full bg-[#1F1B18] px-5 py-2.5 text-xs font-semibold text-white shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
