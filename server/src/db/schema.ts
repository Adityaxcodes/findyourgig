import {
  pgTable,
  text,
  timestamp,
  uuid,
  doublePrecision,
  varchar,
  numeric,
  date,
  time,
  index,
  uniqueIndex,
  check,
  customType,
  boolean,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const geographyPoint = customType<{ data: string; driverData: string }>({
  dataType() {
    return "geography(Point, 4326)";
  },
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey(),
  fullName: text("full_name").notNull(),
  phone: text("phone").notNull().unique(),
  locationName: text("location_name"),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  profilePhotoUrl: text("profile_photo_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const gigs = pgTable(
  "gigs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    creatorId: uuid("creator_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 150 }).notNull(),
    description: text("description").notNull(),
    category: varchar("category", { length: 60 }).notNull(),
    customCategory: varchar("custom_category", { length: 100 }),
    locationName: varchar("location_name", { length: 255 }).notNull(),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    locationPoint: geographyPoint("location_point"),
    workDate: date("work_date").notNull(),
    startTime: time("start_time").notNull(),
    duration: numeric("duration", { precision: 8, scale: 2 }).notNull(),
    durationUnit: varchar("duration_unit", { length: 10 }).notNull(),
    paymentType: varchar("payment_type", { length: 20 }).notNull(),
    paymentAmount: numeric("payment_amount", { precision: 12, scale: 2 }),
    paymentTerms: text("payment_terms"),
    requiredSkills: text("required_skills").array(),
    experience: text("experience"),
    additionalInstructions: text("additional_instructions"),
    workTimezone: varchar("work_timezone", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    status: varchar("status", { length: 20 }).notNull(),
    isListed: boolean("is_listed").notNull().default(true),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => ({
    creatorIdIdx: index("gigs_creator_id_idx").on(table.creatorId),
    statusIdx: index("gigs_status_idx").on(table.status),
    workDateIdx: index("gigs_work_date_idx").on(table.workDate),
    expiresAtIdx: index("gigs_expires_at_idx").on(table.expiresAt),
    isListedStatusIdx: index("gigs_is_listed_status_idx").on(table.isListed, table.status),
  })
);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gigId: uuid("gig_id")
      .notNull()
      .references(() => gigs.id, { onDelete: "cascade" }),
    creatorId: uuid("creator_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    workerId: uuid("worker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
  },
  (table) => ({
    gigCreatorWorkerUidx: uniqueIndex("conversations_gig_creator_worker_uidx").on(
      table.gigId,
      table.creatorId,
      table.workerId
    ),
    creatorIdIdx: index("conversations_creator_id_idx").on(table.creatorId),
    workerIdIdx: index("conversations_worker_id_idx").on(table.workerId),
    lastMessageAtIdx: index("conversations_last_message_at_idx").on(table.lastMessageAt),
    creatorWorkerDifferentCheck: check(
      "conversations_creator_worker_different",
      sql`${table.creatorId} <> ${table.workerId}`
    ),
  })
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (table) => ({
    convCreatedIdIdx: index("messages_conv_created_id_idx").on(
      table.conversationId,
      table.createdAt,
      table.id
    ),
    convUnreadIdx: index("messages_conv_sender_read_idx").on(
      table.conversationId,
      table.senderId,
      table.readAt
    ),
    bodyLengthCheck: check(
      "messages_body_valid_length",
      sql`char_length(btrim(${table.body})) >= 1 AND char_length(${table.body}) <= 2000`
    ),
  })
);

export type UserProfile = typeof users.$inferSelect;
export type NewUserProfile = typeof users.$inferInsert;
export type Gig = typeof gigs.$inferSelect;
export type NewGig = typeof gigs.$inferInsert;
export type Conversation = typeof conversations.$inferSelect;
export type NewConversation = typeof conversations.$inferInsert;
export type Message = typeof messages.$inferSelect;
export type NewMessage = typeof messages.$inferInsert;
