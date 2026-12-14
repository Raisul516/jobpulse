// Forgot a password? Gives the account a new random password, prints it once, and logs it out everywhere.
//   npm run reset-password -- someone@example.com
// Runs against DATABASE_URL (backend/.env), so it works for the online database too when that is set.
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { hashPassword } from "../lib/auth";
import { db, pool } from "./client";
import { sessions, users } from "./schema";

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error("Usage: npm run reset-password -- someone@example.com");
  const password = randomBytes(12).toString("base64url");
  const [user] = await db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.email, email)).returning({ id: users.id });
  if (!user) throw new Error(`No account with the email ${email}`);
  await db.delete(sessions).where(eq(sessions.userId, user.id));
  console.log(`New password for ${email}: ${password}`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
