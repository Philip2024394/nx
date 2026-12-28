/**
 * NEX Link Page — Google Places loader.
 *
 * Owner directive 2026-12-26 (follow-up): the Location editor's address
 * field must auto-suggest from Google (up to 3 predictions) and a
 * "Set my location" button must populate coordinates from the browser.
 *
 * Commercial-policy note: Google Places Autocomplete is a PAID Google
 * Maps Platform product (session-based billing). This module is gated on
 * `process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`. When the key is absent
 * the loader resolves `null` and the editor falls back to a plain text
 * address input + the pure-client-side `navigator.geolocation` button.
 * No billing side effect can occur without the key explicitly provisioned.
 *
 * Keep this module client-only — it dynamically injects a <script> tag
 * on the first call and memoises the promise so concurrent mounts share
 * one SDK load.
 */

/** Minimal typing for the slice of google.maps.places we use. */
export interface PlacePrediction {
  place_id: string;
  description: string;
  structured_formatting?: {
    main_text?: string;
    secondary_text?: string;
  };
}

export interface PlaceDetails {
  formatted_address: string | null;
  lat: number;
  lng: number;
}

export interface GooglePlacesClient {
  /** Up to `limit` autocomplete predictions for `query`. */
  predict(query: string, opts?: { sessionToken?: unknown; limit?: number }): Promise<PlacePrediction[]>;
  /** Fetch place details (formatted address + coordinates) by placeId. */
  details(placeId: string, opts?: { sessionToken?: unknown }): Promise<PlaceDetails | null>;
  /** Reverse geocode lat/lng into a human-readable address. */
  reverseGeocode(lat: number, lng: number): Promise<string | null>;
  /** Opaque session token to group billing across predict → details. */
  newSessionToken(): unknown;
}

let loadPromise: Promise<GooglePlacesClient | null> | null = null;

/** Public API-key probe — safe to call from client components during render. */
export function googleMapsApiKey(): string | null {
  const k = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  return typeof k === 'string' && k.trim().length > 0 ? k.trim() : null;
}

/**
 * Lazily loads the Google Maps JS SDK with the Places library and returns
 * a thin client. Resolves to null when the API key is unset (or when the
 * SDK fails to load — e.g. offline) so callers can degrade gracefully.
 */
export function loadGooglePlaces(): Promise<GooglePlacesClient | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (loadPromise) return loadPromise;
  const key = googleMapsApiKey();
  if (!key) {
    loadPromise = Promise.resolve(null);
    return loadPromise;
  }

  loadPromise = new Promise<GooglePlacesClient | null>((resolve) => {
    // If the SDK is already present (another feature loaded it), reuse it.
    const existing = (window as unknown as { google?: { maps?: { places?: unknown } } }).google;
    if (existing?.maps?.places) {
      resolve(buildClient());
      return;
    }

    const cbName = `__nxGPlacesInit_${Math.random().toString(36).slice(2)}`;
    (window as unknown as Record<string, () => void>)[cbName] = () => {
      try {
        resolve(buildClient());
      } catch {
        resolve(null);
      } finally {
        delete (window as unknown as Record<string, unknown>)[cbName];
      }
    };

    const script = document.createElement('script');
    script.async = true;
    script.defer = true;
    script.src =
      `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}` +
      `&libraries=places&loading=async&callback=${cbName}`;
    script.onerror = () => {
      delete (window as unknown as Record<string, unknown>)[cbName];
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return loadPromise;
}

/** Internal — construct the thin client over the loaded SDK. */
function buildClient(): GooglePlacesClient | null {
  const g = (window as unknown as {
    google?: { maps?: { places?: unknown; Geocoder?: new () => unknown } };
  }).google;
  const maps = g?.maps;
  const places = maps?.places as
    | undefined
    | {
        AutocompleteService: new () => {
          getPlacePredictions: (
            req: unknown,
            cb: (res: PlacePrediction[] | null, status: string) => void,
          ) => void;
        };
        PlacesService: new (node: HTMLDivElement) => {
          getDetails: (
            req: unknown,
            cb: (
              res:
                | { formatted_address?: string; geometry?: { location?: { lat: () => number; lng: () => number } } }
                | null,
              status: string,
            ) => void,
          ) => void;
        };
        AutocompleteSessionToken: new () => unknown;
      };
  const GeocoderCtor = maps?.Geocoder as (new () => {
    geocode: (
      req: unknown,
      cb: (res: Array<{ formatted_address?: string }> | null, status: string) => void,
    ) => void;
  }) | undefined;
  if (!places || !GeocoderCtor) return null;

  const autocompleteService = new places.AutocompleteService();
  // PlacesService requires a DOM node even if we never render it. A
  // detached div is fine — the SDK only uses it for attribution display,
  // which we don't rely on here. Consumers of this module are responsible
  // for showing the "Powered by Google" attribution in their own UI.
  const sink = document.createElement('div');
  const placesService = new places.PlacesService(sink);
  const geocoder = new GeocoderCtor();

  return {
    newSessionToken() {
      return new places.AutocompleteSessionToken();
    },
    async predict(query, opts) {
      const q = query.trim();
      if (q.length < 2) return [];
      return new Promise<PlacePrediction[]>((resolve) => {
        autocompleteService.getPlacePredictions(
          { input: q, sessionToken: opts?.sessionToken },
          (res, _status) => {
            if (!res) return resolve([]);
            const limit = Math.max(1, Math.min(opts?.limit ?? 3, 5));
            resolve(res.slice(0, limit));
          },
        );
      });
    },
    async details(placeId, opts) {
      return new Promise<PlaceDetails | null>((resolve) => {
        placesService.getDetails(
          {
            placeId,
            fields: ['formatted_address', 'geometry'],
            sessionToken: opts?.sessionToken,
          },
          (res, _status) => {
            if (!res?.geometry?.location) return resolve(null);
            resolve({
              formatted_address: res.formatted_address ?? null,
              lat: res.geometry.location.lat(),
              lng: res.geometry.location.lng(),
            });
          },
        );
      });
    },
    async reverseGeocode(lat, lng) {
      return new Promise<string | null>((resolve) => {
        geocoder.geocode({ location: { lat, lng } }, (res, _status) => {
          resolve(res?.[0]?.formatted_address ?? null);
        });
      });
    },
  };
}
