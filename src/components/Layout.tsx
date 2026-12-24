import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export function Layout({ children }: { children: ReactNode }) {
  const { cart, storeSettings, toastMessage } = useStore();
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [adminClickCount, setAdminClickCount] = useState(0);
  const navigate = useNavigate();
  const location = useLocation();

  const handleAdminPortalClick = () => {
    const next = adminClickCount + 1;
    if (next >= 5) {
      setAdminClickCount(0);
      navigate('/admin');
    } else {
      setAdminClickCount(next);
    }
  };

  const totalBagCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    setMobileMenuOpen(false);
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/shop');
  };

  const navLinks = [
    { label: 'Shop', to: '/shop' },
    { label: 'Categories', to: '/categories' },
    { label: 'Track Order', to: '/track-order' },
    { label: 'About', to: '/about' },
    { label: 'Contact', to: '/contact' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* Slim Dismissible Announcement Bar */}
      {!bannerDismissed && (
        <div className="bg-[#14365D] text-white text-xs py-2 px-4 flex items-center justify-center relative">
          <p className="text-center pr-6 truncate">
            Delivery within India only (5–10 working days) · Prepaid UPI payments only · No return or exchange
          </p>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss announcement"
            className="absolute right-3 p-1 text-white/80 hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Clean 3-Zone Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Single-line Wordmark */}
          <Link
            to="/"
            className="font-display text-lg sm:text-xl font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Shop with Rajatraj Naik
          </Link>

          {/* Zone 2: 5 Nav Links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600">
            {navLinks.map((link) => {
              const active = location.pathname === link.to;
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#14365D] ${
                    active ? 'text-[#14365D] underline underline-offset-4' : ''
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: Search, Account, Bag & Mobile Menu */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-label="Search products"
              className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-700 hover:bg-[#F7F8FA] hover:text-[#14365D] transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>

            <Link
              to="/account"
              aria-label="My Account"
              className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-700 hover:bg-[#F7F8FA] hover:text-[#14365D] transition-colors"
            >
              <User className="w-4 h-4" />
            </Link>

            <Link
              to="/cart"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#14365D] hover:bg-[#0E2744] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Bag</span>
              <span className="tabular-nums">({totalBagCount})</span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="lg:hidden w-10 h-10 rounded-lg flex items-center justify-center text-slate-700 hover:bg-[#F7F8FA]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Expandable Search Bar */}
        {searchOpen && (
          <div className="border-t border-slate-200 bg-[#F7F8FA] px-4 sm:px-6 py-3">
            <form onSubmit={handleSearchSubmit} className="max-w-3xl mx-auto flex items-center gap-3">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search handcrafted brass, khadi linen, stoneware, leather..."
                autoFocus
                className="flex-1 bg-white border border-slate-200 rounded-lg px-4 py-2 text-sm text-slate-900 focus:outline-none focus:border-[#14365D]"
              />
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors whitespace-nowrap"
              >
                Search
              </button>
            </form>
          </div>
        )}

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-[#F7F8FA] hover:text-[#14365D]"
              >
                {link.label}
              </Link>
            ))}
            <div className="pt-2 border-t border-slate-100 flex items-center gap-4 px-3">
              <Link
                to="/orders"
                onClick={() => setMobileMenuOpen(false)}
                className="text-sm font-medium text-slate-600 hover:text-[#14365D]"
              >
                My Orders
              </Link>
              <Link
                to="/wishlist"
                onClick={() => setMobileMenuOpen(false)}
                className="text-sm font-medium text-slate-600 hover:text-[#14365D]"
              >
                Wishlist
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-sm px-4 py-3 rounded-lg shadow-lg border border-slate-700"
        >
          {toastMessage}
        </div>
      )}

      {/* Editorial Footer */}
      <footer className="border-t border-slate-200 bg-[#F7F8FA] text-slate-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900 mb-3">
                Shop with Rajatraj Naik
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed mb-4">
                {storeSettings.tagline}
              </p>
              <p className="text-xs text-slate-500">
                Delivery within India only · Prepaid UPI payments only
              </p>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-3">Shop</h4>
              <ul className="space-y-2 text-sm text-slate-600">
                <li>
                  <Link to="/shop" className="hover:text-[#14365D] transition-colors">
                    All Products
                  </Link>
                </li>
                <li>
                  <Link to="/categories" className="hover:text-[#14365D] transition-colors">
                    Categories
                  </Link>
                </li>
                <li>
                  <Link to="/wishlist" className="hover:text-[#14365D] transition-colors">
                    Wishlist
                  </Link>
                </li>
                <li>
                  <Link to="/track-order" className="hover:text-[#14365D] transition-colors">
                    Track Order
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-3">Customer Care</h4>
              <ul className="space-y-2 text-sm text-slate-600">
                <li>
                  <Link to="/account" className="hover:text-[#14365D] transition-colors">
                    My Account
                  </Link>
                </li>
                <li>
                  <Link to="/orders" className="hover:text-[#14365D] transition-colors">
                    My Orders
                  </Link>
                </li>
                <li>
                  <Link to="/about" className="hover:text-[#14365D] transition-colors">
                    About Us
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-[#14365D] transition-colors">
                    Contact Support
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-3">Policies</h4>
              <ul className="space-y-2 text-sm text-slate-600">
                <li>
                  <Link to="/shipping-policy" className="hover:text-[#14365D] transition-colors">
                    Shipping &amp; Delivery Policy
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="hover:text-[#14365D] transition-colors">
                    Terms &amp; Conditions
                  </Link>
                </li>
                <li>
                  <Link to="/privacy-policy" className="hover:text-[#14365D] transition-colors">
                    Privacy Policy
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <button
              type="button"
              onClick={handleAdminPortalClick}
              className="text-slate-400 hover:text-[#14365D] transition-colors whitespace-nowrap text-left cursor-pointer"
            >
              Admin Portal
            </button>
            <p>© {new Date().getFullYear()} Shop with Rajatraj Naik. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
