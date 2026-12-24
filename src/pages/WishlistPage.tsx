import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';

export function WishlistPage() {
  const { products, wishlistIds } = useStore();
  const savedProducts = products.filter((p) => wishlistIds.includes(p.id));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="border-b border-slate-200 pb-6 mb-8">
        <p className="text-xs font-medium text-[#14365D] mb-1">Saved Items</p>
        <h1 className="font-display text-3xl font-semibold text-slate-900">Wishlist</h1>
      </div>

      {savedProducts.length === 0 ? (
        <div className="border border-slate-200 rounded-xl p-12 text-center bg-[#F7F8FA]">
          <Heart className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h2 className="font-display text-xl font-semibold text-slate-900 mb-2">
            No Saved Pieces Yet
          </h2>
          <p className="text-sm text-slate-600 mb-6">
            Tap the heart icon on any product to bookmark it here.
          </p>
          <Link
            to="/shop"
            className="inline-flex items-center px-5 py-2.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors"
          >
            Browse Catalog
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {savedProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
