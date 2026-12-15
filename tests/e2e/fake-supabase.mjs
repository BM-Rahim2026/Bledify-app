// Stand-in for the parts of Supabase the app uses (PostgREST + GoTrue), on a real Postgres with every migration.
// Requests run as the same roles as in production (anon / authenticated with the user's id / service_role) and
// pass through the same pre-request gate (gate_request), so row-level security and masking really apply.
// Not for production: any password works for existing users, tokens are unsigned.
import http from "node:http";
import { randomUUID } from "node:crypto";
import pg from "pg";

const DB = process.env.E2E_DATABASE_URL || process.env.TEST_DATABASE_URL;
const PORT = Number(process.env.E2E_SUPABASE_PORT || 54321);
const SERVICE_KEY = process.env.E2E_SERVICE_KEY || "e2e-service";
if (!DB) { console.error("E2E_DATABASE_URL (or TEST_DATABASE_URL) is required"); process.exit(1); }

const pool = new pg.Pool({ connectionString: DB, max: 8 });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const token = (sub) => `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.e2e`;
const subOf = (bearer) => {
  try { return JSON.parse(Buffer.from(bearer.split(".")[1], "base64url").toString()).sub ?? null; } catch { return null; }
};
const ident = (s) => { if (!/^[a-z_][a-z0-9_]*$/i.test(s)) throw Object.assign(new Error("bad identifier"), { code: "PGRST100" }); return `"${s}"`; };

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "content-type": "application/json", "access-control-allow-origin": "*", ...headers });
  res.end(body === undefined ? "" : JSON.stringify(body));
}
const pgError = (res, e) => {
  const status = e.code === "42501" ? 403 : e.code === "PGRST116" ? 406 : e.code === "P0002" ? 404 : 400;
  send(res, status, { code: e.code ?? "XX000", message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
};

// --------------------------------------------------------------------------- auth (GoTrue subset)
async function userJson(id) {
  const { rows } = await pool.query(
    "select id, email, raw_user_meta_data, created_at, email_confirmed_at from auth.users where id = $1", [id]);
  const u = rows[0];
  if (!u) return null;
  return { id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: u.email_confirmed_at,
    user_metadata: u.raw_user_meta_data ?? {}, app_metadata: { provider: "email" }, created_at: u.created_at };
}
const session = async (id) => ({ access_token: token(id), token_type: "bearer", expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: id, user: await userJson(id) });

async function auth(req, res, url, body, bearer) {
  const path = url.pathname.replace("/auth/v1", "");
  if (path === "/token") {
    const grant = url.searchParams.get("grant_type");
    if (grant === "refresh_token") {
      const u = await userJson(body.refresh_token);
      return u ? send(res, 200, await session(u.id)) : send(res, 400, { error: "invalid_grant", error_description: "Invalid Refresh Token" });
    }
    const { rows } = await pool.query("select id from auth.users where lower(email) = lower($1)", [body.email ?? ""]);
    if (!rows[0] || !body.password) return send(res, 400, { error: "invalid_grant", error_description: "Invalid login credentials", code: "invalid_credentials" });
    return send(res, 200, await session(rows[0].id));
  }
  if (path === "/signup") {
    const exists = await pool.query("select 1 from auth.users where lower(email) = lower($1)", [body.email ?? ""]);
    if (exists.rowCount) return send(res, 422, { code: "user_already_exists", msg: "User already registered" });
    const id = randomUUID();
    await pool.query(`insert into auth.users (id, email, raw_user_meta_data, created_at, email_confirmed_at)
                      values ($1, lower($2), $3, now(), now())`, [id, body.email, body.data ?? {}]);
    return send(res, 200, await session(id)); // like a project with e-mail confirmation off
  }
  const sub = bearer ? subOf(bearer) : null;
  if (path === "/user" && req.method === "GET") {
    const u = sub ? await userJson(sub) : null;
    return u ? send(res, 200, u) : send(res, 401, { code: "bad_jwt", msg: "invalid JWT" });
  }
  if (path === "/user" && req.method === "PUT") {
    if (!sub) return send(res, 401, { msg: "not signed in" });
    if (body.data) await pool.query("update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}') || $2 where id = $1", [sub, body.data]);
    return send(res, 200, await userJson(sub));
  }
  if (path === "/logout") return send(res, 204);
  if (path === "/recover") return send(res, 200, {});
  return send(res, 404, { msg: `not emulated: ${path}` });
}

// --------------------------------------------------------------------------- REST (PostgREST subset)
const procCache = new Map();
async function procInfo(client, fn) {
  if (procCache.has(fn)) return procCache.get(fn);
  const { rows } = await client.query(`select p.proretset, t.typtype, t.typname from pg_proc p join pg_type t on t.oid = p.prorettype
    where p.pronamespace = 'public'::regnamespace and p.proname = $1 limit 1`, [fn]);
  const info = rows[0] ?? { proretset: false, typtype: "b", typname: "jsonb" };
  procCache.set(fn, info);
  return info;
}

// col=op.value filters → SQL
function filterSql(params, vals) {
  const where = [];
  const one = (col, expr) => {
    const m = /^(not\.)?(eq|neq|gt|gte|lt|lte|like|ilike|in|is)\.(.*)$/s.exec(expr);
    if (!m) return null;
    const [, not, op, raw] = m;
    const c = ident(col);
    let sql;
    if (op === "in") { vals.push(raw.replace(/^\(|\)$/g, "").split(",").map((x) => x.replace(/^"|"$/g, ""))); sql = `${c}::text = any($${vals.length}::text[])`; }
    else if (op === "is") sql = `${c} is ${raw === "null" ? "null" : raw === "true" ? "true" : "false"}`;
    else if (op === "like" || op === "ilike") { vals.push(raw.replace(/\*/g, "%")); sql = `${c}::text ${op} $${vals.length}`; }
    else { vals.push(raw); sql = `${c} ${{ eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" }[op]} $${vals.length}`; }
    return not ? `not (${sql})` : sql;
  };
  for (const [k, v] of params) {
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) continue;
    if (k === "or") {
      const parts = v.replace(/^\(|\)$/g, "").split(",").map((p) => { const i = p.indexOf("."); return one(p.slice(0, i), p.slice(i + 1)); }).filter(Boolean);
      if (parts.length) where.push(`(${parts.join(" or ")})`);
      continue;
    }
    const s = one(k, v);
    if (s) where.push(s);
  }
  return where.length ? ` where ${where.join(" and ")}` : "";
}
const orderSql = (o) => (o ? " order by " + o.split(",").map((x) => {
  const [c, ...mods] = x.split(".");
  return `${ident(c)}${mods.includes("desc") ? " desc" : " asc"}${mods.includes("nullsfirst") ? " nulls first" : mods.includes("nullslast") ? " nulls last" : ""}`;
}).join(", ") : "");

async function rest(req, res, url, body, role, sub) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(`set local role ${role}`);
    if (sub) {
      await client.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)",
        [sub, JSON.stringify({ sub, role })]);
    }
    const rpc = /^\/rest\/v1\/rpc\/(\w+)$/.exec(url.pathname);
    const tbl = /^\/rest\/v1\/(\w+)$/.exec(url.pathname);
    await client.query("select set_config('request.path', $1, true)", [rpc ? `/rpc/${rpc[1]}` : tbl ? `/${tbl[1]}` : url.pathname]);
    if (role !== "service_role") await client.query("select public.gate_request()"); // the production pre-request hook
    const single = (req.headers.accept ?? "").includes("vnd.pgrst.object");
    let out, status = 200, headers = {};

    if (rpc) {
      const args = body && typeof body === "object" ? body : {};
      const names = Object.keys(args).map(ident);
      const vals = Object.values(args).map((v) => (Array.isArray(v) && v.every((x) => x === null || typeof x !== "object") ? v
        : v !== null && typeof v === "object" ? JSON.stringify(v) : v));
      const call = `public.${ident(rpc[1])}(${names.map((n, i) => `${n} => $${i + 1}`).join(", ")})`;
      const info = await procInfo(client, rpc[1]);
      if (info.proretset || info.typtype === "c") {
        const { rows } = await client.query(`select * from ${call}`, vals);
        out = info.proretset ? rows : rows[0] ?? null;
      } else {
        const { rows } = await client.query(`select ${call} as r`, vals);
        out = info.typname === "void" ? null : rows[0].r;
        if (info.typname === "void") status = 200;
      }
    } else if (tbl) {
      const t = `public.${ident(tbl[1])}`;
      const params = [...url.searchParams];
      const vals = [];
      const where = filterSql(params, vals);
      if (req.method === "GET" || req.method === "HEAD") {
        const limit = url.searchParams.get("limit"), offset = url.searchParams.get("offset");
        const { rows } = await client.query(`select * from ${t}${where}${orderSql(url.searchParams.get("order"))}`
          + `${limit ? ` limit ${Number(limit)}` : ""}${offset ? ` offset ${Number(offset)}` : ""}`, vals);
        const counted = (req.headers.prefer ?? "").includes("count=exact")
          ? Number((await client.query(`select count(*) n from ${t}${where}`, vals)).rows[0].n) : rows.length;
        headers["content-range"] = `${rows.length ? `${Number(offset ?? 0)}-${Number(offset ?? 0) + rows.length - 1}` : "*"}/${counted}`;
        out = rows;
        if (req.method === "HEAD") { await client.query("commit"); return send(res, 200, undefined, headers); }
      } else if (req.method === "POST") {
        const list = Array.isArray(body) ? body : [body];
        out = [];
        for (const row of list) {
          const cols = Object.keys(row);
          const v = cols.map((c) => (row[c] !== null && typeof row[c] === "object" && !Array.isArray(row[c]) ? JSON.stringify(row[c]) : row[c]));
          const conflict = url.searchParams.get("on_conflict");
          const prefer = req.headers.prefer ?? "";
          const onConflict = conflict ? (prefer.includes("ignore-duplicates")
            ? ` on conflict (${conflict.split(",").map(ident).join(",")}) do nothing`
            : ` on conflict (${conflict.split(",").map(ident).join(",")}) do update set ${cols.map((c) => `${ident(c)} = excluded.${ident(c)}`).join(", ")}`) : "";
          const { rows } = await client.query(`insert into ${t} (${cols.map(ident).join(",")}) values (${cols.map((_, i) => `$${i + 1}`).join(",")})${onConflict} returning *`, v);
          out.push(...rows);
        }
        status = 201;
      } else if (req.method === "PATCH") {
        const cols = Object.keys(body);
        const n = vals.length;
        vals.push(...cols.map((c) => (body[c] !== null && typeof body[c] === "object" && !Array.isArray(body[c]) ? JSON.stringify(body[c]) : body[c])));
        out = (await client.query(`update ${t} set ${cols.map((c, i) => `${ident(c)} = $${n + i + 1}`).join(", ")}${where} returning *`, vals)).rows;
      } else if (req.method === "DELETE") {
        out = (await client.query(`delete from ${t}${where} returning *`, vals)).rows;
      }
    } else {
      await client.query("rollback");
      return send(res, 404, { message: "not emulated" });
    }
    await client.query("commit");
    if (single && Array.isArray(out)) {
      if (out.length !== 1) return pgError(res, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" });
      out = out[0];
    }
    return send(res, status, out, headers);
  } catch (e) {
    await client.query("rollback").catch(() => {});
    return pgError(res, e);
  } finally {
    client.release();
  }
}

