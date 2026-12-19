/**
 * ملف الإعدادات المركزي للمنصة (config.js)
 * -------------------------------------------------
 * لتغيير اسم الموقع أو الألوان أو قائمة الجامعات أو الثيم،
 * يكفي تعديل القيم هنا فقط دون الحاجة للمساس بباقي الكود.
 */

const SITE_CONFIG = {
  // اسم الموقع والشعار النصي (يُقرأ في كل الصفحات وعنوان المتصفح)
  siteName: "Easy Course",
  siteShortMark: "E",
  tagline: {
    ar: "حوّل محاضراتك PDF إلى ملخصات ذكية واختبارات تفاعلية في ثوانٍ",
    fr: "Transformez vos cours PDF en résumés intelligents et quiz interactifs",
    en: "Turn your PDF lectures into smart summaries and interactive quizzes"
  },

  // اللغة الافتراضية عند أول زيارة ('ar' | 'fr' | 'en')
  defaultLang: "ar",

  // الوضع الافتراضي ('light' | 'dark')
  defaultColorMode: "light",

  // الخط المستخدم في المنصة
  fontFamily: "'IBM Plex Sans Arabic', 'Plus Jakarta Sans', 'Cairo', 'Segoe UI', system-ui, -apple-system, sans-serif",

  // ألوان الثيم الأساسي (أزرق فاتح في الوضع المشرق مع أزرق داكن متوازن)
  theme: {
    primary: "#0284c7",     // أزرق سماوي مشرق
    secondary: "#1e3a8a",   // أزرق داكن متوازن
    accent: "#38bdf8",      // أزرق فاتح للتمييز والشارات
    background: "#dbeafe",  // خلفية زرقاء فاتحة واضحة ومريحة
    surface: "#eff6ff",     // بطاقات بدرجة أزرق فاتح ناعم
    text: "#0f1e3a",        // نص أزرق كحلي داكن
    muted: "#334e7b",       // نص ثانوي أزرق داكن هادئ
    radius: "14px"          // استدارة الحواف
  },

  // كلمة سر فتح لوحة التخصيص المخفية (بالإضافة للضغط المطوّل على الشعار)
  adminPassword: "vote2026",

  // رابط حساب إنستاغرام المعروض في تذييل الموقع
  instagramUrl: "https://www.instagram.com/abdou.kino?knvt=MWlpNmFjMWhmNWc0bw=="
};

/**
 * ثلاث ثيمات جاهزة بديلة (حسب نتيجة تصويت إنستغرام)
 * يمكن تفعيل أي منها بنقرة واحدة من لوحة التخصيص المخفية
 * أو نسخ قيمها إلى SITE_CONFIG.theme أعلاه.
 */
const PRESET_THEMES = {
  // الثيم 1: الأزرق الأكاديمي (الافتراضي)
  academicBlue: {
    label: {
      ar: "الأزرق الأكاديمي",
      fr: "Bleu Académique",
      en: "Academic Blue"
    },
    theme: {
      primary: "#0284c7",
      secondary: "#1e3a8a",
      accent: "#38bdf8",
      background: "#dbeafe",
      surface: "#eff6ff",
      text: "#0f1e3a",
      muted: "#334e7b",
      radius: "14px"
    }
  },

  // الثيم 2: البنفسجي الإبداعي (تصويت الشباب)
  vibrantViolet: {
    label: {
      ar: "البنفسجي الإبداعي",
      fr: "Violet Créatif",
      en: "Vibrant Violet"
    },
    theme: {
      primary: "#7c3aed",
      secondary: "#db2777",
      accent: "#06b6d4",
      background: "#faf5ff",
      surface: "#ffffff",
      text: "#1e1b4b",
      muted: "#5b5478",
      radius: "18px"
    }
  },

  // الثيم 3: الأخضر الطبيعي الهادئ (تركيز طويل)
  emeraldFocus: {
    label: {
      ar: "الزمردي للتركيز",
      fr: "Émeraude Focus",
      en: "Emerald Focus"
    },
    theme: {
      primary: "#059669",
      secondary: "#0284c7",
      accent: "#ea580c",
      background: "#f0fdf4",
      surface: "#ffffff",
      text: "#064e3b",
      muted: "#3f6255",
      radius: "12px"
    }
  },

  // الثيم 4: الدافئ الكلاسيكي (طابع الكتب والمراجع)
  warmSunset: {
    label: {
      ar: "الكهرماني الدافئ",
      fr: "Ambre Classique",
      en: "Warm Amber"
    },
    theme: {
      primary: "#d97706",
      secondary: "#b91c1c",
      accent: "#2563eb",
      background: "#fffbeb",
      surface: "#ffffff",
      text: "#292524",
      muted: "#57534e",
      radius: "10px"
    }
  }
};

/**
 * قائمة الجامعات وأنماط الأسئلة الخاصة بكل جامعة.
 * قابلة للتعديل والإضافة بسهولة دون تغيير منطق التطبيق.
 */
