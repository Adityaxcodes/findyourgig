export const GIG_CATEGORIES = [
  "DELIVERY_LOGISTICS",
  "EVENT_ASSISTANCE",
  "HOUSEHOLD_WORK",
  "CLEANING",
  "CONSTRUCTION_LABOUR",
  "RETAIL_SALES",
  "FOOD_HOSPITALITY",
  "TECHNICAL_IT",
  "EDUCATION_TUTORING",
  "OFFICE_ADMINISTRATIVE",
  "PHOTOGRAPHY_MEDIA",
  "OTHER",
] as const;

export type GigCategory = (typeof GIG_CATEGORIES)[number];

export const GIG_CATEGORY_LABELS: Record<GigCategory, string> = {
  DELIVERY_LOGISTICS: "Delivery & Logistics",
  EVENT_ASSISTANCE: "Event Assistance",
  HOUSEHOLD_WORK: "Household Work",
  CLEANING: "Cleaning",
  CONSTRUCTION_LABOUR: "Construction & Labour",
  RETAIL_SALES: "Retail & Sales",
  FOOD_HOSPITALITY: "Food & Hospitality",
  TECHNICAL_IT: "Technical & IT",
  EDUCATION_TUTORING: "Education & Tutoring",
  OFFICE_ADMINISTRATIVE: "Office & Administrative",
  PHOTOGRAPHY_MEDIA: "Photography & Media",
  OTHER: "Other",
};

export const DURATION_UNITS = ["HOURS", "DAYS"] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];

export const PAYMENT_TYPES = ["FIXED", "HOURLY", "DAILY", "NEGOTIABLE"] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

export const GIG_STATUSES = ["OPEN", "CLOSED", "EXPIRED", "DELETED", "IN_PROGRESS", "REMOVED", "COMPLETED"] as const;
export type GigStatus = (typeof GIG_STATUSES)[number];

export const DISCOVERABLE_STATUSES = ["OPEN", "IN_PROGRESS"] as const;
export type DiscoverableStatus = (typeof DISCOVERABLE_STATUSES)[number];
