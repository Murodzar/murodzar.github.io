# Bazani va Telegram tokenni yopish

**Holat (2026-12-27): 1–5-qadamlar bajarildi.** Quyidagilar qayta kerak bo'lsa, yo'riqnoma.

Ilova va sayt kodi tayyor: baza yopilishidan oldin ham, keyin ham ishlaydi.
Tartibni buzmang.

## 1. Ikki foydalanuvchi
Supabase → Authentication → Users → **Add user → Create new user**,
"Auto Confirm User" belgilansin:

- `admin@murodgold.com`
- `usta@murodgold.com`

Parol **yangi** bo'lsin, kamida 10 belgi, ikkisiga ikki xil. Eski panel parollarini
ishlatmang: ularning izi GitHub tarixida qolgan. Panelga faqat shu yangi parollar bilan kiriladi.

## 2. Eslatma botining kaliti
Bazani yopishdan oldin almashtiring, aks holda kunlik eslatma va haftalik nusxa to'xtaydi.
GitHub → `murodzar-reminder` → Settings → Secrets and variables → Actions →
`SUPABASE_KEY` = Supabase → Project Settings → API Keys dagi **secret** kalit.
Bu kalitni boshqa hech qayerga yozmang va hech kimga bermang.

## 3. Bazani yopish
Supabase → SQL Editor → `security.sql` ni to'liq qo'yib **Run**.
Natijada hamma qatorda "yopiq", `catalog` da "faqat ko'rish" chiqishi kerak.
1-qadam bajarilmagan bo'lsa, SQL o'zi to'xtaydi va hech narsa o'zgarmaydi.

Keyin tekshiring: panel yangi parol bilan ochiladi, murodgold.com da katalog va
"Buyurtmam" ishlaydi.

Qo'shimcha: Authentication → Sign In / Providers da "Allow new users to sign up" ni o'chiring.

## 4. Telegram token
Token ochiq kodda va GitHub tarixida turibdi, shuning uchun uni albatta almashtirish kerak.

1. Telegram → @BotFather → `/revoke` → botni tanlang → yangi token.
2. GitHub `murodzar-reminder` → Secrets: `BOT_TOKEN` = yangi token.
3. Supabase → Edge Functions → yangi funksiya `tg-send` →
   `functions/tg-send/index.ts` kodi → Deploy.
4. Edge Functions → Secrets: `TG_BOT_TOKEN` = yangi token.

`index.html` da token yo'q: ilova Telegramga faqat `tg-send` orqali yozadi, u faqat admin va ustani o'tkazadi.
Funksiya o'rnatilganda "Verify JWT" o'chirilgan bo'ladi, kirishni kodning o'zi tekshiradi.

## 5. AI funksiyalari
`ai-katalog` va `ai-group` ham faqat admin va ustani o'tkazadi, aks holda begona odam ularni
ishlatib, Anthropic hisobidan pul yechishi mumkin edi. Kodlari `functions/` papkasida.
Uchala funksiya "Verify JWT" o'chirilgan holda o'rnatiladi: kirishni kodning o'zi tekshiradi.
