import { describe, expect, it } from "vitest";
import {
  computeThumbnailSize,
  extractImageFileFromClipboard,
  isEmbeddedProductImage,
} from "@/lib/product-image";

describe("product-image helpers", () => {
  it("keeps small images at their original dimensions and scales large ones to fit 240px", () => {
    expect(computeThumbnailSize(180, 120)).toEqual({ width: 180, height: 120 });
    expect(computeThumbnailSize(1200, 600)).toEqual({ width: 240, height: 120 });
    expect(computeThumbnailSize(480, 960)).toEqual({ width: 120, height: 240 });
  });

  it("validates embedded base64 product image data URLs and rejects external links", () => {
    expect(isEmbeddedProductImage("data:image/webp;base64,UklGRh4AAABXRUJQ")).toBe(true);
    expect(isEmbeddedProductImage("data:image/jpeg;base64,/9j/4AAQSkZJRg==")).toBe(true);
    expect(isEmbeddedProductImage("https://example.com/foto.jpg")).toBe(false);
    expect(isEmbeddedProductImage("storage:abc/foto.jpg")).toBe(false);
    expect(isEmbeddedProductImage("")).toBe(false);
  });

  it("extracts image files from clipboard data and ignores text-only pastes", () => {
    const pngFile = new File(["png"], "produto.png", { type: "image/png" });
    const fromItems = extractImageFileFromClipboard({
      items: [
        { kind: "string", type: "text/plain", getAsFile: () => null },
        { kind: "file", type: "image/png", getAsFile: () => pngFile },
      ] as unknown as DataTransferItemList,
      files: [] as unknown as FileList,
    });
    expect(fromItems).toBe(pngFile);

    const textOnly = extractImageFileFromClipboard({
      items: [
        { kind: "string", type: "text/plain", getAsFile: () => null },
      ] as unknown as DataTransferItemList,
      files: [] as unknown as FileList,
    });
    expect(textOnly).toBeNull();
  });
});