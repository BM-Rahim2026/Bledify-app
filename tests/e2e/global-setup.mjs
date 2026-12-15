// Rebuilds the e2e database: Supabase stub, every migration, then the fixtures.
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

export default async function globalSetup() {
  const url = process.env.E2E_DATABASE_URL || process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("Set E2E_DATABASE_URL (or TEST_DATABASE_URL) to an empty scratch database.");
  const root = path.resolve(import.meta.dirname, "../..");
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  await db.query("set client_min_messages = warning");
  await db.query("drop schema if exists public cascade; drop schema if exists auth cascade; drop schema if exists storage cascade; create schema public;");
  await db.query(fs.readFileSync(path.join(root, "supabase/tests/supabase_stub.sql"), "utf8"));
  const dir = path.join(root, "supabase/migrations");
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    await db.query(fs.readFileSync(path.join(dir, f), "utf8"));
  }
  await db.query(fs.readFileSync(path.join(root, "tests/e2e/seed.sql"), "utf8"));
  await db.end();
}
