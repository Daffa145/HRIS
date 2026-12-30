"use client";

import { useEffect, useRef, useState } from "react";
import { Crosshair, Layers, Loader2, MapPin, Search } from "lucide-react";
import "leaflet/dist/leaflet.css";

interface BranchMapPickerProps {
  latitude: number;
  longitude: number;
  radiusMeters: number;
  onSelectLocation: (coords: {
    latitude: number;
    longitude: number;
    address?: string;
    isResolvingAddress?: boolean;
  }) => void;
}

type MapLayerMode = "street" | "satellite";

const PIN_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" width="28" height="36" viewBox="0 0 28 36" style="display:block;overflow:visible;">
  <path d="M14 1C7.373 1 2 6.373 2 13c0 8.5 12 23 12 23s12-14.5 12-23C26 6.373 20.627 1 14 1z" fill="#0B1120" stroke="#ffffff" stroke-width="2"/>
  <circle cx="14" cy="13" r="4.5" fill="#fbbf24"/>
</svg>
`;

function roundCoord(n: number): number {
  return Number(n.toFixed(6));
}

export function BranchMapPicker({
  latitude,
  longitude,
  radiusMeters,
  onSelectLocation,
}: BranchMapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const markerRef = useRef<import("leaflet").Marker | null>(null);
  const circleRef = useRef<import("leaflet").Circle | null>(null);
  const streetLayerRef = useRef<import("leaflet").TileLayer | null>(null);
  const satelliteLayerRef = useRef<import("leaflet").TileLayer | null>(null);
  const onSelectRef = useRef(onSelectLocation);
  const geocodeAbortRef = useRef<AbortController | null>(null);
  const coordsRef = useRef({ latitude, longitude, radiusMeters });

  const [layerMode, setLayerMode] = useState<MapLayerMode>("street");
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);

  useEffect(() => {
    onSelectRef.current = onSelectLocation;
  }, [onSelectLocation]);

  useEffect(() => {
    coordsRef.current = { latitude, longitude, radiusMeters };
  }, [latitude, longitude, radiusMeters]);

  async function resolveAndEmit(lat: number, lng: number) {
    const cleanLat = roundCoord(lat);
    const cleanLng = roundCoord(lng);

    if (geocodeAbortRef.current) {
      geocodeAbortRef.current.abort();
    }
    const controller = new AbortController();
    geocodeAbortRef.current = controller;

    onSelectRef.current({
      latitude: cleanLat,
      longitude: cleanLng,
      isResolvingAddress: true,
    });

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${cleanLat}&lon=${cleanLng}&accept-language=id`,
        { signal: controller.signal },
      );
      if (!res.ok) throw new Error("Reverse geocode failed");
      const data = await res.json();
      if (!controller.signal.aborted) {
        onSelectRef.current({
          latitude: cleanLat,
          longitude: cleanLng,
          address: typeof data?.display_name === "string" ? data.display_name : undefined,
          isResolvingAddress: false,
        });
      }
    } catch {
      if (!controller.signal.aborted) {
        onSelectRef.current({
          latitude: cleanLat,
          longitude: cleanLng,
          isResolvingAddress: false,
        });
      }
    }
  }

  useEffect(() => {
    let mounted = true;

    async function initMap() {
      const container = containerRef.current;
      if (!container) return;

      const L = await import("leaflet");
      if (!mounted || !containerRef.current) return;

      // Guard against duplicate initialization in StrictMode
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      const el = containerRef.current as HTMLDivElement & { _leaflet_id?: number };
      if (el._leaflet_id) {
        delete el._leaflet_id;
      }

      const initLat = Number.isFinite(coordsRef.current.latitude)
        ? coordsRef.current.latitude
        : -6.2;
      const initLng = Number.isFinite(coordsRef.current.longitude)
        ? coordsRef.current.longitude
        : 106.8;
      const initRadius = Math.max(10, coordsRef.current.radiusMeters || 100);

      const map = L.map(containerRef.current, {
        center: [initLat, initLng],
        zoom: 17,
        maxZoom: 19,
        minZoom: 3,
        zoomSnap: 1,
      });

      const streetLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap",
      });
      const satelliteLayer = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 19,
          attribution: "&copy; Esri",
        },
      );

      streetLayer.addTo(map);
      streetLayerRef.current = streetLayer;
      satelliteLayerRef.current = satelliteLayer;

      // Single geofence circle
      const circle = L.circle([initLat, initLng], {
        radius: initRadius,
        color: "#0f172a",
        weight: 1.5,
        fillColor: "#3b82f6",
        fillOpacity: 0.14,
        interactive: false,
      }).addTo(map);

      // Single draggable pin anchored at exact tip [14, 36]
      const pinIcon = L.divIcon({
        className: "branch-map-pin",
        iconSize: [28, 36],
        iconAnchor: [14, 36],
        html: PIN_SVG,
      });

      const marker = L.marker([initLat, initLng], {
        icon: pinIcon,
        draggable: true,
        autoPan: true,
      }).addTo(map);

      function moveSingleMarker(lat: number, lng: number) {
        marker.setLatLng([lat, lng]);
        circle.setLatLng([lat, lng]);
      }

      map.on("click", (e) => {
        moveSingleMarker(e.latlng.lat, e.latlng.lng);
        void resolveAndEmit(e.latlng.lat, e.latlng.lng);
      });

      marker.on("drag", () => {
        const pos = marker.getLatLng();
        circle.setLatLng(pos);
      });

      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        moveSingleMarker(pos.lat, pos.lng);
        void resolveAndEmit(pos.lat, pos.lng);
      });

      mapRef.current = map;
      markerRef.current = marker;
      circleRef.current = circle;

      setTimeout(() => {
        map.invalidateSize();
      }, 120);
    }

    void initMap();

    return () => {
      mounted = false;
      if (geocodeAbortRef.current) {
        geocodeAbortRef.current.abort();
      }
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      markerRef.current = null;
      circleRef.current = null;
      streetLayerRef.current = null;
      satelliteLayerRef.current = null;
    };
  }, []);

  // Sync external manual input changes (lat/lng/radius) to the single existing marker & circle
  useEffect(() => {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
    if (markerRef.current) {
      markerRef.current.setLatLng([latitude, longitude]);
    }
    if (circleRef.current) {
      circleRef.current.setLatLng([latitude, longitude]);
      circleRef.current.setRadius(Math.max(10, radiusMeters || 100));
    }
  }, [latitude, longitude, radiusMeters]);

  function handleSwitchLayer(mode: MapLayerMode) {
    setLayerMode(mode);
    const map = mapRef.current;
    const street = streetLayerRef.current;
    const sat = satelliteLayerRef.current;
    if (!map || !street || !sat) return;
    if (mode === "satellite") {
      if (map.hasLayer(street)) map.removeLayer(street);
      if (!map.hasLayer(sat)) sat.addTo(map);
    } else {
      if (map.hasLayer(sat)) map.removeLayer(sat);
      if (!map.hasLayer(street)) street.addTo(map);
    }
  }

  async function handleSearchPlace() {
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    setStatusText(null);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&limit=1&accept-language=id`,
      );
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) {
        setStatusText("Lokasi tidak ditemukan. Coba kata kunci lebih spesifik.");
        return;
      }
      const lat = Number(data[0].lat);
      const lon = Number(data[0].lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

      markerRef.current?.setLatLng([lat, lon]);
      circleRef.current?.setLatLng([lat, lon]);
      mapRef.current?.setView([lat, lon], 17);

      onSelectRef.current({
        latitude: roundCoord(lat),
        longitude: roundCoord(lon),
        address: typeof data[0].display_name === "string" ? data[0].display_name : undefined,
        isResolvingAddress: false,
      });
    } catch {
      setStatusText("Gagal mencari lokasi di peta.");
    } finally {
      setSearching(false);
    }
  }

  function handleLocateMe() {
    if (!navigator.geolocation) {
      setStatusText("Browser tidak mendukung deteksi GPS.");
      return;
    }
    setLocating(true);
    setStatusText(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const { latitude: lat, longitude: lng } = pos.coords;
        markerRef.current?.setLatLng([lat, lng]);
        circleRef.current?.setLatLng([lat, lng]);
        mapRef.current?.setView([lat, lng], 18);
        void resolveAndEmit(lat, lng);
      },
      () => {
        setLocating(false);
        setStatusText("Izin GPS ditolak atau sinyal lokasi tidak tersedia.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-48">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleSearchPlace();
              }
            }}
            placeholder="Cari jalan, gedung, atau area cabang..."
            className="w-full rounded-xl border border-slate-300 bg-white py-1.5 pr-16 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void handleSearchPlace()}
            disabled={searching}
            className="absolute top-1/2 right-1 -translate-y-1/2 rounded-lg bg-slate-900 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            {searching ? "..." : "Cari"}
          </button>
        </div>

        <button
          type="button"
          onClick={handleLocateMe}
          disabled={locating}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          title="Gunakan lokasi GPS saat ini"
        >
          {locating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
          ) : (
            <Crosshair className="h-3.5 w-3.5 text-blue-600" />
          )}
          Lokasi Saya
        </button>

        <button
          type="button"
          onClick={() =>
            handleSwitchLayer(layerMode === "street" ? "satellite" : "street")
          }
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          title="Ganti tampilan peta jalan / satelit"
        >
          <Layers className="h-3.5 w-3.5 text-slate-600" />
          {layerMode === "street" ? "Satelit" : "Peta Jalan"}
        </button>
      </div>

      <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
        <div ref={containerRef} className="h-56 w-full z-0" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3 w-3 text-slate-700" />
          Klik di peta atau geser pin untuk menentukan titik cabang.
        </span>
        {statusText && <span className="text-rose-600 font-medium">{statusText}</span>}
      </div>
    </div>
  );
}
