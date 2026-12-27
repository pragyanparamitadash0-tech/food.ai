import { useState } from 'react';
import { Package } from 'lucide-react';

interface ProductImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
}

export function ProductImage({ src, alt, className = 'h-24 w-24' }: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-md border border-stone-300/70 bg-stone-200/60 text-stone-500 dark:border-stone-700/70 dark:bg-slate-800/70 dark:text-stone-400 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Package className="h-6 w-6 opacity-70" strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`rounded-md border border-stone-300/60 bg-white object-contain dark:border-stone-700/60 ${className}`}
    />
  );
}
