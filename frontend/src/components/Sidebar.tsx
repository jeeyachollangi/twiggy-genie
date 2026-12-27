import React from 'react';
import {
  Compass,
  Home,
  LogOut,
  Package,
  Settings,
  Sparkles,
  User as UserIcon,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import type { AppPage, User } from '../types';

interface SidebarProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  user: User | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  activeOrderCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: AppPage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'discover', label: 'Discover Restaurants', icon: Compass },
  { id: 'genie', label: 'Genie AI Assistant', icon: Sparkles },
  { id: 'orders', label: 'My Orders', icon: Package },
  { id: 'profile', label: 'Profile', icon: UserIcon },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  user,
  onOpenAuth,
  onLogout,
  activeOrderCount,
  mobileOpen,
  onCloseMobile,
}) => {
  const handleSelect = (id: AppPage) => {
    onNavigate(id);
    onCloseMobile();
  };

  const content = (
    <div className="flex h-full flex-col bg-white border-r border-[#EDE7DF]">
      {/* Brand Logo */}
      <div className="flex items-center justify-between px-5 py-5 border-b border-[#F2ECE4]">
        <button
          onClick={() => handleSelect('home')}
          className="flex items-center gap-3 text-left group"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F97316] to-[#E85D04] text-white shadow-sm group-hover:scale-105 transition-transform">
            <UtensilsCrossed className="h-5 w-5" />
          </div>
          <div>
            <div className="font-display text-lg font-extrabold tracking-tight text-[#1F1B18] leading-none">
              Twiggy<span className="text-[#E85D04]">.</span>
            </div>
            <div className="text-[11px] font-medium text-[#8C8177] mt-0.5 flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-[#E85D04]" /> Genie AI
            </div>
          </div>
        </button>
        <button
          onClick={onCloseMobile}
          className="lg:hidden rounded-lg p-1.5 text-[#8C8177] hover:bg-[#F3EFEA]"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activePage === id;
          return (
            <button
              key={id}
              onClick={() => handleSelect(id)}
              className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                isActive
                  ? 'bg-[#FFF3E8] text-[#C2410C] shadow-sm'
                  : 'text-[#5C534A] hover:bg-[#F7F3EE] hover:text-[#1F1B18]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className={`h-4 w-4 ${isActive ? 'text-[#E85D04]' : 'text-[#8C8177]'}`} />
                {label}
              </span>
              {id === 'orders' && activeOrderCount > 0 && (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#E85D04] px-1.5 text-[11px] font-semibold text-white">
                  {activeOrderCount}
                </span>
              )}
              {id === 'genie' && !isActive && (
                <span className="rounded-full bg-[#FFF3E8] px-2 py-0.5 text-[10px] font-semibold text-[#C2410C]">
                  MCP
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* User Footer */}
      <div className="p-3.5 border-t border-[#F2ECE4]">
        {user ? (
          <div className="rounded-2xl bg-[#FAF8F5] p-3 border border-[#EFE9E1]">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E85D04]/15 text-[#C2410C] font-bold text-sm">
                {user.name.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-[#1F1B18]">{user.name}</div>
                <div className="truncate text-[11px] text-[#8C8177]">
                  {user.city} · <span className="uppercase font-semibold">{user.diet}</span>
                </div>
              </div>
            </div>
            {user.allergens.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {user.allergens.map((a) => (
                  <span
                    key={a}
                    className="rounded-md bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700 border border-red-100"
                  >
                    No {a}
                  </span>
                ))}
              </div>
            )}
            <button
              onClick={onLogout}
              className="mt-2.5 w-full flex items-center justify-center gap-1.5 rounded-lg border border-[#E5DDD3] bg-white py-1.5 text-xs font-medium text-[#5C534A] hover:bg-[#F3EFEA] transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          </div>
        ) : (
          <button
            onClick={onOpenAuth}
            className="w-full rounded-xl bg-[#E85D04] py-2.5 text-sm font-semibold text-white hover:bg-[#C2410C] transition-colors shadow-sm"
          >
            Sign In / Register
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-full">{content}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={onCloseMobile} />
          <div className="relative z-10 w-64 h-full shadow-2xl">{content}</div>
        </div>
      )}
    </>
  );
};
