// Prints a session cookie for a made-up person in the LOCAL database only.
//   node scripts/dev-session.mjs admin@example.com admin "Asha Kumari"
// It writes through `wrangler d1 execute --local`, so it cannot touch production.
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const API = new URL("../workers/api/", import.meta.url);
const [email = "asha@bitmesra.ac.in", role = "attendee", name = "Asha Kumari"] = process.argv.slice(2);
const secret = readFileSync(new URL(".dev.vars", API), "utf8").match(/^APP_SECRET=(.*)$/m)?.[1];
if (!secret) throw new Error("Copy workers/api/.dev.vars.example to workers/api/.dev.vars first.");

const token = randomBytes(32).toString("base64url");
const hash = createHmac("sha256", secret).update(`session:${token}`).digest("base64url");
const isBit = email.endsWith("@bitmesra.ac.in");
const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;
const now = Date.now();
const sql = [
  `INSERT INTO users (id, email, name, phone, college, roll, is_bit, role, created_at) VALUES (${[randomUUID(), email, name, "9876543210", isBit ? "BIT Mesra" : "Ranchi University"].map(quote).join(", ")}, ${isBit ? "'BTECH/10001/24'" : "NULL"}, ${isBit ? 1 : 0}, ${quote(role)}, ${now}) ON CONFLICT (email) DO UPDATE SET role = excluded.role, name = excluded.name`,
  `INSERT INTO sessions (token_hash, user_id, expires_at) SELECT ${quote(hash)}, id, ${now + 86_400_000} FROM users WHERE email = ${quote(email)}`,
].join("; ");
execFileSync("npx", ["wrangler", "d1", "execute", "DB", "--local", "--command", sql], { cwd: API, stdio: ["ignore", "ignore", "inherit"] });
process.stdout.write(`${token}\n`);
