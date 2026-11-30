const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const MAX_DIMENSION = 240;
const MAX_DATA_URL_LENGTH = 120_000;
const QUALITY_STEPS = [0.8, 0.65, 0.5] as const;
const EMBEDDED_IMAGE_RE = /^data:image\/(webp|jpeg|jpg|png|gif|avif);base64,[A-Za-z0-9+/=]+$/i;

export function isEmbeddedProductImage(value: string): boolean {
  return EMBEDDED_IMAGE_RE.test(value.trim());
}

export function computeThumbnailSize(
  width: number,
  height: number,
  maxDimension = MAX_DIMENSION,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: maxDimension, height: maxDimension };
  const largest = Math.max(width, height);
  if (largest <= maxDimension) return { width: Math.round(width), height: Math.round(height) };
  const scale = maxDimension / largest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function extractImageFileFromClipboard(
  clipboardData: Pick<DataTransfer, "items" | "files"> | null | undefined,
): File | null {
  if (!clipboardData) return null;

  if (clipboardData.items) {
    for (let i = 0; i < clipboardData.items.length; i++) {
      const item = clipboardData.items[i];
      if (item && item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) return file;
      }
    }
  }

  if (clipboardData.files) {
    for (let i = 0; i < clipboardData.files.length; i++) {
      const file = clipboardData.files[i];
      if (file && file.type.startsWith("image/")) {
        return file;
      }
    }
  }

  return null;
}

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Não foi possível ler a imagem selecionada."));
    };
    img.src = objectUrl;
  });
}

function encodeCanvas(canvas: HTMLCanvasElement): string {
  let fallback = "";
  for (const quality of QUALITY_STEPS) {
    const webp = canvas.toDataURL("image/webp", quality);
    const candidate = webp.startsWith("data:image/webp")
      ? webp
      : canvas.toDataURL("image/jpeg", quality);
    fallback = candidate;
    if (candidate.length <= MAX_DATA_URL_LENGTH) {
      return candidate;
    }
  }
  return fallback;
}

export async function processProductImageFile(file: File | Blob): Promise<string> {
  if (file.type && !file.type.startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem válido.");
  }
  if (file.size === 0) {
    throw new Error("O arquivo de imagem está vazio.");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error("A imagem é muito grande (máximo 15 MB).");
  }

  const img = await loadImageFromBlob(file);
  const target = computeThumbnailSize(img.naturalWidth || img.width, img.naturalHeight || img.height);

  const canvas = document.createElement("canvas");
  canvas.width = target.width;
  canvas.height = target.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Não foi possível processar a imagem neste navegador.");
  }
  ctx.drawImage(img, 0, 0, target.width, target.height);

  const dataUrl = encodeCanvas(canvas);
  if (!isEmbeddedProductImage(dataUrl)) {
    throw new Error("Não foi possível converter a imagem.");
  }
  return dataUrl;
}