import { useState } from 'react';
import Icon from '../Icon';

/** Recipe photo with a cup placeholder while the file is missing (images live in public/images/recipes/). */
export default function RecipeImage({ src, alt, className = '' }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className={`flex items-center justify-center bg-gradient-to-br from-cream-100 to-cream-300 text-brand-700 ${className}`} aria-hidden="true">
        <Icon name="cup" size={40} />
      </div>
    );
  }
  return <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className={`object-cover ${className}`} />;
}
