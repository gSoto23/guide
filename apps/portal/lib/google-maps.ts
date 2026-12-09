/**
 * The Maps JavaScript API for the pin picker (spec 026, research R10, ADR-0011): loaded only when
 * the host opens the map, with the page's CSP nonce, outside the route's first download. Minimal
 * local types instead of @types/google.maps.
 */

interface LatLngLiteral {
  lat: number;
  lng: number;
}

interface LatLng {
  lat(): number;
  lng(): number;
}

interface MapsEvent {
  latLng: LatLng | null;
}

interface GoogleMap {
  addListener(event: "click", handler: (event: MapsEvent) => void): void;
  panTo(position: LatLngLiteral): void;
  setZoom(zoom: number): void;
}

export interface GoogleMarker {
  addListener(event: "dragend", handler: (event: MapsEvent) => void): void;
  setPosition(position: LatLngLiteral | null): void;
}

interface MapsLibraries {
  Map: new (
    element: HTMLElement,
    options: {
      center: LatLngLiteral;
      zoom: number;
      clickableIcons: boolean;
      streetViewControl: boolean;
      mapTypeControl: boolean;
      fullscreenControl: boolean;
    },
  ) => GoogleMap;
  Marker: new (options: {
    map: GoogleMap;
    position: LatLngLiteral | null;
    draggable: boolean;
    title: string;
  }) => GoogleMarker;
}

interface MapsNamespace {
  importLibrary(name: "maps"): Promise<{ Map: MapsLibraries["Map"] }>;
  importLibrary(name: "marker"): Promise<{ Marker: MapsLibraries["Marker"] }>;
}

interface MapsWindow {
  google?: { maps?: MapsNamespace };
  gm_authFailure?: () => void;
  [callback: string]: unknown;
}

/** The stage's key, or null for the no-key path (empty or the SST placeholder "unset"). */
export function mapsKeyOf(value: string | undefined): string | null {
  const key = value?.trim();
  return key && key !== "unset" ? key : null;
}

let loading: Promise<MapsLibraries> | null = null;
let authFailed = false;
const authListeners = new Set<() => void>();

/** Called when Google refuses the key after loading (key error): the picker falls back. */
export function onMapsAuthFailure(listener: () => void): () => void {
  if (authFailed) listener();
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

/** Loads the API once per page, with the nonce; rejects when the script cannot load. */
export function loadMaps(key: string, nonce: string | undefined, language: string) {
  if (loading) return loading;
  const target = window as unknown as MapsWindow;
  loading = new Promise<MapsNamespace>((resolve, reject) => {
    const callback = `guideskMapsReady${Math.random().toString(36).slice(2)}`;
    target[callback] = (): void => {
      delete target[callback];
      if (target.google?.maps) resolve(target.google.maps);
      else reject(new Error("maps_unavailable"));
    };
    target.gm_authFailure = () => {
      authFailed = true;
      for (const listener of authListeners) listener();
    };
    const script = document.createElement("script");
    const query = new URLSearchParams({ key, loading: "async", callback, language, region: "CR" });
    script.src = `https://maps.googleapis.com/maps/api/js?${query.toString()}`;
    script.async = true;
    if (nonce) script.nonce = nonce;
    script.onerror = () => reject(new Error("maps_unavailable"));
    document.head.append(script);
  })
    .then(async (maps) => {
      const [{ Map }, { Marker }] = await Promise.all([
        maps.importLibrary("maps"),
        maps.importLibrary("marker"),
      ]);
      return { Map, Marker };
    })
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}
