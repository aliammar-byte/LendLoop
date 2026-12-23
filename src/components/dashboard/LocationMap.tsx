"use client";

import "leaflet/dist/leaflet.css";

import { useEffect, useRef, useState } from "react";
import type { PickupPin } from "@/lib/pickupLocation";

export default function LocationMap({
  pin,
  onChange,
}: {
  pin: PickupPin;
  onChange?: (pin: PickupPin) => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const change = useRef(onChange);
  const [error, setError] = useState(false);
  useEffect(() => {
    change.current = onChange;
  }, [onChange]);
  useEffect(() => {
    if (!element.current) return;
    let disposed = false;
    let map: import("leaflet").Map | undefined;
    void import("leaflet")
      .then((leaflet) => {
        if (disposed || !element.current) return;
        map = leaflet
          .map(element.current, { scrollWheelZoom: false })
          .setView([pin.latitude, pin.longitude], 14);
        leaflet
          .tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution:
              '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
            maxZoom: 19,
          })
          .on("tileerror", () => setError(true))
          .addTo(map);
        const marker = leaflet
          .marker([pin.latitude, pin.longitude], {
            draggable: Boolean(change.current),
            icon: leaflet.divIcon({
              className: "location-marker",
              html: '<span aria-hidden="true"></span>',
            }),
          })
          .addTo(map);
        marker.on("dragend", () => {
          const point = marker.getLatLng();
          change.current?.({ latitude: point.lat, longitude: point.lng, label: pin.label });
        });
        map.on("click", (event: import("leaflet").LeafletMouseEvent) => {
          if (change.current)
            change.current({
              latitude: event.latlng.lat,
              longitude: event.latlng.lng,
              label: pin.label,
            });
        });
      })
      .catch(() => setError(true));
    return () => {
      disposed = true;
      map?.remove();
    };
  }, [pin.latitude, pin.longitude, pin.label]);
  return (
    <div>
      <div ref={element} className="location-map" aria-label="Pickup location map" />
      {error ? (
        <p role="status">Map tiles could not load. Coordinates and map links remain available.</p>
      ) : null}
    </div>
  );
}
