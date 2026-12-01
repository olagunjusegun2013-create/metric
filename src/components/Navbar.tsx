import { Menu, User, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export type PageView =
  | 'home'
  | 'search'
  | 'explore'
  | 'destination'
  | 'intelligence'
  | 'alerts'
  | 'dashboard'
  | 'admin';

interface NavbarProps {
  currentPage: PageView;
  onNavigate: (page: PageView) => void;
  onOpenAuth: (mode?: 'signin' | 'register') => void;
  unreadCount: number;
}

const NAV_ITEMS: Array<{ id: PageView; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'search', label: 'Search Flights' },
  { id: 'explore', label: 'Explore' },
  { id: 'intelligence', label: 'Price Intelligence' },
  { id: 'alerts', label: 'Price Alerts' },
];

export function Navbar({
  currentPage,
  onNavigate,
  onOpenAuth,
  unreadCount,
}: NavbarProps) {
  const { user, profile, isAdmin, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const handleSelectPage = (page: PageView) => {
    onNavigate(page);
    setMobileNavOpen(false);
    setMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#07101E]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Clean single-element wordmark */}
        <button
          type="button"
          onClick={() => handleSelectPage('home')}
          className="text-xl font-display font-extrabold tracking-tight text-[#0B192C] dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 rounded"
        >
          MyTrip
        </button>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const active = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectPage(item.id)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  active
                    ? 'text-[#0B192C] dark:text-white border-sky-600'
                    : 'text-slate-600 dark:text-slate-300 border-transparent hover:text-[#0B192C] dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action area */}
        <div className="flex items-center gap-3 shrink-0 relative">
          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <User className="w-4 h-4 text-sky-600" />
                <span className="max-w-[120px] truncate">
                  {profile?.fullName || user.displayName || 'Account'}
                </span>
                {unreadCount > 0 && (
                  <span className="text-xs font-mono text-sky-600 dark:text-sky-400">
                    ({unreadCount})
                  </span>
                )}
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg py-1.5 z-50">
                  <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {user.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectPage('dashboard')}
                    className="w-full text-left px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Traveller Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectPage('alerts')}
                    className="w-full text-left px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Price Alerts & Notices
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleSelectPage('admin')}
                      className="w-full text-left px-4 py-2 text-sm font-medium text-sky-700 dark:text-sky-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Admin Console
                    </button>
                  )}
                  <div className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        setMenuOpen(false);
                        await logout();
                        if (currentPage === 'dashboard' || currentPage === 'admin') {
                          onNavigate('home');
                        }
                      }}
                      className="w-full text-left px-4 py-2 text-sm text-rose-600 dark:text-rose-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="px-4 py-2 text-sm font-medium bg-[#0B192C] text-white dark:bg-sky-600 dark:hover:bg-sky-500 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Toggle navigation menu"
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileNavOpen && (
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#07101E] px-4 py-3 space-y-1">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectPage(item.id)}
              className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                currentPage === item.id
                  ? 'bg-slate-100 dark:bg-slate-800 text-[#0B192C] dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
          {!user && (
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                onOpenAuth('register');
              }}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-sky-700 dark:text-sky-400"
            >
              Create Account
            </button>
          )}
        </div>
      )}
    </header>
  );
}
