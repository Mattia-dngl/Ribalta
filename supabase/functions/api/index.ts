import postgres from "npm:postgres@3.4.7";
import { makeApi } from "./server/api.js";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3, idle_timeout: 20 });
const api = makeApi(sql);
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, apikey, authorization", "access-control-allow-methods": "POST, OPTIONS", "access-control-max-age": "86400" };
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const now = Date.now(), text = req.method === "POST" ? await req.text() : "";
  let b = null; try { if (text.length < 20000) b = JSON.parse(text); } catch { /* richiesta non valida */ }
  return Response.json(await api(b, (req.headers.get("x-forwarded-for") || "").split(",")[0].trim(), now), { headers: cors });
});
