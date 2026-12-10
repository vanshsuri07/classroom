/**
 * Bootstrap the first admin (or rescue access):
 *   npm run make-admin -- someone@example.com [admin|teacher|student]
 * The person must have registered first. Needs DATABASE_URL in the environment.
 */
import { eq } from "drizzle-orm";

import { db } from "../db/index.js";
import { user } from "../db/schema/index.js";

const [email, role = "admin"] = process.argv.slice(2);

if (!email || !["student", "teacher", "admin"].includes(role)) {
  console.error("Usage: npm run make-admin -- <email> [student|teacher|admin]");
  process.exit(1);
}

const [updated] = await db
  .update(user)
  .set({ role: role as UserRoles })
  .where(eq(user.email, email))
  .returning({ id: user.id, email: user.email, role: user.role });

if (!updated) {
  console.error(`No user found with email ${email}. Register first, then re-run.`);
  process.exit(1);
}

console.log(`Done: ${updated.email} is now ${updated.role}`);
process.exit(0);
