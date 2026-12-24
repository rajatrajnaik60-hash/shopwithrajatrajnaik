import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Minus,
  Plus,
  Share2,
  ShoppingBag,
} from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../lib/format';

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { products, storeSettings, addToCart, toggleWishlist, wishlistIds, showToast } = useStore();

  const product = products.find((p) => p.id === id || p.slug === id);
  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedVariation, setSelectedVariation] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (product) {
      setSelectedVariation(product.variations[0] || 'Standard');
      setSelectedSize(product.sizes?.[0] || '');
      setSelectedImage(0);
      setQuantity(1);
    }
  }, [product]);

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold text-slate-900 mb-3">
          Product Not Found
        </h1>
        <p className="text-sm text-slate-600 mb-6">
          This piece may have been archived or moved.
        </p>
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors"
        >
          Back to Shop
        </Link>
      </div>
    );
  }

  const isWishlisted = wishlistIds.includes(product.id);
  const galleryImages = product.images.slice(0, 5);
  const safeIndex = selectedImage < galleryImages.length ? selectedImage : 0;
  const activeImg = galleryImages[safeIndex] || galleryImages[0] || '';
  const hasSizes = Boolean(product.sizes && product.sizes.length > 0);
  const showVariations =
    product.variations.length > 1 ||
    (product.variations.length === 1 && (!hasSizes || product.variations[0] !== 'Standard'));

  const getSelectionLabel = () => {
    const varLabel = selectedVariation && selectedVariation !== 'Standard' ? selectedVariation : '';
    if (hasSizes && selectedSize) {
      return varLabel ? `${varLabel} · Size ${selectedSize}` : `Size ${selectedSize}`;
    }
    return selectedVariation || 'Standard';
  };

  const handleBuyNow = () => {
    if (product.stock <= 0) return;
    addToCart(product, getSelectionLabel(), quantity);
    navigate('/checkout');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="mb-6">
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 hover:text-[#14365D] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Catalog</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Sticky Product Photo Gallery (Supports 1–5 Photos) */}
        <div className="lg:col-span-7 lg:sticky lg:top-24 space-y-4">
          <div className="relative aspect-[4/3] bg-[#F7F8FA] border border-slate-200 rounded-xl overflow-hidden">
            <SmartImage
              src={activeImg}
              alt={`${product.name} photo ${safeIndex + 1}`}
              className="w-full h-full object-cover"
              fallback={
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
                  <ShoppingBag className="w-10 h-10 text-slate-400 mb-3" />
                  <span className="text-sm text-slate-500">{product.name}</span>
                </div>
              }
            />

            {galleryImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedImage((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);
                  }}
                  aria-label="Previous photo"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-white transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedImage((prev) => (prev + 1) % galleryImages.length);
                  }}
                  aria-label="Next photo"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-white transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-md bg-black/65 text-white text-[11px] font-medium tabular-nums">
                  {safeIndex + 1} / {galleryImages.length}
                </span>
              </>
            )}
          </div>

          {galleryImages.length > 1 && (
            <div className="grid grid-cols-5 gap-2.5">
              {galleryImages.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImage(idx)}
                  className={`aspect-square rounded-lg overflow-hidden border transition-colors ${
                    safeIndex === idx
                      ? 'border-[#14365D] ring-1 ring-[#14365D]'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <SmartImage
                    src={imgUrl}
                    alt={`${product.name} view ${idx + 1}`}
                    className="w-full h-full object-cover"
                    fallback={
                      <div className="w-full h-full flex items-center justify-center bg-slate-100">
                        <ShoppingBag className="w-4 h-4 text-slate-400" />
                      </div>
                    }
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Contiguous Purchase Module */}
        <div className="lg:col-span-5 space-y-6">
          <div className="border-b border-slate-200 pb-6">
            <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
              <span>{product.categoryName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{product.sku}</span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 text-balance mb-4">
              {product.name}
            </h1>

            <div className="flex items-baseline gap-3 tabular-nums">
              <span className="text-2xl font-semibold text-slate-900">
                {formatINR(product.price)}
              </span>
              {product.compareAtPrice && product.compareAtPrice > product.price && (
                <span className="text-sm text-slate-400 line-through">
                  {formatINR(product.compareAtPrice)}
                </span>
              )}
              <span className="text-xs text-slate-500">No extra fees · Free shipping across India</span>
            </div>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">{product.description}</p>

          {/* Sizes (for Clothes & Apparel) */}
          {hasSizes && (
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Select Size
                </label>
                {selectedSize && (
                  <span className="text-xs text-slate-500">Selected: {selectedSize}</span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {product.sizes!.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSelectedSize(size)}
                    className={`min-w-[3rem] px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                      selectedSize === size
                        ? 'border-[#14365D] bg-[#14365D] text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-[#14365D]'
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Variations */}
          {showVariations && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2.5">
                Select Option
              </label>
              <div className="flex flex-wrap gap-2">
                {product.variations.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setSelectedVariation(v)}
                    className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                      selectedVariation === v
                        ? 'border-[#14365D] bg-[#14365D] text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Stock & Quantity */}
          <div className="flex items-center justify-between gap-4 py-3 border-y border-slate-100">
            <div>
              <span className="text-xs font-medium text-slate-500 block">Availability</span>
              <span
                className={`text-sm font-semibold tabular-nums ${
                  product.stock > 0 ? 'text-slate-900' : 'text-red-600'
                }`}
              >
                {product.stock > 0 ? `In Stock (${product.stock} available)` : 'Out of Stock'}
              </span>
            </div>

            {product.stock > 0 && (
              <div className="inline-flex items-center border border-slate-200 rounded-lg bg-white">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="w-9 h-9 flex items-center justify-center text-slate-600 hover:text-slate-900"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-10 text-center text-sm font-medium tabular-nums">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                  aria-label="Increase quantity"
                  className="w-9 h-9 flex items-center justify-center text-slate-600 hover:text-slate-900"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Primary Actions: Add to Bag, Direct Checkout, Wishlist & Share */}
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={() => addToCart(product, getSelectionLabel(), quantity)}
                className="w-full px-5 py-3.5 text-sm font-medium text-[#14365D] bg-white border border-[#14365D] hover:bg-[#F7F8FA] disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed rounded-lg transition-colors"
              >
                {product.stock > 0 ? 'Add to Bag' : 'Out of Stock'}
              </button>

              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={handleBuyNow}
                className="w-full px-5 py-3.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors"
              >
                {product.stock > 0 ? 'Buy Now' : 'Sold Out'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => void toggleWishlist(product.id)}
                aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium border border-slate-200 hover:bg-[#F7F8FA] rounded-lg text-slate-700 transition-colors"
              >
                <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-[#14365D] text-[#14365D]' : ''}`} />
                <span>{isWishlisted ? 'Wishlisted' : 'Wishlist'}</span>
              </button>

              <button
                type="button"
                onClick={async () => {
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
                      // Fallback to copy
                    }
                  }
                  try {
                    await navigator.clipboard.writeText(shareUrl);
                    showToast('Product link copied to clipboard.');
                  } catch {
                    showToast('Unable to copy product link.');
                  }
                }}
                aria-label="Share product"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium border border-slate-200 hover:bg-[#F7F8FA] rounded-lg text-slate-700 transition-colors"
              >
                <Share2 className="w-4 h-4" />
                <span>Share</span>
              </button>
            </div>
          </div>

          {/* Highlights */}
          {product.highlights.length > 0 && (
            <div className="bg-[#F7F8FA] border border-slate-200 rounded-xl p-5">
              <h2 className="text-xs font-semibold text-slate-900 mb-3">Product Highlights</h2>
              <ul className="space-y-2">
                {product.highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-xs text-slate-600">
                    <Check className="w-3.5 h-3.5 text-[#14365D] shrink-0 mt-0.5" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Store Terms Note */}
          <div className="text-xs text-slate-500 space-y-1 pt-2 border-t border-slate-100">
            <p>Delivery within India only ({storeSettings.deliveryEstimate}).</p>
            <p>Prepaid UPI payments only · {storeSettings.returnPolicy}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