http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") return send(res, 204, undefined, { "access-control-allow-headers": "*", "access-control-allow-methods": "*" });
  let raw = "";
  for await (const c of req) raw += c;
  let body = {};
  try { body = raw ? JSON.parse(raw) : {}; } catch { /* empty */ }
  const url = new URL(req.url, "http://localhost");
  const bearer = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  if (process.env.E2E_DEBUG) console.log(req.method, url.pathname, bearer ? `bearer:${bearer.slice(0, 12)}…` : "no-bearer");
  try {
    if (url.pathname.startsWith("/auth/v1/")) return await auth(req, res, url, body, bearer);
    if (url.pathname.startsWith("/storage/v1/")) return send(res, 200, { Key: "e2e/placeholder" });
    if (url.pathname.startsWith("/rest/v1/")) {
      const sub = subOf(bearer);
      const role = bearer === SERVICE_KEY || req.headers.apikey === SERVICE_KEY ? "service_role" : sub ? "authenticated" : "anon";
      return await rest(req, res, url, body, role, role === "authenticated" ? sub : null);
    }
    send(res, 404, { message: "not emulated" });
  } catch (e) {
    send(res, 500, { message: String(e?.message ?? e) });
  }
}).listen(PORT, () => console.log(`fake supabase on ${PORT}`));
