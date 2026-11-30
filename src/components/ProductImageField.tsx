import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ClipboardPaste, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ProductThumb } from "@/components/ProductThumb";
import {
  extractImageFileFromClipboard,
  processProductImageFile,
} from "@/lib/product-image";

interface ProductImageFieldProps {
  value: string;
  alt: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
}

export function ProductImageField({
  value,
  alt,
  onChange,
  disabled = false,
}: ProductImageFieldProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const handleFile = useCallback(
    async (file: File | Blob) => {
      setProcessing(true);
      try {
        const dataUrl = await processProductImageFile(file);
        onChange(dataUrl);
        toast.success("Imagem anexada.");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Não foi possível anexar a imagem.");
      } finally {
        setProcessing(false);
      }
    },
    [onChange],
  );

  useEffect(() => {
    if (disabled) return;
    const onWindowPaste = (e: ClipboardEvent) => {
      const imgFile = extractImageFileFromClipboard(e.clipboardData);
      if (!imgFile) return;
      e.preventDefault();
      void handleFile(imgFile);
    };
    window.addEventListener("paste", onWindowPaste);
    return () => window.removeEventListener("paste", onWindowPaste);
  }, [disabled, handleFile]);

  async function handlePasteButton() {
    if (disabled || processing) return;
    if (!navigator.clipboard?.read) {
      toast.info("Use Ctrl+V para colar a imagem copiada.");
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((t) => t.startsWith("image/"));
        if (imageType) {
          const blob = await item.getType(imageType);
          await handleFile(blob);
          return;
        }
      }
      toast.error("Nenhuma imagem encontrada na área de transferência.");
    } catch {
      toast.info("Permita acesso à área de transferência ou pressione Ctrl+V.");
    }
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    if (disabled || processing) return;
    const file = e.dataTransfer.files[0];
    if (file) void handleFile(file);
  }

  const busy = disabled || processing;

  return (
    <div className="space-y-2">
      <Label htmlFor={inputId}>Foto do Produto (opcional)</Label>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`flex items-center gap-3 rounded-lg border border-dashed p-3 transition-colors ${
          dragActive ? "border-primary bg-primary/5" : "border-border bg-muted/30"
        }`}
      >
        <ProductThumb src={value} alt={alt || "Produto"} size="md" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" />
              {processing ? "Processando..." : value ? "Trocar imagem" : "Anexar imagem"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={handlePasteButton}
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              Colar imagem
            </Button>
            {value && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => onChange("")}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remover
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Anexe um arquivo, arraste aqui ou pressione Ctrl+V para colar. A imagem é salva no banco.
          </p>
          <input
            id={inputId}
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
              e.target.value = "";
            }}
          />
        </div>
      </div>
    </div>
  );
}