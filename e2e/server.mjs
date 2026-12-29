// Starts the real Worker on an empty local database, with the people from people.ts signed in.
// Playwright runs this before the tests. Everything it writes stays in e2e/.state.
import { execFileSync, spawn } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PEOPLE, PORT, STATE_DIR, TOKENS_FILE } from "./people.ts";

const DAY_MS = 86_400_000;
const api = fileURLToPath(new URL("../workers/api/", import.meta.url));
const state = fileURLToPath(STATE_DIR);
const vars = `${api}.dev.vars`;
if (!existsSync(vars)) copyFileSync(`${api}.dev.vars.example`, vars);
const secret = readFileSync(vars, "utf8").match(/^APP_SECRET=(.*)$/m)?.[1];
if (!secret) throw new Error(`${vars} has no APP_SECRET`);

const quote = (value) => (value === null ? "NULL" : typeof value === "number" ? String(value) : `'${String(value).replaceAll("'", "''")}'`);
const row = (values) => `(${values.map(quote).join(", ")})`;

function seed() {
  const now = Date.now();
  const tokens = {};
  const users = [];
  const sessions = [];
  const log = [];
  const roster = [];
  const hash = (purpose, value) => createHmac("sha256", secret).update(`${purpose}:${value}`).digest("base64url");
  for (const [key, { email, name, role = "attendee", isListed }] of Object.entries(PEOPLE)) {
    const id = randomUUID();
    const token = randomBytes(32).toString("base64url");
    const isBit = email.endsWith("@bitmesra.ac.in");
    tokens[key] = token;
    users.push(row([id, email, name, "9876543210", isBit ? "BIT Mesra" : "Ranchi University", isBit ? "BTECH/10001/24" : null, isBit ? 1 : 0, role, now]));
    log.push(row([id, "Signed up a new crew member with a long description", key, "seeded for the tests", now]));
    sessions.push(row([hash("session", token), id, now + DAY_MS]));
    if (isListed) roster.push(row([hash("roster", email)]));
  }
  writeFileSync(TOKENS_FILE, JSON.stringify(tokens));
  return [
    `INSERT INTO users (id, email, name, phone, college, roll, is_bit, role, created_at) VALUES ${users.join(",\n")};`,
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ${sessions.join(",\n")};`,
    `INSERT INTO roster (email_hash) VALUES ${roster.join(", ")};`,
    `INSERT INTO audit (actor_id, action, target, detail, at) VALUES ${log.join(",\n")};`,
  ].join("\n");
}

rmSync(state, { recursive: true, force: true });
mkdirSync(state, { recursive: true });
const sqlFile = `${state}seed.sql`;
writeFileSync(sqlFile, seed());

const wrangler = (...args) => ["wrangler", ...args, "--persist-to", state];
const env = { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" };
const run = (...args) => execFileSync("npx", wrangler(...args), { cwd: api, env, stdio: ["ignore", "ignore", "inherit"] });
run("d1", "migrations", "apply", "DB", "--local");
run("d1", "execute", "DB", "--local", "--file", sqlFile);

const server = spawn("npx", wrangler("dev", "--port", String(PORT)), { cwd: api, env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
