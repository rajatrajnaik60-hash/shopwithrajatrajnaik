import { useEffect, useState, type ReactNode } from 'react';
import { resolveMediaFallbackUrl } from '../lib/imageUtils';

interface SmartImageProps {
  src: string;
  alt: string;
  className?: string;
  fallback?: ReactNode;
  referrerPolicy?: React.HTMLAttributeReferrerPolicy;
}

export function SmartImage({
  src,
  alt,
  className = '',
  fallback = null,
  referrerPolicy = 'no-referrer',
}: SmartImageProps) {
  const [resolvedSrc, setResolvedSrc] = useState(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setResolvedSrc(src);
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return <>{fallback}</>;
  }

  const handleError = async () => {
    if (resolvedSrc === src) {
      const backup = await resolveMediaFallbackUrl(src);
      if (backup) {
        setResolvedSrc(backup);
        return;
      }
    }
    setFailed(true);
  };

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy={referrerPolicy}
      onError={() => void handleError()}
      className={className}
    />
  );
}
