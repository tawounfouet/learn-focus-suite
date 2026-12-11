import { useState, type ImgHTMLAttributes, type ReactNode } from "react";

interface Props extends ImgHTMLAttributes<HTMLImageElement> {
  fallback: ReactNode;
}

/** Image qui affiche un remplaçant si la source est absente ou ne se charge pas. */
export function ImageWithFallback({ src, alt, fallback, ...props }: Props) {
  const [failedSrc, setFailedSrc] = useState<string | undefined>(undefined);
  if (!src || failedSrc === src) return <>{fallback}</>;
  return (
    <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailedSrc(src)} {...props} />
  );
}
