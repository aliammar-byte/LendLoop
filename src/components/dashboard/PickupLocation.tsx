"use client";

import dynamic from "next/dynamic";
import { useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { mapLinks } from "@/lib/pickupLocation";

const LocationMap = dynamic(() => import("./LocationMap"), {
  ssr: false,
  loading: () => <p role="status">Loading map…</p>,
});

export function PickupLocation({ toolId }: { toolId: Id<"tools"> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="pickup-location">
      <button className="text-button" type="button" onClick={() => setOpen(!open)}>
        {open ? "Hide pickup location" : "View pickup location"}
      </button>
      {open ? <PickupLocationDetails toolId={toolId} /> : null}
    </div>
  );
}

function PickupLocationDetails({ toolId }: { toolId: Id<"tools"> }) {
  const pin = useQuery(api.tools.privateLocation, { toolId });
  const [message, setMessage] = useState("");
  if (pin === undefined) return <p role="status">Loading pickup location…</p>;
  if (!pin) return <p>Pickup pin is unavailable.</p>;
  const links = mapLinks(pin);
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(links.google);
      setMessage("Location link copied.");
    } catch {
      setMessage("Copy the location link from the field below.");
    }
  }
  async function share() {
    if (!navigator.share) return copyLink();
    try {
      await navigator.share({ title: "Pickup location", url: links.google });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copyLink();
    }
  }
  return (
    <div className="pickup-location-details">
      {pin.label ? <p>{pin.label}</p> : null}
      <p>
        Coordinates: {pin.latitude.toFixed(6)}, {pin.longitude.toFixed(6)}
      </p>
      <LocationMap pin={pin} />
      <div className="location-actions">
        <a href={links.google} target="_blank" rel="noopener noreferrer">
          Open in Google Maps
        </a>
        <a href={links.apple} target="_blank" rel="noopener noreferrer">
          Open in Apple Maps
        </a>
        <button type="button" className="text-button" onClick={share}>
          Share Location
        </button>
        <button type="button" className="text-button" onClick={copyLink}>
          Copy Location Link
        </button>
      </div>
      <label className="visually-hidden" htmlFor={`location-link-${toolId}`}>
        Location link
      </label>
      <input
        id={`location-link-${toolId}`}
        className="location-link"
        readOnly
        value={links.google}
        onFocus={(event) => event.currentTarget.select()}
      />
      <p role="status">{message}</p>
    </div>
  );
}
