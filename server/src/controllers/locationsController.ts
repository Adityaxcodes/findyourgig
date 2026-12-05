import type { Request, Response } from "express";
import { z } from "zod";

const FALLBACK_CITIES = [
  { id: "city-hyderabad", label: "Hyderabad, Telangana, India", latitude: 17.385, longitude: 78.4867 },
  { id: "city-bengaluru", label: "Bengaluru, Karnataka, India", latitude: 12.9716, longitude: 77.5946 },
  { id: "city-mumbai", label: "Mumbai, Maharashtra, India", latitude: 19.076, longitude: 72.8777 },
  { id: "city-delhi", label: "New Delhi, Delhi, India", latitude: 28.6139, longitude: 77.209 },
  { id: "city-chennai", label: "Chennai, Tamil Nadu, India", latitude: 13.0827, longitude: 80.2707 },
  { id: "city-pune", label: "Pune, Maharashtra, India", latitude: 18.5204, longitude: 73.8567 },
  { id: "city-kolkata", label: "Kolkata, West Bengal, India", latitude: 22.5726, longitude: 88.3639 },
  { id: "city-ahmedabad", label: "Ahmedabad, Gujarat, India", latitude: 23.0225, longitude: 72.5714 },
];

const searchQuerySchema = z.object({
  q: z.string().trim().min(2, "Search query must be at least 2 characters.").max(120),
});

const reverseQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

interface NominatimAddress {
  suburb?: string;
  neighbourhood?: string;
  city_district?: string;
  town?: string;
  city?: string;
  state?: string;
  country?: string;
}

function formatReadablePlace(
  address: NominatimAddress | undefined,
  displayName: string | undefined
): string {
  if (address) {
    const parts = [
      address.neighbourhood || address.suburb || address.city_district,
      address.city || address.town,
      address.state,
    ].filter((p): p is string => Boolean(p && p.trim()));

    const uniqueParts = Array.from(new Set(parts));
    if (uniqueParts.length > 0) {
      return uniqueParts.slice(0, 3).join(", ");
    }
  }
  if (displayName) {
    return displayName
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(", ");
  }
  return "Selected Location";
}

export async function searchLocations(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: "Unauthorized." });
    return;
  }

  const parsed = searchQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: parsed.error.issues[0]?.message || "Invalid search query.",
    });
    return;
  }

  const q = parsed.data.q;

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", "6");
    url.searchParams.set("q", q);

    const response = await fetch(url.toString(), {
      headers: {
        "User-Agent": "FindYourGig/1.0 (hyperlocal-marketplace)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(5000),
    });

    if (response.ok) {
      const items = (await response.json()) as Array<{
        place_id?: number;
        lat?: string;
        lon?: string;
        display_name?: string;
        address?: NominatimAddress;
      }>;

      const suggestions = items
        .map((item, idx) => {
          const lat = Number(item.lat);
          const lng = Number(item.lon);
          if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
          return {
            id: String(item.place_id ?? `nom-${idx}`),
            label: formatReadablePlace(item.address, item.display_name),
            latitude: Number(lat.toFixed(6)),
            longitude: Number(lng.toFixed(6)),
          };
        })
        .filter((s): s is NonNullable<typeof s> => s !== null);

      res.status(200).json({
        success: true,
        data: suggestions,
      });
      return;
    }
  } catch {
    // Fall back to local city list if external geocoder is unreachable
  }

  const lower = q.toLowerCase();
  const fallback = FALLBACK_CITIES.filter((c) =>
    c.label.toLowerCase().includes(lower)
  );
  res.status(200).json({
    success: true,
    data: fallback,
  });
}

export async function reverseLocation(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: "Unauthorized." });
    return;
  }

  const parsed = reverseQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: "Invalid coordinates.",
    });
    return;
  }

  const { lat, lng } = parsed.data;

  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lng));

    const response = await fetch(url.toString(), {
      headers: {
        "User-Agent": "FindYourGig/1.0 (hyperlocal-marketplace)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(5000),
    });

    if (response.ok) {
      const data = (await response.json()) as {
        display_name?: string;
        address?: NominatimAddress;
      };
      const label = formatReadablePlace(data.address, data.display_name);
      res.status(200).json({
        success: true,
        data: { label },
      });
      return;
    }
  } catch {
    // Fallback to generic human-readable label (never expose raw coordinates)
  }

  res.status(200).json({
    success: true,
    data: { label: "Current Location" },
  });
}
