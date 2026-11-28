import { cn } from "@/lib/utils";

interface BrandLogoProps {
  className?: string;
  symbolOnly?: boolean;
}

export function BrandLogo({ className, symbolOnly = false }: BrandLogoProps) {
  return (
    <img
      src={symbolOnly ? "/nilo-symbol.png" : "/nilo-logo.png"}
      alt="Nilo Atacadista"
      className={cn("block h-auto w-auto object-contain", className)}
      width={symbolOnly ? 322 : 1450}
      height={230}
    />
  );
}
