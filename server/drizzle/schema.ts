import { pgTable, check, integer, varchar, foreignKey, unique, pgPolicy, uuid, text, timestamp, doublePrecision, index, date, time, numeric, pgView } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"



export const spatialRefSys = pgTable("spatial_ref_sys", {
	srid: integer().notNull(),
	authName: varchar("auth_name", { length: 256 }),
	authSrid: integer("auth_srid"),
	srtext: varchar({ length: 2048 }),
	proj4Text: varchar({ length: 2048 }),
}, (table) => [
	check("spatial_ref_sys_srid_check", sql`(srid > 0) AND (srid <= 998999)`),
]);

export const users = pgTable("users", {
	id: uuid().primaryKey().notNull(),
	fullName: text("full_name").notNull(),
	phone: text().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	latitude: doublePrecision(),
	longitude: doublePrecision(),
	profilePhotoUrl: text("profile_photo_url"),
	locationName: text("location_name"),
}, (table) => [
	foreignKey({
			columns: [table.id],
			foreignColumns: [table.id],
			name: "users_id_auth_users_fk"
		}).onDelete("cascade"),
	unique("users_phone_unique").on(table.phone),
	pgPolicy("Users can update their own profile", { as: "permissive", for: "update", to: ["authenticated"], using: sql`(auth.uid() = id)`, withCheck: sql`(auth.uid() = id)`  }),
	pgPolicy("Users can insert their own profile", { as: "permissive", for: "insert", to: ["authenticated"] }),
	pgPolicy("Users can view their own profile", { as: "permissive", for: "select", to: ["authenticated"] }),
]);

export const gigs = pgTable("gigs", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	creatorId: uuid("creator_id").notNull(),
	title: varchar({ length: 150 }).notNull(),
	description: text().notNull(),
	category: varchar({ length: 60 }).notNull(),
	customCategory: varchar("custom_category", { length: 100 }),
	locationName: varchar("location_name", { length: 255 }).notNull(),
	latitude: doublePrecision().notNull(),
	longitude: doublePrecision().notNull(),
	// TODO: failed to parse database type 'geography'
	locationPoint: unknown("location_point"),
	workDate: date("work_date").notNull(),
	startTime: time("start_time").notNull(),
	duration: numeric({ precision: 8, scale:  2 }).notNull(),
	durationUnit: varchar("duration_unit", { length: 10 }).notNull(),
	paymentType: varchar("payment_type", { length: 20 }).notNull(),
	paymentAmount: numeric("payment_amount", { precision: 12, scale:  2 }),
	paymentTerms: text("payment_terms"),
	requiredSkills: text("required_skills").array(),
	experience: text(),
	additionalInstructions: text("additional_instructions"),
	workTimezone: varchar("work_timezone", { length: 64 }).notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'string' }).notNull(),
	status: varchar({ length: 20 }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	deletedAt: timestamp("deleted_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("gigs_creator_id_idx").using("btree", table.creatorId.asc().nullsLast().op("uuid_ops")),
	index("gigs_expires_at_idx").using("btree", table.expiresAt.asc().nullsLast().op("timestamptz_ops")),
	index("gigs_location_point_gist_idx").using("gist", table.locationPoint.asc().nullsLast().op("gist_geography_ops")),
	index("gigs_status_idx").using("btree", table.status.asc().nullsLast().op("text_ops")),
	index("gigs_work_date_idx").using("btree", table.workDate.asc().nullsLast().op("date_ops")),
	foreignKey({
			columns: [table.creatorId],
			foreignColumns: [users.id],
			name: "gigs_creator_id_fk"
		}).onDelete("cascade"),
	pgPolicy("Users can update their own gigs", { as: "permissive", for: "update", to: ["authenticated"], using: sql`(auth.uid() = creator_id)`, withCheck: sql`(auth.uid() = creator_id)`  }),
	pgPolicy("Users can insert their own gigs", { as: "permissive", for: "insert", to: ["authenticated"] }),
	pgPolicy("Users can view open gigs", { as: "permissive", for: "select", to: ["authenticated"] }),
	pgPolicy("Users can view their own gigs", { as: "permissive", for: "select", to: ["authenticated"] }),
	check("gigs_category_other_requires_custom", sql`(((category)::text <> 'OTHER'::text) AND (custom_category IS NULL)) OR (((category)::text = 'OTHER'::text) AND (custom_category IS NOT NULL))`),
	check("gigs_duration_positive", sql`duration > (0)::numeric`),
	check("gigs_duration_unit_valid", sql`(duration_unit)::text = ANY ((ARRAY['HOURS'::character varying, 'DAYS'::character varying])::text[])`),
	check("gigs_payment_amount_nullable_only", sql`(((payment_type)::text = 'NEGOTIABLE'::text) AND (payment_amount IS NULL)) OR (((payment_type)::text <> 'NEGOTIABLE'::text) AND (payment_amount IS NOT NULL))`),
	check("gigs_payment_type_valid", sql`(payment_type)::text = ANY ((ARRAY['FIXED'::character varying, 'HOURLY'::character varying, 'DAILY'::character varying, 'NEGOTIABLE'::character varying])::text[])`),
	check("gigs_status_valid", sql`(status)::text = ANY ((ARRAY['OPEN'::character varying, 'CLOSED'::character varying, 'EXPIRED'::character varying, 'DELETED'::character varying])::text[])`),
]);
export const geographyColumns = pgView("geography_columns", {	// TODO: failed to parse database type 'name'
	fTableCatalog: unknown("f_table_catalog"),
	// TODO: failed to parse database type 'name'
	fTableSchema: unknown("f_table_schema"),
	// TODO: failed to parse database type 'name'
	fTableName: unknown("f_table_name"),
	// TODO: failed to parse database type 'name'
	fGeographyColumn: unknown("f_geography_column"),
	coordDimension: integer("coord_dimension"),
	srid: integer(),
	type: text(),
}).as(sql`SELECT current_database() AS f_table_catalog, n.nspname AS f_table_schema, c.relname AS f_table_name, a.attname AS f_geography_column, postgis_typmod_dims(a.atttypmod) AS coord_dimension, postgis_typmod_srid(a.atttypmod) AS srid, postgis_typmod_type(a.atttypmod) AS type FROM pg_class c, pg_attribute a, pg_type t, pg_namespace n WHERE t.typname = 'geography'::name AND a.attisdropped = false AND a.atttypid = t.oid AND a.attrelid = c.oid AND c.relnamespace = n.oid AND (c.relkind = ANY (ARRAY['r'::"char", 'v'::"char", 'm'::"char", 'f'::"char", 'p'::"char"])) AND NOT pg_is_other_temp_schema(c.relnamespace) AND has_table_privilege(c.oid, 'SELECT'::text)`);

