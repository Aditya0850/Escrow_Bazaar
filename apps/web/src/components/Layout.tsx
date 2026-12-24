import { Outlet, Link, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { trpcClient } from '../lib/trpc';
import { Menu, X, User, LogOut, LayoutDashboard, ShoppingBag, Settings, Store, Bell } from 'lucide-react';
import { useState } from 'react';

export function Layout() {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { data: session } = useQuery({
    queryKey: ['session'],
    queryFn: async () => {
      const response = await trpcClient.auth.getSession.query(undefined);
      return response;
    },
    staleTime: 1000 * 60 * 5,
  });

  const { data: unreadCount } = useQuery({
    queryKey: ['unreadCount'],
    queryFn: () => trpcClient.notifications.getUnreadCount.query(undefined),
    enabled: !!session?.user,
    refetchInterval: 30000,
  });

  const user = session?.user;
  const isAuthenticated = !!user;

  const handleLogout = async () => {
    await trpcClient.auth.logout.mutate(undefined);
    navigate({ to: '/' });
  };

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950">
      <header className="sticky top-0 z-50 w-full border-b border-gray-200 dark:border-gray-800 bg-white/80 dark:bg-gray-950/80 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <Link to="/" className="flex items-center gap-2 text-xl font-bold text-gray-900 dark:text-white">
              <svg className="h-8 w-8 text-blue-600" viewBox="0 0 32 32" fill="none">
                <circle cx="16" cy="16" r="14" stroke="currentColor" strokeWidth="2" />
                <path d="M10 16c0-3.3 2.7-6 6-6s6 2.7 6 6-2.7 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path d="M16 10v6l4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>Escrow Pigeon</span>
            </Link>

            <nav className="hidden md:flex items-center gap-8">
              <Link to="/" className="text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">
                Features
              </Link>
              <a href="/#how-it-works" className="text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">
                How It Works
              </a>
              <a href="/#pricing" className="text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">
                Pricing
              </a>
              {isAuthenticated && (
                <>
                  <Link to="/marketplace" search={{ query: undefined, category: undefined, type: undefined, minPrice: undefined, maxPrice: undefined, sortBy: undefined } as never} className="flex items-center gap-1 text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">
                    <Store className="h-4 w-4" />
                    Marketplace
                  </Link>
                  <Link to="/dashboard" className="flex items-center gap-1 text-sm font-medium text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">
                    <LayoutDashboard className="h-4 w-4" />
                    Dashboard
                  </Link>
                </>
              )}
            </nav>

            <div className="flex items-center gap-4">
              {isAuthenticated ? (
                <>
                  <Link to="/notifications" search={{ page: 1, unread: false }} className="hidden sm:block relative p-2 text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white transition-colors">
                    <Bell className="h-5 w-5" />
                    {unreadCount && unreadCount.count > 0 && (
                      <span className="absolute -top-1 -right-1 w-5 h-5 bg-error text-white text-xs font-medium rounded-full flex items-center justify-center">
                        {unreadCount.count > 9 ? '9+' : unreadCount.count}
                      </span>
                    )}
                  </Link>
                  <Link to="/settings" className="hidden sm:block flex items-center gap-1 px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">
                    <Settings className="h-4 w-4" />
                    Settings
                  </Link>
                  <button onClick={handleLogout} className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">
                    <LogOut className="h-4 w-4" />
                    <span className="hidden sm:inline">Logout</span>
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="hidden sm:block px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">
                    Sign In
                  </Link>
                  <Link to="/register" className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700">
                    Get Started
                  </Link>
                </>
              )}

              <button className="md:hidden p-2 text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-expanded={mobileMenuOpen} aria-label="Toggle menu">
                {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <div className="md:hidden py-4 border-t border-gray-200 dark:border-gray-800">
              <nav className="flex flex-col gap-4">
                <Link to="/" className="px-4 py-2 text-base font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">Features</Link>
                <a href="/#how-it-works" className="px-4 py-2 text-base font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">How It Works</a>
                <a href="/#pricing" className="px-4 py-2 text-base font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">Pricing</a>
                {isAuthenticated ? (
                  <>
                    <Link to="/marketplace" search={{ query: undefined, category: undefined, type: undefined, minPrice: undefined, maxPrice: undefined, sortBy: undefined } as never} className="px-4 py-2 text-base font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white flex items-center gap-2"><Store className="h-5 w-5" /> Marketplace</Link>
                    <Link to="/dashboard" className="px-4 py-2 text-base font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white flex items-center gap-2"><LayoutDashboard className="h-5 w-5" /> Dashboard</Link>
                    <Link to="/notifications" search={{ page: 1, unread: false }} className="px-4 py-2 text-base font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white flex items-center gap-2 relative">
                      <Bell className="h-5 w-5" />
                      Notifications
                      {unreadCount && unreadCount.count > 0 && (
                        <span className="absolute -top-1 -right-1 w-5 h-5 bg-error text-white text-xs font-medium rounded-full flex items-center justify-center">
                          {unreadCount.count > 9 ? '9+' : unreadCount.count}
                        </span>
                      )}
                    </Link>
                    <Link to="/settings" className="px-4 py-2 text-base font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white flex items-center gap-2"><Settings className="h-5 w-5" /> Settings</Link>
                    <button onClick={handleLogout} className="px-4 py-2 text-base font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white text-left w-full flex items-center gap-2"><LogOut className="h-5 w-5" /> Logout</button>
                  </>
                ) : (
                  <>
                    <Link to="/login" className="px-4 py-2 text-base font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">Sign In</Link>
                    <Link to="/register" className="px-4 py-2 text-base font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 text-center">Get Started</Link>
                  </>
                )}
              </nav>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="md:col-span-2">
              <Link to="/" className="flex items-center gap-2 text-xl font-bold text-gray-900 dark:text-white">
                <svg className="h-8 w-8 text-blue-600" viewBox="0 0 32 32" fill="none">
                  <circle cx="16" cy="16" r="14" stroke="currentColor" strokeWidth="2" />
                  <path d="M10 16c0-3.3 2.7-6 6-6s6 2.7 6 6-2.7 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  <path d="M16 10v6l4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>Escrow Pigeon</span>
              </Link>
              <p className="mt-4 text-sm text-gray-600 dark:text-gray-400 max-w-xs">Trusted payments for digital services. Secure escrow for freelancers, agencies, and clients.</p>
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white">Product</h3>
              <ul className="mt-4 space-y-2 text-sm text-gray-600 dark:text-gray-400">
                <li><a href="/#features" className="hover:text-gray-900 dark:hover:text-white">Features</a></li>
                <li><a href="/#pricing" className="hover:text-gray-900 dark:hover:text-white">Pricing</a></li>
                <li><a href="/#how-it-works" className="hover:text-gray-900 dark:hover:text-white">How It Works</a></li>
                <li><Link to="/marketplace" search={{ query: undefined, category: undefined, type: undefined, minPrice: undefined, maxPrice: undefined, sortBy: undefined } as never} className="hover:text-gray-900 dark:hover:text-white">Marketplace</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white">Company</h3>
              <ul className="mt-4 space-y-2 text-sm text-gray-600 dark:text-gray-400">
                <li><a href="#" className="hover:text-gray-900 dark:hover:text-white">About</a></li>
                <li><a href="#" className="hover:text-gray-900 dark:hover:text-white">Blog</a></li>
                <li><a href="#" className="hover:text-gray-900 dark:hover:text-white">Careers</a></li>
              </ul>
            </div>
          </div>
          <div className="mt-8 border-t border-gray-200 dark:border-gray-800 pt-8 text-center text-sm text-gray-600 dark:text-gray-400">
            <p>&copy; 2026 Escrow Pigeon. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}