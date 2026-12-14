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
  integer,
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
  phone: text("phone").unique(),
  bio: text("bio"),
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
    workerId: uuid("worker_id").references(() => users.id, { onDelete: "set null" }),
    ownerConfirmedAt: timestamp("owner_confirmed_at", { withTimezone: true }),
    workerConfirmedAt: timestamp("worker_confirmed_at", { withTimezone: true }),
    completionRequestedBy: uuid("completion_requested_by").references(() => users.id, {
      onDelete: "set null",
    }),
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
    workerIdIdx: index("gigs_worker_id_idx").on(table.workerId),
  })
);

export const gigApplications = pgTable(
  "gig_applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gigId: uuid("gig_id")
      .notNull()
      .references(() => gigs.id, { onDelete: "cascade" }),
    workerId: uuid("worker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    note: text("note"),
    status: varchar("status", { length: 20 }).notNull().default("PENDING"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    gigWorkerUidx: uniqueIndex("gig_applications_gig_worker_uidx").on(
      table.gigId,
      table.workerId
    ),
    gigIdIdx: index("gig_applications_gig_id_idx").on(table.gigId),
    workerIdIdx: index("gig_applications_worker_id_idx").on(table.workerId),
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

export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gigId: uuid("gig_id")
      .notNull()
      .references(() => gigs.id, { onDelete: "cascade" }),
    reviewerId: uuid("reviewer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    revieweeId: uuid("reviewee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(),
    comment: text("comment"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    gigReviewerUidx: uniqueIndex("reviews_gig_reviewer_uidx").on(
      table.gigId,
      table.reviewerId
    ),
    revieweeIdIdx: index("reviews_reviewee_id_idx").on(table.revieweeId),
    ratingRangeCheck: check(
      "reviews_rating_range",
      sql`${table.rating} >= 1 AND ${table.rating} <= 5`
    ),
    reviewerNotRevieweeCheck: check(
      "reviews_reviewer_not_reviewee",
      sql`${table.reviewerId} <> ${table.revieweeId}`
    ),
  })
);

export const userBlocks = pgTable(
  "user_blocks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    blockerId: uuid("blocker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    blockedId: uuid("blocked_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    blockerBlockedUidx: uniqueIndex("user_blocks_blocker_blocked_uidx").on(
      table.blockerId,
      table.blockedId
    ),
    blockerIdIdx: index("user_blocks_blocker_id_idx").on(table.blockerId),
    blockedIdIdx: index("user_blocks_blocked_id_idx").on(table.blockedId),
    noSelfBlockCheck: check(
      "user_blocks_no_self_block",
      sql`${table.blockerId} <> ${table.blockedId}`
    ),
  })
);

export const userReports = pgTable(
  "user_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reportedUserId: uuid("reported_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    gigId: uuid("gig_id").references(() => gigs.id, { onDelete: "set null" }),
    conversationId: uuid("conversation_id").references(() => conversations.id, {
      onDelete: "set null",
    }),
    reason: varchar("reason", { length: 40 }).notNull(),
    description: text("description"),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    reporterIdIdx: index("user_reports_reporter_id_idx").on(table.reporterId),
    reportedUserIdIdx: index("user_reports_reported_user_id_idx").on(
      table.reportedUserId
    ),
    noSelfReportCheck: check(
      "user_reports_no_self_report",
      sql`${table.reporterId} <> ${table.reportedUserId}`
    ),
  })
);

export const oauthEmailVerifications = pgTable(
  "oauth_email_verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    email: text("email").notNull(),
    sessionId: text("session_id").notNull(),
    otpSentAt: timestamp("otp_sent_at", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    userSessionUidx: uniqueIndex("oauth_email_verifications_user_session_unique").on(
      table.userId,
      table.sessionId
    ),
    userSessionIdx: index("oauth_email_verifications_user_session_idx").on(
      table.userId,
      table.sessionId
    ),
  })
);

export type UserProfile = typeof users.$inferSelect;
export type NewUserProfile = typeof users.$inferInsert;
export type Gig = typeof gigs.$inferSelect;
export type NewGig = typeof gigs.$inferInsert;
export type GigApplication = typeof gigApplications.$inferSelect;
export type NewGigApplication = typeof gigApplications.$inferInsert;
export type Review = typeof reviews.$inferSelect;
export type NewReview = typeof reviews.$inferInsert;
export type UserBlock = typeof userBlocks.$inferSelect;
export type UserReport = typeof userReports.$inferSelect;
export type Conversation = typeof conversations.$inferSelect;
export type NewConversation = typeof conversations.$inferInsert;
export type Message = typeof messages.$inferSelect;
export type NewMessage = typeof messages.$inferInsert;