export const geometryColumns = pgView("geometry_columns", {	fTableCatalog: varchar("f_table_catalog", { length: 256 }),
	// TODO: failed to parse database type 'name'
	fTableSchema: unknown("f_table_schema"),
	// TODO: failed to parse database type 'name'
	fTableName: unknown("f_table_name"),
	// TODO: failed to parse database type 'name'
	fGeometryColumn: unknown("f_geometry_column"),
	coordDimension: integer("coord_dimension"),
	srid: integer(),
	type: varchar({ length: 30 }),
}).as(sql`SELECT current_database()::character varying(256) AS f_table_catalog, n.nspname AS f_table_schema, c.relname AS f_table_name, a.attname AS f_geometry_column, COALESCE(postgis_typmod_dims(a.atttypmod), sn.ndims, 2) AS coord_dimension, COALESCE(NULLIF(postgis_typmod_srid(a.atttypmod), 0), sr.srid, 0) AS srid, replace(replace(COALESCE(NULLIF(upper(postgis_typmod_type(a.atttypmod)), 'GEOMETRY'::text), st.type, 'GEOMETRY'::text), 'ZM'::text, ''::text), 'Z'::text, ''::text)::character varying(30) AS type FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid AND NOT a.attisdropped JOIN pg_namespace n ON c.relnamespace = n.oid JOIN pg_type t ON a.atttypid = t.oid LEFT JOIN ( SELECT s.connamespace, s.conrelid, s.conkey, replace(split_part(s.consrc, ''''::text, 2), ')'::text, ''::text) AS type FROM ( SELECT pg_constraint.connamespace, pg_constraint.conrelid, pg_constraint.conkey, pg_get_constraintdef(pg_constraint.oid) AS consrc FROM pg_constraint) s WHERE s.consrc ~~* '%geometrytype(% = %'::text) st ON st.connamespace = n.oid AND st.conrelid = c.oid AND (a.attnum = ANY (st.conkey)) LEFT JOIN ( SELECT s.connamespace, s.conrelid, s.conkey, replace(split_part(s.consrc, ' = '::text, 2), ')'::text, ''::text)::integer AS ndims FROM ( SELECT pg_constraint.connamespace, pg_constraint.conrelid, pg_constraint.conkey, pg_get_constraintdef(pg_constraint.oid) AS consrc FROM pg_constraint) s WHERE s.consrc ~~* '%ndims(% = %'::text) sn ON sn.connamespace = n.oid AND sn.conrelid = c.oid AND (a.attnum = ANY (sn.conkey)) LEFT JOIN ( SELECT s.connamespace, s.conrelid, s.conkey, replace(replace(split_part(s.consrc, ' = '::text, 2), ')'::text, ''::text), '('::text, ''::text)::integer AS srid FROM ( SELECT pg_constraint.connamespace, pg_constraint.conrelid, pg_constraint.conkey, pg_get_constraintdef(pg_constraint.oid) AS consrc FROM pg_constraint) s WHERE s.consrc ~~* '%srid(% = %'::text) sr ON sr.connamespace = n.oid AND sr.conrelid = c.oid AND (a.attnum = ANY (sr.conkey)) WHERE (c.relkind = ANY (ARRAY['r'::"char", 'v'::"char", 'm'::"char", 'f'::"char", 'p'::"char"])) AND NOT c.relname = 'raster_columns'::name AND t.typname = 'geometry'::name AND NOT pg_is_other_temp_schema(c.relnamespace) AND has_table_privilege(c.oid, 'SELECT'::text)`);