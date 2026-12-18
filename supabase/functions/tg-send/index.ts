// Supabase Edge Function: tg-send
// Telegram bot tokeni shu yerda (serverda) saqlanadi, brauzerga chiqmaydi.
// Faqat admin panelga kirgan foydalanuvchi va faqat ruxsat berilgan chatlarga yuboradi.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const TOKEN = Deno.env.get("TG_BOT_TOKEN")!;
const ALLOWED_CHATS = (Deno.env.get("TG_ALLOWED_CHATS") ?? "-1003998737387,244117895").split(",").map((s) => s.trim());
const METHODS = new Set(["sendMessage", "sendDocument"]);

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, description: "Method not allowed" }, 405);

  // Kirgan foydalanuvchini tekshirish
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
  const { data: u, error: ue } = await sb.auth.getUser(jwt);
  if (ue || !u?.user) return json({ ok: false, description: "Kirish talab qilinadi" }, 401);

  const method = new URL(req.url).searchParams.get("method") ?? "";
  if (!METHODS.has(method)) return json({ ok: false, description: "Ruxsat etilmagan" }, 400);

  const tgUrl = `https://api.telegram.org/bot${TOKEN}/${method}`;
  const ct = req.headers.get("content-type") ?? "";
  let res: Response;
  if (ct.includes("multipart/form-data")) {
    const fd = await req.formData();
    if (!ALLOWED_CHATS.includes(String(fd.get("chat_id")))) return json({ ok: false, description: "Chat ruxsat etilmagan" }, 403);
    res = await fetch(tgUrl, { method: "POST", body: fd });
  } else {
    const body = await req.json();
    if (!ALLOWED_CHATS.includes(String(body.chat_id))) return json({ ok: false, description: "Chat ruxsat etilmagan" }, 403);
    res = await fetch(tgUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  }
  return json(await res.json(), res.ok ? 200 : 502);
});
