import { useEffect, useState } from "react";
import { Package } from "lucide-react";
import { isStoragePath, resolveProductImageUrl } from "@/lib/storage-images";

interface ProductThumbProps {
  src: string;
  alt: string;
  size?: "sm" | "md" | "lg";
}

const SIZE_CLASSES = {
  sm: "h-9 w-9",
  md: "h-12 w-12",
  lg: "h-16 w-16",
} as const;

export function ProductThumb({ src, alt, size = "sm" }: ProductThumbProps) {
  const [resolved, setResolved] = useState<string>(() => (src && !isStoragePath(src) ? src : ""));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    if (!src) {
      setResolved("");
      return;
    }
    if (!isStoragePath(src)) {
      setResolved(src);
      return;
    }
    resolveProductImageUrl(src).then((url) => {
      if (active) setResolved(url);
    });
    return () => {
      active = false;
    };
  }, [src]);

  if (!resolved || failed) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} flex shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground`}
      >
        <Package className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      onError={() => setFailed(true)}
      className={`${SIZE_CLASSES[size]} shrink-0 rounded-md border border-border bg-card object-cover`}
    />
  );
}