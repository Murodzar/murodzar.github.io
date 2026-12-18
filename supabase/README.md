# Bazani va Telegram tokenni yopish — qadamlar

Kod tayyor va hozirgi holatda ham ishlaydi. Quyidagi qadamlar Supabase va Telegram'da
qo'lda bajariladi. **Tartibni buzmang.**

## 1. Panel foydalanuvchilarini yaratish
Supabase → Authentication → Users → **Add user → Create new user**
("Auto Confirm User" belgilansin):

| Email | Parol |
|---|---|
| `admin@murodgold.com` | admin panel paroli (hozir kiritadiganingiz) |
| `usta@murodgold.com`  | usta paroli |

Parol kamida 6 belgi bo'lishi kerak. Qisqa bo'lsa — avval panel parolini almashtiring.

Tekshirish: panelga kirib, brauzer konsolida `Supabase Auth:` xatosi chiqmasligi kerak.

## 2. Bazani yopish
Supabase → SQL Editor → `security.sql` faylini to'liq qo'yib **Run**.
Keyin: sayt katalogi va "Buyurtmamni kuzatish" ishlashini, panelda hamma narsa
ko'rinishini tekshiring.

## 3. Eslatma botining kaliti
Bot endi oddiy kalit bilan bazani o'qiy olmaydi. GitHub → `murodzar-reminder` →
Settings → Secrets → Actions → `SUPABASE_KEY` ni **service_role / secret** kalitga
almashtiring (Supabase → Project Settings → API Keys). Bu kalitni hech qayerga
yozmang va hech kimga bermang.

## 4. Telegram tokenini serverga ko'chirish
1. Telegram → @BotFather → `/revoke` → botni tanlang → **yangi token** oling
   (eski token GitHub tarixida qolgan, uni albatta bekor qilish kerak).
2. Supabase → Edge Functions → yangi funksiya **`tg-send`** →
   `functions/tg-send/index.ts` kodini qo'ying → Deploy.
3. Edge Functions → Secrets: `TG_BOT_TOKEN` = yangi token.
4. GitHub `murodzar-reminder` → Secrets: `BOT_TOKEN` = yangi token.
5. `index.html` da `const TG_BOT_TOKEN = '...'` qatorini `const TG_BOT_TOKEN = '';` qiling.
