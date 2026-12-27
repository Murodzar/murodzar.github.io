// Supabase Edge Function: tg-send
// Telegram bot tokeni shu yerda (serverda) saqlanadi, brauzerga chiqmaydi.
// Faqat panelning ikki foydalanuvchisi va faqat ruxsat berilgan ikki chatga yuboradi.

const TOKEN = (Deno.env.get("TG_BOT_TOKEN") ?? "").trim();
const PANEL = new Set(["admin@murodgold.com", "usta@murodgold.com"]);
const CHATS = new Set(["-1003998737387", "244117895"]);
const METHODS = new Set(["sendMessage", "sendDocument"]);

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Kirish kalitini Supabase Auth'ning o'zi tekshiradi.
// Begona odam o'zi ro'yxatdan o'tib kirgan bo'lsa ham, bu yerdan o'tmaydi.
async function panelUser(req: Request): Promise<boolean> {
  const auth = req.headers.get("Authorization") ?? "";
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth)) return false;
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, {
    headers: { Authorization: auth, apikey: req.headers.get("apikey") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "" },
  });
  if (!r.ok) return false;
  const u = await r.json();
  return PANEL.has(u?.email) && !!u?.email_confirmed_at;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, description: "Faqat POST" }, 405);
  try {
    if (!(await panelUser(req))) return json({ ok: false, description: "Kirish talab qilinadi" }, 401);
    const method = new URL(req.url).searchParams.get("method") ?? "";
    if (!METHODS.has(method)) return json({ ok: false, description: "Ruxsat etilmagan" }, 400);
    if (!TOKEN) return json({ ok: false, description: "TG_BOT_TOKEN saqlanmagan" }, 500);

    const isForm = (req.headers.get("content-type") ?? "").includes("multipart/form-data");
    const data = isForm ? await req.formData() : await req.json();
    const chat = String(isForm ? data.get("chat_id") : data?.chat_id);
    if (!CHATS.has(chat)) return json({ ok: false, description: "Chat ruxsat etilmagan" }, 403);

    const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, isForm
      ? { method: "POST", body: data }
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    return json(await res.json(), res.ok ? 200 : 502);
  } catch {
    // Xato matnida tokenli manzil bo'lishi mumkin, shuning uchun u tashqariga ham, jurnalga ham chiqmaydi
    return json({ ok: false, description: "Server xatosi, qayta urinib ko'ring" }, 500);
  }
});
