# مفكرة الأبحاث الذكية (Research Vault PWA)

منصة أبحاث شخصية عربية (**Local-First / Offline-First PWA**) مبنية بـ **Next.js 16 (App Router) + TypeScript + Tailwind CSS + TipTap v3 + Dexie.js (IndexedDB) + MongoDB (Mongoose & GridFS)**.

## المزايا الأساسية

* **العمل أوفلاين بالكامل (Local-First):** قراءة وتعديل وبحث فوري عبر `IndexedDB (Dexie.js)` مع مزامنة ثنائية الاتجاه (`POST /api/sync`) وحماية غير متلفة للتعارضات (`[نسخة متعارضة]`).
* **محرر بحثي غني (`TipTap`) + شريط تحديد للموبايل:** وضع قراءة محمي من الكيبورد، وضع تعديل، تمييز دلالي بـ 4 ألوان، فهرس تلقائي، نسخ للـ AI، وملاحظات ومصادر مدمجة.
* **مستورد ذكي (`AI-to-JSON`):** تحويل نصوص Gemini / ChatGPT إلى تقارير منسقة ومصادر بشكل حتمي 100%.
* **خزنة وسائط أوفلاين (`GridFS` + `PDF.js`):** رفع مجزأ آمن لـ Vercel حتى `25MB`، ضغط الصور، قارئ PDF داخلي بـ `<canvas>` يعمل أوفلاين على الموبايل، مشغل فيديو مع ملاحظات التوقيت، وبروكسي محمي لحفظ الروابط الخارجية أوفلاين.

---

## التشغيل المحلي

```bash
cp .env.example .env.local
# عدّل MONGODB_URI و JWT_SECRET داخل .env.local
npm install
npm run dev
```

*(اختياري لاستيراد التقارير الثلاثة الأولى في قاعدة البيانات)*:
```bash
npm run seed
```

---

## النشر على Vercel + MongoDB Atlas

### 1. تجهيز MongoDB Atlas
1. أنشئ Cluster مجاني (M0) على **MongoDB Atlas**.
2. من **Database Access** أنشئ مستخدمًا بكلمة مرور قوية بصلاحية `Read and write to any database`.
3. من **Network Access** أضف **`0.0.0.0/0`** (*Allow Access from Anywhere*) لأن عناوين IP الخاصة بدوال Vercel Serverless متغيرة.
4. انسخ رابط الاتصال `mongodb+srv://...`.

### 2. الرفع إلى Vercel
1. ارفع المشروع إلى **GitHub** (تأكد من بقاء `.env.local` خارج Git).
2. من لوحة **Vercel**: اختر **Add New -> Project** واستورد المستودع (Framework: Next.js).
3. في **Environment Variables** أضف المتغيرات التالية لبيئة `Production` (و`Preview` إن رغبت):
   * `MONGODB_URI`: رابط MongoDB Atlas.
   * `MONGODB_DB_NAME`: مثل `research_vault`.
   * `JWT_SECRET`: مفتاح عشوائي قوي من 32+ حرفًا (ولّده بـ `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
4. اضغط **Deploy**.

### 3. التحقق بعد النشر
افتح الرابط التالي بعد انتهاء البناء:
```text
https://YOUR-DOMAIN.vercel.app/api/health
```
يجب أن يعيد `"ok": true` مع `"databaseConnected": true` و`"jwtConfigured": true` (`HTTP 200`).
