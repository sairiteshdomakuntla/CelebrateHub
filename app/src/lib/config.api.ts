import api from "./api";

export interface PublicConfig {
  support: {
    /** WhatsApp number, digits only with country code (e.g. 919876543210) */
    whatsapp: string | null;
    phone: string | null;
    email: string | null;
  };
}

let cached: PublicConfig | null = null;

export async function getPublicConfig(): Promise<PublicConfig> {
  if (cached) return cached;
  const { data } = await api.get("/api/config");
  cached = data.data as PublicConfig;
  return cached;
}
