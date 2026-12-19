// m-reader private sync. Every request must carry the library's secret code (made by the first device, about 148 random bits).
// Only the code's SHA-256 fingerprint is stored. The browser never gets database or storage rights.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED = ["https://ovrwelm.github.io", "http://localhost:8150"];
const MAX_FILE = 50 * 1024 * 1024, MAX_ALL = 800 * 1024 * 1024, PAGE = 200;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const bucket = db.storage.from("sync");
const KEY = /^([0-9a-f]{64}|sample-[a-z]{1,20})$/;

async function sha256(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const h = {
    "Access-Control-Allow-Origin": origin && ALLOWED.includes(origin) ? origin : ALLOWED[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin", "Content-Type": "application/json",
  };
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: h });
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);
  // deno-lint-ignore no-explicit-any
  let p: any;
  try { p = await req.json(); } catch { return reply({ error: "Bad request" }, 400); }
  const code = String(p?.code ?? "");
  if (!/^[a-z0-9]{30}$/.test(code)) return reply({ error: "That sync code isn’t complete." }, 403);
  const code_sha256 = await sha256(code);

  try {
    if (p.action === "create") {
      const { error } = await db.from("sync_library").insert({ code_sha256 });
      if (error?.code === "23505") return reply({ error: "Sync isn’t open to everyone yet. If this is your own second device, join with the code from your first one." }, 409);
      if (error) throw error;
      return reply({ ok: true });
    }
    const { data: lib, error: le } = await db.from("sync_library").select("id").eq("code_sha256", code_sha256).maybeSingle();
    if (le) throw le;
    if (!lib) { await new Promise((r) => setTimeout(r, 400)); return reply({ error: "That sync code isn’t right." }, 403); }
    const key = String(p.key ?? "");
    if (p.action !== "sync" && p.action !== "check" && !KEY.test(key)) return reply({ error: "Bad request" }, 400);

    switch (p.action) {
      case "check": return reply({ ok: true });

      // saves this device's changes, then returns everything newer than `since` (including whatever beat a refused change)
      case "sync": {
        for (const c of (Array.isArray(p.push) ? p.push : []).slice(0, 20)) {
          if (!KEY.test(String(c?.key)) || !c.data || typeof c.data !== "object" || JSON.stringify(c.data).length > 500_000) continue;
          const { data, error } = await db.rpc("sync_push", { p_lib: lib.id, p_key: c.key, p_expect: Number(c.expect) || 0, p_data: c.data });
          if (error) { console.error("push", error); continue; }
          if (data?.drop) await bucket.remove([data.drop]);
        }
        const { data, error } = await db.from("sync_books").select("key,rev,data,file").eq("lib", lib.id).gt("rev", Number(p.since) || 0).order("rev").limit(PAGE);
        if (error) throw error;
        return reply({ rows: data.map((r) => ({ ...r, file: !!r.file })), more: data.length === PAGE });
      }

      case "upload": {
        const size = Number(p.size);
        if (!(size > 0) || size > MAX_FILE) return reply({ error: "Books over 50 MB stay on this device.", full: true }, 413);
        const { data: all, error } = await db.from("sync_books").select("size").eq("lib", lib.id).not("size", "is", null);
        if (error) throw error;
        if (all.reduce((a, b) => a + Number(b.size), size) > MAX_ALL) return reply({ error: "The online copy is full, so new books stay on this device.", full: true }, 413);
        const path = `${lib.id}/${crypto.randomUUID()}`;
        const u = await bucket.createSignedUploadUrl(path);
        if (u.error) throw u.error;
        return reply({ path, url: u.data.signedUrl });
      }

      case "file": {
        const path = String(p.path ?? ""), [dir, name] = path.split("/");
        if (dir !== lib.id || !/^[0-9a-f-]{36}$/.test(name ?? "")) return reply({ error: "Bad request" }, 400);
        const { data: info } = await bucket.info(path);
        if (!info) return reply({ error: "The book didn’t arrive. It will be sent again." }, 400);
        const cover = typeof p.cover === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.cover) && p.cover.length < 600_000 ? p.cover : null;
        const { data: ok, error } = await db.rpc("sync_file", { p_lib: lib.id, p_key: key, p_path: path, p_size: info.size, p_cover: cover });
        if (error) throw error;
        if (!ok) {   // another device was first, or the book was removed; keep the file only if it is the one in use
          const { data: cur, error: ce } = await db.from("sync_books").select("file").eq("lib", lib.id).eq("key", key).maybeSingle();
          if (ce) throw ce;
          if (cur?.file !== path) await bucket.remove([path]);
        }
        return reply({ ok: true });
      }

      case "download": {
        const { data: row, error } = await db.from("sync_books").select("file,cover").eq("lib", lib.id).eq("key", key).maybeSingle();
        if (error) throw error;
        if (!row?.file) return reply({ error: "That book is no longer online." }, 404);
        const s = await bucket.createSignedUrl(row.file, 600);
        if (s.error) throw s.error;
        return reply({ url: s.data.signedUrl, cover: row.cover });
      }
      default: return reply({ error: "Unknown action" }, 400);
    }
  } catch (e) {
    console.error(e);
    return reply({ error: "Sync had a problem. It will try again by itself." }, 500);
  }
});
