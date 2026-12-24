import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, QrCode, ShieldCheck, Truck } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';

type CollectionTab = 'featured' | 'trending' | 'newArrival' | 'bestSeller';

export function HomePage() {
  const { products, categories, storeSettings } = useStore();
  const [activeTab, setActiveTab] = useState<CollectionTab>('featured');

  const tabProducts = useMemo(() => {
    const filtered = products.filter((p) => p[activeTab]);
    return (filtered.length > 0 ? filtered : products).slice(0, 6);
  }, [activeTab, products]);

  const tabItems: { key: CollectionTab; label: string }[] = [
    { key: 'featured', label: 'Featured' },
    { key: 'trending', label: 'Trending' },
    { key: 'newArrival', label: 'New Arrivals' },
    { key: 'bestSeller', label: 'Best Sellers' },
  ];

  return (
    <div>
      {/* Clean Typographic Hero (No stock or decorative photos) */}
      <section className="border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium tracking-wide text-[#14365D] mb-4">
                  Curated Indian Retail · Prepaid UPI Storefront
                </p>
                <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] leading-[1.12] font-semibold text-slate-900 text-balance mb-6">
                  {storeSettings.storeName}
                </h1>
                <p className="text-base sm:text-lg text-slate-600 max-w-2xl leading-relaxed mb-8">
                  {storeSettings.tagline} Dispatched across India with transparent INR pricing, zero extra fees, and direct UPI checkout.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <Link
                  to="/shop"
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors whitespace-nowrap"
                >
                  <span>Explore Collection</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/track-order"
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-slate-700 border border-slate-200 hover:bg-[#F7F8FA] rounded-lg transition-colors whitespace-nowrap"
                >
                  Track an Order
                </Link>
              </div>
            </div>

            {/* Structured Typographic Store Summary Card */}
            <div className="lg:col-span-5 bg-[#F7F8FA] border border-slate-200 rounded-xl p-7 sm:p-8 flex flex-col justify-between">
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-900 mb-5">
                  Store &amp; Dispatch Standards
                </h2>
                <dl className="space-y-4 text-sm">
                  <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200">
                    <dt className="text-slate-500">Delivery Coverage</dt>
                    <dd className="font-medium text-slate-900 text-right">
                      India only ({storeSettings.deliveryEstimate})
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200">
                    <dt className="text-slate-500">Payment Mode</dt>
                    <dd className="font-medium text-slate-900 text-right">
                      Prepaid UPI Only (QR Code &amp; UPI ID)
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200">
                    <dt className="text-slate-500">Shipping &amp; Fees</dt>
                    <dd className="font-medium text-slate-900 text-right">
                      Free across India · No extra fees
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-slate-500">Return Policy</dt>
                    <dd className="font-medium text-slate-900 text-right">
                      No return or exchange
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-6 pt-5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                <span>Instant guest checkout available</span>
                <Link to="/shipping-policy" className="text-[#14365D] font-medium hover:underline">
                  Read Shipping Policy
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Curated Product Collection Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs font-medium text-slate-500 mb-1">Curated Catalog</p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
              Selected Pieces
            </h2>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#F7F8FA] border border-slate-200 rounded-lg overflow-x-auto">
            {tabItems.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.key
                    ? 'bg-white text-[#14365D] shadow-sm border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {tabProducts.length === 0 ? (
          <div className="border border-slate-200 rounded-xl p-12 text-center bg-[#F7F8FA]">
            <h3 className="font-display text-xl font-semibold text-slate-900 mb-2">
              Collection Opening Soon
            </h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Products are currently being updated by the store curator. Please check back shortly.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {tabProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}

        <div className="mt-10 text-center">
          <Link
            to="/shop"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#14365D] border border-slate-200 hover:bg-[#F7F8FA] rounded-lg transition-colors"
          >
            <span>View Full Catalog</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* 2-Column Editorial Text Category Cards */}
      <section className="border-t border-b border-slate-200 bg-[#F7F8FA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
          <div className="flex items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">Departments</p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
                Shop by Category
              </h2>
            </div>
            <Link to="/categories" className="text-sm font-medium text-[#14365D] hover:underline">
              All Categories
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {categories.map((cat, index) => (
              <Link
                key={cat.id}
                to={`/shop?category=${encodeURIComponent(cat.id)}`}
                className="group bg-white border border-slate-200 rounded-xl p-7 hover:border-[#14365D] transition-colors flex flex-col justify-between"
              >
                <div>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    0{index + 1}.
                  </span>
                  <h3 className="font-display text-xl font-semibold text-slate-900 mt-2 mb-2 group-hover:text-[#14365D] transition-colors">
                    {cat.name}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{cat.description}</p>
                </div>
                <div className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-[#14365D]">
                  <span>Browse {cat.name}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* UPI Payment Info Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="border border-slate-200 rounded-xl p-8 sm:p-10 bg-white">
          <div className="max-w-2xl mb-8">
            <p className="text-xs font-medium text-[#14365D] mb-1">Prepaid UPI Checkout</p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 mb-3">
              Simple, Verified UPI Payments Across India
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              We operate strictly on prepaid UPI payments using a QR code or UPI ID. No direct app buttons, Cash on Delivery, or card fees.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-[#F7F8FA] border border-slate-200 rounded-lg p-5">
              <QrCode className="w-5 h-5 text-[#14365D] mb-3" />
              <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                QR Code &amp; UPI ID Only
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Place your order in seconds and pay by scanning the UPI QR code or copying the merchant UPI ID directly.
              </p>
            </div>

            <div className="bg-[#F7F8FA] border border-slate-200 rounded-lg p-5">
              <ShieldCheck className="w-5 h-5 text-[#14365D] mb-3" />
              <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                Store Admin Verification
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Every UPI transfer is matched against your unique payment reference before dispatch begins—no manual UTR entry required.
              </p>
            </div>

            <div className="bg-[#F7F8FA] border border-slate-200 rounded-lg p-5">
              <Truck className="w-5 h-5 text-[#14365D] mb-3" />
              <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                Pan-India Tracked Shipping
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Delivered to all 28 states &amp; 8 Union Territories within {storeSettings.deliveryEstimate}.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
