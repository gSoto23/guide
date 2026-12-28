"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { MapLinkResult, Pin } from "@guidesk/contracts";
import { apiFetch } from "@/lib/api";
import { loadMaps, onMapsAuthFailure, type GoogleMarker } from "@/lib/google-maps";
import { problemOf } from "@/lib/properties-api";

/** The middle of Costa Rica, for a map with no pin yet. */
const COSTA_RICA = { lat: 9.75, lng: -84.1 };

const round = (value: number) => Math.round(value * 1e6) / 1e6;

export interface MapPickerProps {
  id: string;
  legend: string;
  /** Marks the legend as required (spec 028 FR-008a: the house's pin). */
  required?: boolean;
  value: Pin | null;
  onChange: (pin: Pin | null) => void;
  /** The stage's Maps key; null shows only the shortcuts and the coordinates. */
  mapsKey: string | null;
  nonce?: string;
  locale: string;
  /** False keeps only the shortcuts (the health center's location). */
  withMap?: boolean;
  /** Spec 044 FR-B04: «Usa tu ubicación actual solo si estás en la casa» for a house's own pin. */
  place?: "house" | "other";
  disabled?: boolean;
  error?: string;
}

/**
 * The pin picker (spec 026, FR-021, research R10; spec 044 image 3): «Abrir mapa» loads Google's
 * map on demand, a tap or click places the pin (no drag needed, WCAG 2.5.7) and the marker drags;
 * «Usar mi ubicación actual» and «Usar enlace» work with or without the map; the pin's coordinates
 * show as text. A shared Google link with no point in it (a place name only) gets its own answer.
 */
