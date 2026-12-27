// Supabase Edge Function: tg-send
// Telegram bot tokeni shu yerda (serverda) saqlanadi, brauzerga chiqmaydi.
//   sendMessage: admin yoki usta guruhga (yoki Murodning chatiga) matn yuboradi.
//   backup: faqat admin. Nusxani serverning o'zi yig'ib, Murodning chatiga yuboradi, telefon katta faylni tashimaydi.

const TOKEN = (Deno.env.get("TG_BOT_TOKEN") ?? "").trim();
const BAZA = Deno.env.get("SUPABASE_URL");
const ADMIN = "admin@murodgold.com";
const PANEL = new Set([ADMIN, "usta@murodgold.com"]);
const BACKUP_CHAT = "244117895";
const CHATS = new Set(["-1003998737387", BACKUP_CHAT]);
const TABLES = ["orders", "remont", "xarid", "qarz", "catalog", "notes"];

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Matni ilovaga ko'rsatsa bo'ladigan xato. Qolgan xatolarda tokenli manzil bo'lishi mumkin, ular chiqarilmaydi.
class Xato extends Error {}

const kalit = (req: Request) => ({
  Authorization: req.headers.get("Authorization") ?? "",
  apikey: req.headers.get("apikey") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "",
});

// Kirish kalitini Supabase Auth'ning o'zi tekshiradi.
// Begona odam o'zi ro'yxatdan o'tib kirgan bo'lsa ham, bu yerdan o'tmaydi.
async function panelUser(req: Request): Promise<string> {
  const h = kalit(req);
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(h.Authorization)) return "";
  const r = await fetch(`${BAZA}/auth/v1/user`, { headers: h });
  if (!r.ok) return "";
  const u = await r.json();
  return PANEL.has(u?.email) && u?.email_confirmed_at ? u.email : "";
}

// Jadvalni chaqirgan odamning o'z ruxsati bilan o'qiydi, alohida maxfiy kalit kerak emas
async function oqi(req: Request, jadval: string): Promise<unknown[]> {
  const qatorlar: unknown[] = [];
  while (true) {
    const r = await fetch(
      `${BAZA}/rest/v1/${jadval}?select=*&order=created_at.desc,id.asc&limit=1000&offset=${qatorlar.length}`,
      { headers: kalit(req) },
    );
    if (!r.ok) throw new Xato(`${jadval} jadvali o'qilmadi (${r.status})`);
    const sahifa = await r.json();
    qatorlar.push(...sahifa);
    if (sahifa.length < 1000) return qatorlar;
  }
}

async function backup(req: Request): Promise<Response> {
  const [orders, remont, xarid, qarz, catalog, notes] = await Promise.all(TABLES.map((t) => oqi(req, t)));
  const hozir = new Date();
  const sana = new Date(hozir.getTime() + 5 * 3600_000).toISOString().slice(0, 10); // Toshkent vaqti
  const nusxa = { exported_at: hozir.toISOString(), version: "1.0", data: { orders, remont, xarid, qarz, catalog, notes } };
  const fd = new FormData();
  fd.append("chat_id", BACKUP_CHAT);
  fd.append("document", new Blob([JSON.stringify(nusxa)], { type: "application/json" }), `murad-jewellery-backup-${sana}.json`);
  fd.append(
    "caption",
    `💾 Murad Jewellery Backup\n📅 ${sana}\n\n📦 Buyurtmalar: ${orders.length}\n🔧 Remont: ${remont.length}\n` +
      `🥇 Xarid: ${xarid.length}\n💰 Qarz: ${qarz.length}\n🏺 Katalog: ${catalog.length}\n📝 Yozuvlar: ${notes.length}`,
  );
  return await fetch(`https://api.telegram.org/bot${TOKEN}/sendDocument`, { method: "POST", body: fd });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, description: "Faqat POST" }, 405);
  try {
    const kim = await panelUser(req);
    if (!kim) return json({ ok: false, description: "Kirish talab qilinadi" }, 401);
    if (!TOKEN) return json({ ok: false, description: "TG_BOT_TOKEN saqlanmagan" }, 500);

    let res: Response;
    const method = new URL(req.url).searchParams.get("method") ?? "";
    if (method === "backup") {
      if (kim !== ADMIN) return json({ ok: false, description: "Nusxani faqat admin oladi" }, 403);
      res = await backup(req);
    } else if (method === "sendMessage") {
      const data = await req.json();
      if (!CHATS.has(String(data?.chat_id))) return json({ ok: false, description: "Chat ruxsat etilmagan" }, 403);
      res = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    } else return json({ ok: false, description: "Ruxsat etilmagan" }, 400);

    if (res.ok) return json({ ok: true });
    const j = await res.json().catch(() => ({}));
    return json({ ok: false, description: `Telegram: ${j?.description ?? res.status}` }, 502);
  } catch (e) {
    return json({ ok: false, description: e instanceof Xato ? e.message : "Server xatosi, qayta urinib ko'ring" }, 500);
  }
});
