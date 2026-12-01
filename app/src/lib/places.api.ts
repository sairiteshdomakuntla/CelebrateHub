import api from "./api";

export interface PlaceSuggestion {
  placeId: string;
  title: string;
  subtitle: string;
  latitude?: number;
  longitude?: number;
}

export interface PlaceResult {
  address: string;
  latitude: number;
  longitude: number;
}

// Google bills autocomplete per "session": one session = the keystrokes of a
// single search plus the place-details call that ends it.
export function newPlacesSession(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const placesApi = {
  autocomplete: async (q: string, session?: string): Promise<PlaceSuggestion[]> => {
    const { data } = await api.get("/api/places/autocomplete", { params: { q, session } });
    return data.data;
  },
  details: async (placeId: string, session?: string): Promise<PlaceResult> => {
    const { data } = await api.get("/api/places/details", { params: { placeId, session } });
    return data.data;
  },
  reverse: async (lat: number, lng: number): Promise<PlaceResult> => {
    const { data } = await api.get("/api/places/reverse", { params: { lat, lng } });
    return data.data;
  },
};