export function MapPicker(props: MapPickerProps) {
  const t = useTranslations("map");
  const { value, onChange, mapsKey, nonce, locale, withMap = true, disabled } = props;
  const place = props.place ?? "other";
  const canvas = useRef<HTMLDivElement>(null);
  const marker = useRef<GoogleMarker | null>(null);
  const change = useRef(onChange);
  const [open, setOpen] = useState(false);
  const [mapState, setMapState] = useState<"idle" | "loading" | "ready" | "unavailable">("idle");
  const [link, setLink] = useState("");
  const [reading, setReading] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);

  useEffect(() => {
    change.current = onChange;
  });

  // The marker follows a pin set by a shortcut.
  useEffect(() => {
    marker.current?.setPosition(value ? { lat: value.latitude, lng: value.longitude } : null);
  }, [value]);

  useEffect(() => {
    if (!open || !mapsKey || !canvas.current) return;
    let cancelled = false;
    setMapState("loading");
    const stop = onMapsAuthFailure(() => setMapState("unavailable"));
    loadMaps(mapsKey, nonce, locale).then(
      ({ Map, Marker }) => {
        if (cancelled || !canvas.current) return;
        const start = value ? { lat: value.latitude, lng: value.longitude } : null;
        const map = new Map(canvas.current, {
          center: start ?? COSTA_RICA,
          zoom: start ? 16 : 8,
          clickableIcons: false,
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
        });
        const pin = new Marker({ map, position: start, draggable: !disabled, title: props.legend });
        marker.current = pin;
        const place = (event: { latLng: { lat(): number; lng(): number } | null }) => {
          if (!event.latLng || disabled) return;
          const next = {
            latitude: round(event.latLng.lat()),
            longitude: round(event.latLng.lng()),
          };
          pin.setPosition({ lat: next.latitude, lng: next.longitude });
          change.current(next);
        };
        map.addListener("click", place);
        pin.addListener("dragend", place);
        setMapState("ready");
      },
      () => {
        if (!cancelled) setMapState("unavailable");
      },
    );
    return () => {
      cancelled = true;
      stop();
      marker.current = null;
    };
    // The map is built once per opening; later pins move the marker (effect above).
  }, [open, mapsKey]);

  async function readLink() {
    if (!link.trim() || reading) return;
    setReading(true);
    setLinkError(null);
    try {
      const pin = await apiFetch<MapLinkResult>("/api/v1/maps/link", {
        method: "POST",
        body: { text: link.trim() },
      });
      // The latest callback: the answer arrives after a wait (see `change`).
      change.current({ latitude: pin.latitude, longitude: pin.longitude });
      setLink("");
    } catch (error) {
      const code = problemOf(error)?.code;
      setLinkError(
        t(
          code === "rate_limited"
            ? "tooMany"
            : code === "link_without_point"
              ? `linkWithoutPoint.${place}`
              : "linkNotUnderstood",
        ),
      );
    } finally {
      setReading(false);
    }
  }

  function locate() {
    setLocationError(null);
    if (!("geolocation" in navigator)) {
      setLocationError(t("locationUnavailable"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        change.current({
          latitude: round(position.coords.latitude),
          longitude: round(position.coords.longitude),
        }),
      (error) => setLocationError(t(error.code === 1 ? "locationDenied" : "locationUnavailable")),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  const showMap = withMap && mapsKey !== null;
  return (
    <fieldset
      className="map-picker"
      id={props.id}
      disabled={disabled}
      aria-describedby={props.error ? `${props.id}-error` : undefined}
    >
      <legend>
        {props.legend}
        {props.required ? <span aria-hidden="true"> *</span> : null}
      </legend>
      <p className="muted map-picker-intro">{t("chooseOne")}</p>
      <div className="map-picker-actions">
        {showMap && !open ? (
          <button type="button" className="button button-tint" onClick={() => setOpen(true)}>
            {t("open")}
          </button>
        ) : null}
        <button
          type="button"
          className="button button-secondary"
          aria-describedby={`${props.id}-here`}
          onClick={locate}
        >
          {t("useLocation")}
        </button>
      </div>
      <p className="field-hint" id={`${props.id}-here`}>
        {t(`hereHint.${place}`)}
      </p>
      {showMap && open ? (
        <>
          <p className="muted" id={`${props.id}-help`}>
            {t("help")}
          </p>
          <div
            ref={canvas}
            className="map-picker-canvas"
            role="region"
            aria-label={t("canvas")}
            aria-describedby={`${props.id}-help`}
            aria-busy={mapState === "loading"}
          />
        </>
      ) : null}
      {mapState === "unavailable" ? (
        <p className="field-warning" role="status">
          {t("unavailable")}
        </p>
      ) : null}
      <label className="map-picker-link-label" htmlFor={`${props.id}-link`}>
        {t("pasteLabel")}
      </label>
      <div className="map-picker-link">
        <input
          id={`${props.id}-link`}
          value={link}
          maxLength={2000}
          inputMode="url"
          autoComplete="off"
          placeholder="https://maps.app.goo.gl/…"
          aria-describedby={linkError ? `${props.id}-link-error` : undefined}
          onChange={(event) => setLink(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void readLink();
            }
          }}
        />
        <button type="button" className="button button-secondary" onClick={() => void readLink()}>
          {reading ? t("reading") : t("paste")}
        </button>
      </div>
      {linkError ? (
        <p className="field-error" id={`${props.id}-link-error`} role="alert">
          {linkError}
        </p>
      ) : null}
      {locationError ? (
        <p className="field-warning" role="status">
          {locationError}
        </p>
      ) : null}
      <p className="map-picker-coordinates" aria-live="polite">
        {value
          ? t("pinAt", {
              latitude: value.latitude.toFixed(6),
              longitude: value.longitude.toFixed(6),
            })
          : null}
        {value ? (
          <>
            {" "}
            <button type="button" className="button-link" onClick={() => onChange(null)}>
              {t("clear")}
            </button>
          </>
        ) : null}
      </p>
      {props.error ? (
        <p className="field-error" id={`${props.id}-error`}>
          {props.error}
        </p>
      ) : null}
    </fieldset>
  );
}
