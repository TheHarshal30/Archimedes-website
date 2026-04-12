export const BYOK_STORAGE_KEY = "archimedes-byok-config";

export interface StoredByokConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  verifiedAt: string;
}

export function normalizeBaseUrl(value: string) {
  return value.trim().replace(/\/+$/, "");
}
