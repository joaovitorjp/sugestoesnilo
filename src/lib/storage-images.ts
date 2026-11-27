import { supabase } from "@/integrations/supabase/client";

const STORAGE_PREFIX = "storage:";
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

export function isStoragePath(value: string): boolean {
  return value.startsWith(STORAGE_PREFIX);
}

export function stripStoragePrefix(value: string): string {
  return value.slice(STORAGE_PREFIX.length);
}

export async function uploadProductImage(file: File, userId: string): Promise<string> {
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("product-images").upload(path, file, {
    cacheControl: "3600",
    upsert: false,
  });
  if (error) throw error;
  return `${STORAGE_PREFIX}${path}`;
}

export async function resolveProductImageUrl(rawUrl: string): Promise<string> {
  if (!rawUrl) return "";
  if (!isStoragePath(rawUrl)) return rawUrl;

  const path = stripStoragePrefix(rawUrl);
  const cached = signedUrlCache.get(path);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.url;
  }

  const { data, error } = await supabase.storage
    .from("product-images")
    .createSignedUrl(path, 60 * 60);
  if (error || !data?.signedUrl) return "";

  signedUrlCache.set(path, {
    url: data.signedUrl,
    expiresAt: Date.now() + 55 * 60 * 1000,
  });
  return data.signedUrl;
}