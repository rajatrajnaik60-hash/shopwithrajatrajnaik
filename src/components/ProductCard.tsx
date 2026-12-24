import { Link, useNavigate } from 'react-router-dom';
import { Heart, Share2, ShoppingBag } from 'lucide-react';
import { SmartImage } from './SmartImage';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../lib/format';
import type { Product } from '../types';

export function ProductCard({ product }: { product: Product }) {
  const { addToCart, toggleWishlist, wishlistIds, showToast } = useStore();
  const navigate = useNavigate();
  const isWishlisted = wishlistIds.includes(product.id);
  const imageSrc = product.images[0] || '';
  const hasSizes = Boolean(product.sizes && product.sizes.length > 0);
  const defaultSelection =
    hasSizes && product.sizes?.[0]
      ? product.variations[0] && product.variations[0] !== 'Standard'
        ? `${product.variations[0]} · Size ${product.sizes[0]}`
        : `Size ${product.sizes[0]}`
      : product.variations[0] || 'Standard';

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/product/${product.id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: product.name,
          text: `${product.name} — ${formatINR(product.price)}`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard if user cancels or share unavailable
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Product link copied to clipboard.');
    } catch {
      showToast('Unable to copy product link.');
    }
  };

  return (
    <article className="group flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[4/3] bg-[#F7F8FA] overflow-hidden">
        <Link to={`/product/${product.id}`} className="block w-full h-full">
          <SmartImage
            src={imageSrc}
            alt={product.name}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            fallback={
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-slate-100">
                <ShoppingBag className="w-8 h-8 text-slate-400 mb-2" />
                <span className="text-xs font-medium text-slate-500">{product.name}</span>
              </div>
            }
          />
        </Link>
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleShare()}
            aria-label={`Share ${product.name}`}
            className="w-9 h-9 rounded-lg bg-white/95 border border-slate-200 flex items-center justify-center text-slate-700 hover:text-[#14365D] transition-colors"
          >
            <Share2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void toggleWishlist(product.id)}
            aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
            className="w-9 h-9 rounded-lg bg-white/95 border border-slate-200 flex items-center justify-center text-slate-700 hover:text-[#14365D] transition-colors"
          >
            <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-[#14365D] text-[#14365D]' : ''}`} />
          </button>
        </div>
      </div>

      <div className="flex flex-col flex-1 p-5">
        <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
          <span>{product.categoryName}</span>
          <span aria-hidden="true">·</span>
          <span>{product.stock > 0 ? 'In Stock' : 'Out of Stock'}</span>
        </div>

        <Link
          to={`/product/${product.id}`}
          className="text-base font-semibold text-slate-900 hover:text-[#14365D] transition-colors line-clamp-2 mb-2"
        >
          {product.name}
        </Link>

        {hasSizes && (
          <p className="text-[11px] text-slate-500 mb-3 truncate">
            Sizes: {product.sizes!.join(', ')}
          </p>
        )}

        <div className="mt-auto pt-3 border-t border-slate-100 space-y-3">
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="text-base font-semibold text-slate-900">
              {formatINR(product.price)}
            </span>
            {product.compareAtPrice && product.compareAtPrice > product.price && (
              <span className="text-xs text-slate-400 line-through">
                {formatINR(product.compareAtPrice)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={product.stock <= 0}
              onClick={() => addToCart(product, defaultSelection, 1)}
              className="px-3 py-2 text-xs font-medium text-[#14365D] bg-white border border-[#14365D] hover:bg-[#F7F8FA] disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap"
            >
              {product.stock > 0 ? 'Add to Bag' : 'Sold Out'}
            </button>
            <button
              type="button"
              disabled={product.stock <= 0}
              onClick={() => {
                if (hasSizes && product.sizes!.length > 1) {
                  navigate(`/product/${product.id}`);
                  return;
                }
                addToCart(product, defaultSelection, 1);
                navigate('/checkout');
              }}
              className="px-3 py-2 text-xs font-medium text-white bg-[#14365D] hover:bg-[#0E2744] disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap"
            >
              {product.stock > 0 ? 'Buy Now' : 'Unavailable'}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
