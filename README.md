# Easy Course

واجهة HTML وJavaScript وTailwind CSS 4. تنسيقات التخطيط تبدأ بـ `tw:` في
`index.html`، والمؤثرات والألوان والاستجابة للشاشات في `style.css`.

## النشر من GitHub على Vercel

1. فكّ ضغط الأرشيف وارفع محتوياته إلى مستودع جديد. تأكد أن `index.html` و`package.json` و`vercel.json` ومجلد `api` في جذر المستودع.
2. في Vercel اختر **Add New → Project** ثم **Import** للمستودع.
3. اختر **Vite** واترك مجلد الجذر كما هو. أمر البناء `pnpm build` والمخرجات `dist`.
4. لتفعيل الذكاء الاصطناعي أضف `GEMINI_API_KEY` في **Environment Variables**. لا تضع المفتاح في GitHub أو في ملفات الواجهة. تأكد أن النموذج في `DEFAULT_AI_SETTINGS.model` متاح لحسابك ويدعم Gemini Interactions.
5. اضغط **Deploy**. بعد تغيير متغيرات البيئة أعد النشر. اختبر رفع PDF نصّي والتلخيص.

ارفع المشروع كاملًا وليس `dist` فقط، لأن `/api/gemini` دالة Vercel مستقلة.
قبل إتاحة الدالة للجمهور اضبط حدود الاستخدام والتكلفة لدى المزوّد وقواعد تحديد الطلبات على Vercel.

## التشغيل محليًا

استخدم Node.js 22.12 أو أحدث ضمن الإصدار 22 وpnpm 10.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

للتأكد من إصدار الإنتاج شغّل `pnpm build` ثم `pnpm preview`.
خادم Vite وحده يعرض الواجهة ولا يشغّل دوال Vercel.
تُحفظ التفضيلات والسجل في المتصفح. تخصيص الهوية محلي وكلمة فتحه في `config.js` ليست حماية إدارية.
