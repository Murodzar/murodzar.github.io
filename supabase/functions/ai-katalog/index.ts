// Supabase Edge Function: ai-katalog
// Rasmga qarab buyum nomi, turi, kategoriyasi va tavsifini yozadi.
// Tool use (schema) bilan — enum'lar majburlanadi, JSON ishonchli.
// API kalit serverda. Joylash: supabase/functions/ai-katalog/index.ts

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ITEM_TYPES = ["uzuk", "bilaguzuk", "sirg'a", "zanjir", "kulon", "marjon", "komplekt", "zargarlik buyumi"];
const CATEGORIES = ["Erkaklar", "Ayollar", "Kelin-Kuyov", "Komplekt", "Boshqa"];

const TOOL = {
  name: "save_catalog_item",
  description: "Zargarlik buyumining katalog ma'lumotlarini saqlaydi.",
  input_schema: {
    type: "object",
    properties: {
      name: { type: "string", description: "2-4 ta oddiy, haqiqiy o'zbekcha so'zdan iborat nom" },
      item_type: { type: "string", enum: ITEM_TYPES, description: "Buyum turi" },
      category: { type: "string", enum: CATEGORIES, description: "Kim uchun mo'ljallangan" },
      description: { type: "string", description: "Bitta tabiiy o'zbekcha gap" },
    },
    required: ["name", "item_type", "category", "description"],
  },
};

const SYSTEM = `Sen professional zargarlik katalogi muharririsan. Rasmga qarab buyumni tasvirlaysan.
Faqat save_catalog_item asbobini chaqir.

QOIDALAR:
- item_type: faqat ruxsat etilgan ro'yxatdan. Buyum turini diqqat bilan aniqla:
  barmoqqa = uzuk, bilakka = bilaguzuk, quloqqa = sirg'a, bo'yinga zanjir = zanjir, osma = kulon, marvarid tizma = marjon, to'plam = komplekt.
  Agar aniq bilinmasa = "zargarlik buyumi". "uzuk" deb taxmin qilma.
- name: 2-4 ta SODDA, haqiqiy o'zbekcha so'z. Sun'iy yoki o'ylab topilgan so'z ISHLATMA.
  Yaxshi: "Naqshli oltin uzuk", "Toshli sirg'a", "Nozik oltin zanjir", "To'qima oltin uzuk".
- Rang, proba, vazn, narx yoki brendni O'YLAB TOPMA. Rasmda ko'rinmaydigan narsani yozma.
- description: bitta tabiiy gap, faqat ko'rinishni tasvirla.`;

// Faqat panelning ikki foydalanuvchisi chaqira oladi: begona odam hisobdan pul sarflay olmaydi.
// Kirish kalitini Supabase Auth'ning o'zi tekshiradi.
const PANEL = new Set(["admin@murodgold.com", "usta@murodgold.com"]);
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    if (!(await panelUser(req))) return json({ error: "Kirish talab qilinadi" }, 401);

    const { image_base64, media_type } = await req.json();
    if (!image_base64) return json({ error: "image_base64 yo'q" }, 400);

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5",
        max_tokens: 400,
        temperature: 0,
        system: SYSTEM,
        tools: [TOOL],
        tool_choice: { type: "tool", name: "save_catalog_item" },
        messages: [{
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: media_type || "image/webp", data: image_base64 } },
            { type: "text", text: "Shu buyumni katalog uchun tasvirlab, asbobni chaqir." },
          ],
        }],
      }),
    });

    const data = await res.json();
    if (!res.ok) return json({ error: data.error?.message || "API xato" }, 500);

    const toolUse = (data.content || []).find((b: any) => b.type === "tool_use");
    if (!toolUse) return json({ error: "Natija topilmadi" }, 500);
    const o = toolUse.input || {};

    // Xavfsizlik: enum'larni qayta tekshiramiz
    if (!ITEM_TYPES.includes(o.item_type)) o.item_type = "zargarlik buyumi";
    if (!CATEGORIES.includes(o.category)) o.category = "Boshqa";

    return json({
      name: String(o.name || "").slice(0, 80),
      item_type: o.item_type,
      category: o.category,
      description: String(o.description || "").slice(0, 200),
    });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
