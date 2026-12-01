// Location search for the app, proxied through the server so the Google key
// never ships inside the APK.
//
// GOOGLE_MAPS_API_KEY (server .env): enable "Places API (New)" and "Geocoding API"
// on it and restrict it to the server's IP address.
//
// Without a key, falls back to OpenStreetMap Nominatim with the identification,
// rate limiting (≤1 request/second) and caching its usage policy requires.

const GOOGLE_KEY = process.env.GOOGLE_MAPS_API_KEY;
const USER_AGENT = "CelebrateHub/1.0 (server-side location lookup)";

export interface PlaceSuggestion {
  placeId: string;
  title: string;
  subtitle: string;
  // Present when the provider returns coordinates directly (Nominatim)
  latitude?: number;
  longitude?: number;
}

export interface PlaceResult {
  address: string;
  latitude: number;
  longitude: number;
}

function badGateway(message: string) {
  return Object.assign(new Error(message), { statusCode: 502 });
}

// ─── Small in-memory cache ───────────────────────────────────────────────────

const cache = new Map<string, { at: number; value: unknown }>();
const CACHE_MS = 24 * 60 * 60 * 1000;

function cached<T>(key: string): T | undefined {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as T;
  if (hit) cache.delete(key);
  return undefined;
}

function remember<T>(key: string, value: T): T {
  if (cache.size > 5000) cache.delete(cache.keys().next().value as string);
  cache.set(key, { at: Date.now(), value });
  return value;
}

// ─── Nominatim fallback (1 request per second, globally) ────────────────────

let nominatimQueue: Promise<unknown> = Promise.resolve();
function nominatim<T>(path: string): Promise<T> {
  const run = nominatimQueue.then(async () => {
    const res = await fetch(`https://nominatim.openstreetmap.org${path}`, {
      headers: { "User-Agent": USER_AGENT, "Accept-Language": "en" },
    });
    await new Promise((r) => setTimeout(r, 1100));
    if (!res.ok) throw badGateway("Location search is busy. Please try again in a moment.");
    return (await res.json()) as T;
  });
  nominatimQueue = run.catch(() => undefined);
  return run;
}

// ─── Public API ──────────────────────────────────────────────────────────────

export async function autocomplete(query: string, sessionToken?: string): Promise<PlaceSuggestion[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const key = `ac:${q.toLowerCase()}`;
  const hit = cached<PlaceSuggestion[]>(key);
  if (hit) return hit;

  if (GOOGLE_KEY) {
    const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": GOOGLE_KEY },
      body: JSON.stringify({
        input: q,
        includedRegionCodes: ["in"],
        languageCode: "en",
        ...(sessionToken ? { sessionToken } : {}),
      }),
    });
    if (!res.ok) {
      console.warn("Places autocomplete failed:", res.status, await res.text().catch(() => ""));
      throw badGateway("Location search is unavailable right now. Please try again.");
    }
    const data = (await res.json()) as any;
    const results: PlaceSuggestion[] = (data.suggestions ?? [])
      .map((s: any) => s.placePrediction)
      .filter(Boolean)
      .map((p: any) => ({
        placeId: p.placeId,
        title: p.structuredFormat?.mainText?.text ?? p.text?.text ?? "",
        subtitle: p.structuredFormat?.secondaryText?.text ?? "",
      }));
    return remember(key, results);
  }

  const data = await nominatim<any[]>(
    `/search?format=json&limit=6&countrycodes=in&q=${encodeURIComponent(q)}`
  );
  const results: PlaceSuggestion[] = data.map((r) => {
    const [first, ...rest] = String(r.display_name).split(",");
    return {
      placeId: `osm:${r.place_id}`,
      title: first.trim(),
      subtitle: rest.join(",").trim(),
      latitude: parseFloat(r.lat),
      longitude: parseFloat(r.lon),
    };
  });
  return remember(key, results);
}

export async function placeDetails(placeId: string, sessionToken?: string): Promise<PlaceResult> {
  const key = `pd:${placeId}`;
  const hit = cached<PlaceResult>(key);
  if (hit) return hit;

  if (GOOGLE_KEY && !placeId.startsWith("osm:")) {
    const url = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`);
    if (sessionToken) url.searchParams.set("sessionToken", sessionToken);
    url.searchParams.set("languageCode", "en");
    const res = await fetch(url, {
      headers: {
        "X-Goog-Api-Key": GOOGLE_KEY,
        "X-Goog-FieldMask": "id,displayName,formattedAddress,location",
      },
    });
    if (!res.ok) {
      console.warn("Place details failed:", res.status, await res.text().catch(() => ""));
      throw badGateway("Couldn't load that place. Please try again.");
    }
    const p = (await res.json()) as any;
    const name = p.displayName?.text as string | undefined;
    const formatted = (p.formattedAddress as string | undefined) ?? "";
    return remember(key, {
      address: name && !formatted.startsWith(name) ? `${name}, ${formatted}` : formatted || name || "",
      latitude: p.location.latitude,
      longitude: p.location.longitude,
    });
  }

  throw Object.assign(new Error("Unknown place"), { statusCode: 404 });
}

export async function reverseGeocode(lat: number, lng: number): Promise<PlaceResult> {
  // ~11 m precision is plenty for an address label and keeps the cache useful
  const key = `rg:${lat.toFixed(4)},${lng.toFixed(4)}`;
  const hit = cached<PlaceResult>(key);
  if (hit) return hit;

  if (GOOGLE_KEY) {
    const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
    url.searchParams.set("latlng", `${lat},${lng}`);
    url.searchParams.set("language", "en");
    url.searchParams.set("key", GOOGLE_KEY);
    const res = await fetch(url);
    const data = (await res.json().catch(() => ({}))) as any;
    if (!res.ok || (data.status !== "OK" && data.status !== "ZERO_RESULTS")) {
      console.warn("Reverse geocode failed:", res.status, data.status, data.error_message);
      throw badGateway("Couldn't look up this address. You can type it in instead.");
    }
    return remember(key, {
      address: data.results?.[0]?.formatted_address ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      latitude: lat,
      longitude: lng,
    });
  }

  const data = await nominatim<any>(`/reverse?format=json&lat=${lat}&lon=${lng}`);
  return remember(key, {
    address: data?.display_name ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    latitude: lat,
    longitude: lng,
  });
}