const UNIVERSITIES_CONFIG = [
  {
    id: "bac",
    name: {
      ar: "البكالوريا (BAC)",
      fr: "Baccalauréat (BAC)",
      en: "Baccalaureate (BAC)"
    },
    focus: "bac",
    styleLabel: {
      ar: "منهجية امتحان البكالوريا (تحليل، تمارين نموذجية، ومصطلحات)",
      fr: "Méthodologie du Baccalauréat (analyse, exercices types et concepts)",
      en: "Baccalaureate exam style (analysis, standard exercises & key concepts)"
    },
    promptInstruction:
      "Adapt to Baccalaureate (BAC) exam standards: clear structured methodology, core definitions, step-by-step problem solving, and official exam-style questions."
  },
  {
    id: "lycee",
    name: {
      ar: "التعليم الثانوي (Lycée)",
      fr: "Lycée (Enseignement secondaire)",
      en: "High School (Lycée)"
    },
    focus: "lycee",
    styleLabel: {
      ar: "تركيز على الفهم المنهجي وتمارين الطور الثانوي",
      fr: "Focus sur la compréhension méthodique et exercices du lycée",
      en: "Focus on structured comprehension & high school exercises"
    },
    promptInstruction:
      "Adapt to High School (Lycée) level: clear explanations, key concepts, and progressive comprehension and application questions."
  },
  {
    id: "cem",
    name: {
      ar: "التعليم المتوسط (BEM / المتوسط)",
      fr: "Collège / BEM (Enseignement moyen)",
      en: "Middle School (BEM)"
    },
    focus: "cem",
    styleLabel: {
      ar: "تبسيط المفاهيم وأسئلة شهادة التعليم المتوسط",
      fr: "Concepts simplifiés et préparation au BEM",
      en: "Simplified concepts & middle school (BEM) exam preparation"
    },
    promptInstruction:
      "Adapt to Middle School (CEM / BEM) level: clear, accessible language, foundational definitions, and direct comprehension questions suitable for BEM students."
  },
  {
    id: "algiers1",
    name: {
      ar: "جامعة الجزائر 1 (بن يوسف بن خدة)",
      fr: "Université d'Alger 1 (Benyoucef Benkhedda)",
      en: "University of Algiers 1"
    },
    focus: "definitions",
    styleLabel: {
      ar: "تركيز على التعريفات والمفاهيم الأساسية",
      fr: "Focus sur les définitions et concepts clés",
      en: "Focus on definitions & core concepts"
    },
    promptInstruction:
      "Focus on exact academic definitions, foundational terminology, classifications, and conceptual distinctions typical of University of Algiers 1 exams."
  },
  {
    id: "usthb",
    name: {
      ar: "جامعة العلوم والتكنولوجيا هواري بومدين (USTHB)",
      fr: "USTHB (Bab Ezzouar)",
      en: "USTHB (University of Science & Technology)"
    },
    focus: "applied",
    styleLabel: {
      ar: "تركيز على الحالات التطبيقية والتحليل العلمي",
      fr: "Focus sur les cas pratiques et l'analyse scientifique",
      en: "Focus on applied cases & scientific analysis"
    },
    promptInstruction:
      "Emphasize applied problem-solving, mechanisms, cause-and-effect relationships, formulas/processes, and practical scenarios typical of USTHB exams."
  },
  {
    id: "esi",
    name: {
      ar: "المدرسة الوطنية العليا للإعلام الآلي (ESI)",
      fr: "École Nationale Supérieure d'Informatique (ESI)",
      en: "Higher National School of Computer Science (ESI)"
    },
    focus: "analytical",
    styleLabel: {
      ar: "تركيز على الاستنتاج الدقيق والمقارنة التقنية",
      fr: "Focus sur le raisonnement technique et comparatif",
      en: "Focus on technical reasoning & comparisons"
    },
    promptInstruction:
      "Generate rigorous analytical questions comparing methods, edge cases, architecture, and precise technical reasoning."
  },
  {
    id: "oran1",
    name: {
      ar: "جامعة وهران 1 (أحمد بن بلة)",
      fr: "Université d'Oran 1 (Ahmed Ben Bella)",
      en: "University of Oran 1"
    },
    focus: "comprehensive",
    styleLabel: {
      ar: "توازن بين الفهم النظري والتطبيق",
      fr: "Équilibre entre théorie et application",
      en: "Balanced theory & application"
    },
    promptInstruction:
      "Balance conceptual understanding with real-world examples and structured recall."
  },
  {
    id: "constantine1",
    name: {
      ar: "جامعة الإخوة منتوري قسنطينة 1",
      fr: "Université Frères Mentouri Constantine 1",
      en: "University of Constantine 1"
    },
    focus: "definitions",
    styleLabel: {
      ar: "تركيز على المصطلحات والاستيعاب المنهجي",
      fr: "Focus sur la terminologie et la méthodologie",
      en: "Focus on terminology & structured comprehension"
    },
    promptInstruction:
      "Prioritize structured terminology, key dates/principles, and clear conceptual recall."
  }
];

/**
 * الإعدادات الافتراضية لواجهة الذكاء الاصطناعي
 * -------------------------------------------------
 * عند تفعيل useSharedApi: true يعمل الموقع بمفتاح Gemini API واحد مركزي
 * لجميع الزوار دون أن يُطلب من كل مستخدم إدخال مفتاحه الخاص.
 * ضع مفتاحك من Google AI Studio في حقل apiKey أدناه.
 * تنبيه أمني: عند نشر الموقع للعموم، قيّد المفتاح من Google Cloud / AI Studio
 * بنطاق موقعك (HTTP Referrer) أو استخدم وسيطاً خلفياً لحماية المفتاح.
 */
const DEFAULT_AI_SETTINGS = {
  useSharedApi: true,
  provider: "gemini", // 'gemini' | 'openai' | 'custom'
  apiKey: "",         // يُحفظ المفتاح في متغير البيئة GEMINI_API_KEY على الخادم (مثل Vercel) لحمايته
  model: "gemini-3.8-flash",
  endpoint: "/api/gemini"
};
