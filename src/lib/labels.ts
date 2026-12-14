const CATEGORY_LABELS: Record<string, string> = {
  "power-tools": "Power Tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  "hand-tools": "Hand Tools",
  other: "Other",
};

const CONDITION_LABELS: Record<string, string> = {
  "like-new": "Like New",
  good: "Good",
  fair: "Fair",
};

export function categoryLabel(value: string): string {
  return CATEGORY_LABELS[value] ?? "Other";
}

export function conditionLabel(value: string): string {
  return CONDITION_LABELS[value] ?? value;
}

export function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(timestamp);
}

export function formatRelativeDate(timestamp: number, now = Date.now()): string {
  const dayDelta = Math.round((timestamp - now) / 86_400_000);
  return new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(dayDelta, "day");
}
