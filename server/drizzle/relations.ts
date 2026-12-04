import { relations } from "drizzle-orm/relations";
import { usersInAuth, users, gigs } from "./schema";

export const usersRelations = relations(users, ({one, many}) => ({
	usersInAuth: one(usersInAuth, {
		fields: [users.id],
		references: [usersInAuth.id]
	}),
	gigs: many(gigs),
}));

export const usersInAuthRelations = relations(usersInAuth, ({many}) => ({
	users: many(users),
}));

export const gigsRelations = relations(gigs, ({one}) => ({
	user: one(users, {
		fields: [gigs.creatorId],
		references: [users.id]
	}),
}));