// Login for JobPulse.
//
// Anyone can create an account. Each account has its own CV, preferences, saved jobs and notifications;
// the jobs themselves are shared. The FIRST account becomes the admin: it takes over the data that already
// exists (the placeholder user from before there were accounts) and looks after sources and link imports.
//
// Passwords: hashed with scrypt (built into Node) and a random salt — never stored as typed.
// Sessions: a random token in an HttpOnly cookie (JavaScript in the page can't read it);
//           the database only keeps the token's SHA-256.
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt, isNotNull, lt, sql } from "drizzle-orm";
import { db } from "../db/client";
import { sessions, users } from "../db/schema";
import { currentUserId } from "./currentUser";

const scrypt = promisify(scryptCb) as (password: string, salt: Buffer, keylen: number, options: object) => Promise<Buffer>;

// ---------- passwords ----------

const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LENGTH = 64;
export const MIN_PASSWORD_LENGTH = 10;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, KEY_LENGTH, SCRYPT);
  return `scrypt$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltText, hashText] = stored.split("$");
  if (scheme !== "scrypt" || !saltText || !hashText) return false;
  const expected = Buffer.from(hashText, "base64url");
  const actual = await scrypt(password, Buffer.from(saltText, "base64url"), expected.length, SCRYPT);
  // constant-time comparison, so response time doesn't leak how much of the hash matched
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// ---------- sessions ----------

export const SESSION_COOKIE = "jp_session";
export const SESSION_DAYS = 30;

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

export async function createSession(userId: number, userAgent: string | null): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.insert(sessions).values({
    userId,
    tokenHash: sha256(token),
    userAgent: userAgent?.slice(0, 300) ?? null,
    expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000),
  });
  return token;
}

export type SessionUser = { id: number; email: string; name: string | null; isAdmin: boolean };

export async function userForSession(token: string): Promise<SessionUser | null> {
  const [row] = await db
    .select({ sessionId: sessions.id, lastSeenAt: sessions.lastSeenAt, id: users.id, email: users.email, name: users.name, isAdmin: users.isAdmin })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, sql`now()`)))
    .limit(1);
  if (!row) return null;
  // note activity at most once an hour (not on every request)
  if (Date.now() - row.lastSeenAt.getTime() > 3_600_000) {
    await db.update(sessions).set({ lastSeenAt: new Date() }).where(eq(sessions.id, row.sessionId));
  }
  return { id: row.id, email: row.email, name: row.name, isAdmin: row.isAdmin };
}

export async function deleteSession(token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
}

export async function deleteExpiredSessions(): Promise<void> {
  await db.delete(sessions).where(lt(sessions.expiresAt, sql`now()`));
}

// ---------- accounts ----------

export class AuthError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

// true until the first account (the admin) exists
export async function setupRequired(): Promise<boolean> {
  const [owner] = await db.select({ id: users.id }).from(users).where(isNotNull(users.passwordHash)).limit(1);
  return !owner;
}

const EMAIL_TAKEN = "This email is already used. Log in instead.";

// The first account takes over the placeholder user (who owns the data made before there were accounts)
// and becomes the admin; every later one is a new, empty user.
export async function createAccount(email: string, password: string, name: string | null): Promise<number> {
  const passwordHash = await hashPassword(password);
  if (await setupRequired()) {
    const userId = await currentUserId();
    const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
    if (taken && taken.id !== userId) throw new AuthError(EMAIL_TAKEN, 409);
    await db.update(users).set({ email, name, passwordHash, isAdmin: true }).where(eq(users.id, userId));
    return userId;
  }
  const [created] = await db.insert(users).values({ email, name, passwordHash }).onConflictDoNothing().returning({ id: users.id });
  if (!created) throw new AuthError(EMAIL_TAKEN, 409);
  return created.id;
}

// Deletes the account and everything that is only theirs (CV, preferences, saved jobs, devices, sessions:
// the database removes those with the user). Asks for the password again, so a forgotten open browser isn't enough.
export async function deleteAccount(userId: number, password: string): Promise<void> {
  const [user] = await db.select({ passwordHash: users.passwordHash, isAdmin: users.isAdmin }).from(users).where(eq(users.id, userId));
  if (!user?.passwordHash || !(await verifyPassword(password, user.passwordHash))) throw new AuthError("Wrong password.", 401);
  if (user.isAdmin) throw new AuthError("The admin account can't be deleted: it looks after the job sources.", 409);
  await db.delete(users).where(eq(users.id, userId));
}

export async function checkLogin(email: string, password: string): Promise<number | null> {
  const [user] = await db.select({ id: users.id, passwordHash: users.passwordHash }).from(users).where(eq(users.email, email));
  // still run a hash when the user doesn't exist, so "wrong email" and "wrong password" take the same time
  const ok = await verifyPassword(password, user?.passwordHash ?? "scrypt$AAAAAAAAAAAAAAAAAAAAAA$" + "A".repeat(86));
  return user && user.passwordHash && ok ? user.id : null;
}

// ---------- brute-force protection ----------
// Max 10 failed logins per address per 15 minutes, and max 50 in total from everyone
// (kept in memory; resets when the server restarts). The total cap matters on a host behind
// proxies, where the visitor's address can be faked: guessing stays far too slow either way.

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;
const MAX_TOTAL_FAILURES = 50;
const TOTAL = "*all*";
const failures = new Map<string, { count: number; resetAt: number }>();

function minutesBlocked(key: string, max: number): number {
  const entry = failures.get(key);
  if (!entry || entry.resetAt < Date.now()) return 0;
  return entry.count >= max ? Math.ceil((entry.resetAt - Date.now()) / 60_000) : 0;
}

// ---------- sign-up limits ----------
// Max 5 new accounts per address per hour, and 50 per hour from everyone (in memory), so a script can't fill
// the free database with fake accounts.
const SIGNUP_WINDOW_MS = 60 * 60 * 1000;
const MAX_SIGNUPS = 5;
const MAX_TOTAL_SIGNUPS = 50;
const signups = new Map<string, { count: number; resetAt: number }>();

export function signupBlocked(ip: string): number {
  const wait = (key: string, max: number) => {
    const entry = signups.get(key);
    if (!entry || entry.resetAt < Date.now() || entry.count < max) return 0;
    return Math.ceil((entry.resetAt - Date.now()) / 60_000);
  };
  return Math.max(wait(ip, MAX_SIGNUPS), wait(TOTAL, MAX_TOTAL_SIGNUPS));
}

export function recordSignup(ip: string): void {
  for (const key of [ip, TOTAL]) {
    const entry = signups.get(key);
    if (!entry || entry.resetAt < Date.now()) signups.set(key, { count: 1, resetAt: Date.now() + SIGNUP_WINDOW_MS });
    else entry.count++;
  }
}

export function loginBlocked(ip: string): number {
  return Math.max(minutesBlocked(ip, MAX_FAILURES), minutesBlocked(TOTAL, MAX_TOTAL_FAILURES));
}

function bump(key: string): void {
  const entry = failures.get(key);
  if (!entry || entry.resetAt < Date.now()) failures.set(key, { count: 1, resetAt: Date.now() + WINDOW_MS });
  else entry.count++;
}

export function recordFailure(ip: string): void {
  bump(ip);
  bump(TOTAL);
}

export function clearFailures(ip: string): void {
  failures.delete(ip);
}

// ---------- cookies ----------

export function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

// Secure (HTTPS-only) cookies once the site is online; plain http://localhost needs them off.
const SECURE_COOKIES = process.env.COOKIE_SECURE === "true" || process.env.NODE_ENV === "production";

export function sessionCookie(token: string): string {
  return [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_DAYS * 86_400}`,
    ...(SECURE_COOKIES ? ["Secure"] : []),
  ].join("; ");
}

export function clearedCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${SECURE_COOKIES ? "; Secure" : ""}`;
}
