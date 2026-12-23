// #48 Ingredient thumbnail: photo by SKU, or the name's first letter when there is no photo or it fails to load.
import { useState } from 'react';
import { ingredientImageUrl } from '../utils/ingredientImages';

const SIZES = { sm: 'h-8 w-8 text-xs rounded-lg', md: 'h-10 w-10 text-sm rounded-xl', lg: 'h-16 w-16 text-xl rounded-2xl' };

export default function ItemThumb({ sku, name, size = 'sm', className = '' }) {
  const [failed, setFailed] = useState(false);
  const src = ingredientImageUrl(sku);
  const box = `${SIZES[size] ?? SIZES.sm} shrink-0 overflow-hidden ${className}`;

  if (!src || failed) {
    return (
      <span aria-hidden="true" className={`${box} inline-flex items-center justify-center bg-cream-200 font-semibold text-brand-700`}>
        {(name || '?').trim().charAt(0).toUpperCase()}
      </span>
    );
  }
  return <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} className={`${box} object-cover`} />;
}
