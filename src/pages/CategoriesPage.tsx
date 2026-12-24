import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export function CategoriesPage() {
  const { categories, products } = useStore();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="border-b border-slate-200 pb-8 mb-10">
        <p className="text-xs font-medium text-[#14365D] mb-1">Departments</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-slate-900 mb-3">
          Product Categories
        </h1>
        <p className="text-sm text-slate-600 max-w-2xl">
          Browse our collections organized by craft, material, and daily utility.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {categories.map((cat, idx) => {
          const count = products.filter((p) => p.categoryId === cat.id).length;
          return (
            <Link
              key={cat.id}
              to={`/shop?category=${encodeURIComponent(cat.id)}`}
              className="group bg-[#F7F8FA] hover:bg-white border border-slate-200 hover:border-[#14365D] rounded-xl p-8 transition-colors flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
                  <span className="font-mono tabular-nums">0{idx + 1}.</span>
                  <span className="tabular-nums">{count} {count === 1 ? 'Product' : 'Products'}</span>
                </div>
                <h2 className="font-display text-2xl font-semibold text-slate-900 mb-2 group-hover:text-[#14365D] transition-colors">
                  {cat.name}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">{cat.description}</p>
              </div>
              <div className="mt-8 inline-flex items-center gap-2 text-sm font-medium text-[#14365D]">
                <span>Explore {cat.name}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
