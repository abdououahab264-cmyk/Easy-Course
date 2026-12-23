/**
 * التطبيق الرئيسي للمنصة التعليمية التفاعلية (app.js)
 * ---------------------------------------------------------
 * الهيكل المعماري مفصول بوضوح إلى:
 * 1. StorageManager  : إدارة localStorage بأمان عبر try/catch
 * 2. ThemeManager    : إدارة الثيم والألوان الديناميكية ولوحة التخصيص المخفية
 * 3. I18nManager     : تبديل اللغات والاتجاه RTL/LTR فوراً
 * 4. PdfExtractor    : استخراج النص من ملفات PDF عبر pdf.js
 * 5. ContentEngine   : دالة generateContent(text, options) بوضعين (AI + محلي)
 * 6. QuizManager     : مركز الاختبارات والتصحيح الفوري/النهائي والبطاقات
 * 7. ResultsHistory  : التقويم من 100% ومراجعة الأخطاء والسجل الشخصي
 */

import { SITE_CONFIG, PRESET_THEMES, UNIVERSITIES_CONFIG, DEFAULT_AI_SETTINGS } from './config.js';
import { TRANSLATIONS, getTranslation } from './i18n.js';

/* =========================================================
   أدوات مساعدة عامة
   ========================================================= */
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showToast(message) {
  const toastEl = document.getElementById("toast");
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toastEl.classList.add("hidden");
  }, 3000);
}

/* =========================================================
   1. طبقة التخزين المحلي (StorageManager)
   ========================================================= */
const STORAGE_KEYS = {
  LANG: "smartlecture_lang",
  COLOR_MODE: "smartlecture_color_mode",
  REDUCE_MOTION: "smartlecture_reduce_motion",
  BRAND_OVERRIDE: "smartlecture_brand_override",
  AI_SETTINGS: "smartlecture_ai_settings",
  HISTORY: "smartlecture_history"
};

const StorageManager = {
  get(key, fallback = null) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      console.warn("فشل القراءة من localStorage:", err);
      return fallback;
    }
  },

  set(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.warn("فشل الكتابة إلى localStorage:", err);
      return false;
    }
  },

  remove(key) {
    try {
      window.localStorage.removeItem(key);
      return true;
    } catch (err) {
      console.warn("فشل الحذف من localStorage:", err);
      return false;
    }
  }
};

/* =========================================================
   الحالة العامة للتطبيق
   ========================================================= */
const AppState = {
  lang: SITE_CONFIG.defaultLang || "ar",
  colorMode: SITE_CONFIG.defaultColorMode || "light",
  brandConfig: null,
  aiSettings: { ...DEFAULT_AI_SETTINGS },
  selectedFile: null,
  currentLecture: null, // المحاضرة النشطة حالياً (تحتوي summary, mcq, tf, flashcards...)
  quizSession: null,    // جلسة الاختبار الحالية
  lastResults: null     // نتائج آخر اختبار
};

/* =========================================================
   2. طبقة الثيم والتخصيص الديناميكي (ThemeManager)
   ========================================================= */
const ThemeManager = {
  init() {
    const savedBrand = StorageManager.get(STORAGE_KEYS.BRAND_OVERRIDE, null);
    AppState.brandConfig = this.mergeConfig(SITE_CONFIG, savedBrand);

    const savedMode = StorageManager.get(STORAGE_KEYS.COLOR_MODE, SITE_CONFIG.defaultColorMode);
    AppState.colorMode = savedMode === "dark" ? "dark" : "light";

    this.applyBrand(AppState.brandConfig);
    this.applyColorMode(AppState.colorMode);
    this.bindHiddenPanelEvents();
  },

  mergeConfig(base, override) {
    const clean = {
      siteName: base.siteName,
      siteShortMark: base.siteShortMark,
      fontFamily: base.fontFamily,
      theme: { ...base.theme }
    };
    if (override && typeof override === "object") {
      if (typeof override.siteName === "string" && override.siteName.trim()) {
        clean.siteName = override.siteName.trim();
        clean.siteShortMark = clean.siteName.charAt(0);
      }
      if (override.theme && typeof override.theme === "object") {
        clean.theme = { ...clean.theme, ...override.theme };
      }
    }
    return clean;
  },

  // حقن ألوان config كمتغيرات CSS على :root
  applyBrand(cfg) {
    const root = document.documentElement;
    const t = cfg.theme;

    root.style.setProperty("--color-primary", t.primary);
    root.style.setProperty("--color-secondary", t.secondary);
    root.style.setProperty("--color-accent", t.accent);
    if (AppState.colorMode !== "dark") {
      root.style.setProperty("--color-bg", t.background);
      root.style.setProperty("--color-surface", t.surface || "#ffffff");
      root.style.setProperty("--color-text", t.text);
      root.style.setProperty("--color-muted", t.muted || "#475569");
    }
    root.style.setProperty("--radius", t.radius || "14px");
    root.style.setProperty("--font-family", cfg.fontFamily || SITE_CONFIG.fontFamily);

    // تحديث عنوان المتصفح والشعار والتذييل ديناميكياً من siteName
    document.title = cfg.siteName;
    const brandNameEl = document.getElementById("brand-name");
    const brandMarkEl = document.getElementById("brand-mark");
    const footerNameEl = document.getElementById("footer-site-name");
    if (brandNameEl) brandNameEl.textContent = cfg.siteName;
    if (brandMarkEl) brandMarkEl.textContent = cfg.siteShortMark || cfg.siteName.charAt(0);
    if (footerNameEl) footerNameEl.textContent = `© ${new Date().getFullYear()} ${cfg.siteName}`;
    const footerIgEl = document.getElementById("footer-instagram-link");
    if (footerIgEl && SITE_CONFIG.instagramUrl) footerIgEl.href = SITE_CONFIG.instagramUrl;
  },

  applyColorMode(mode) {
    AppState.colorMode = mode;
    const root = document.documentElement;
    if (mode === "dark") {
      root.setAttribute("data-color-mode", "dark");
      // في الوضع الداكن نزيل التغطية الثابتة للخلفية والنص لتعمل ألوان الداكن بسلاسة
      root.style.removeProperty("--color-bg");
      root.style.removeProperty("--color-surface");
      root.style.removeProperty("--color-text");
      root.style.removeProperty("--color-muted");
    } else {
      root.removeAttribute("data-color-mode");
      this.applyBrand(AppState.brandConfig);
    }

    StorageManager.set(STORAGE_KEYS.COLOR_MODE, mode);
  },

  toggleColorMode() {
    this.applyColorMode(AppState.colorMode === "dark" ? "light" : "dark");
  },

  openBrandPanel() {
    this.populateBrandPanel();
    openModal("modal-brand-panel");
  },

  populateBrandPanel() {
    const cfg = AppState.brandConfig;
    document.getElementById("brand-input-name").value = cfg.siteName;
    document.getElementById("brand-input-primary").value = cfg.theme.primary;
    document.getElementById("brand-input-secondary").value = cfg.theme.secondary;
    document.getElementById("brand-input-accent").value = cfg.theme.accent;
    document.getElementById("brand-input-bg").value = cfg.theme.background;
    document.getElementById("brand-input-text").value = cfg.theme.text;
    document.getElementById("brand-input-radius").value = parseInt(cfg.theme.radius, 10) || 14;

    // عرض الثيمات الجاهزة (للتصويت)
    const presetsContainer = document.getElementById("brand-presets-list");
    presetsContainer.innerHTML = "";
    Object.entries(PRESET_THEMES).forEach(([key, preset]) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "preset-btn";
      const label = preset.label[AppState.lang] || preset.label.ar;
      btn.innerHTML = `
        <span>${escapeHtml(label)}</span>
        <div class="preset-swatches">
          <span class="swatch" style="background:${escapeHtml(preset.theme.primary)}"></span>
          <span class="swatch" style="background:${escapeHtml(preset.theme.secondary)}"></span>
          <span class="swatch" style="background:${escapeHtml(preset.theme.accent)}"></span>
          <span class="swatch" style="background:${escapeHtml(preset.theme.background)}"></span>
        </div>
      `;
      btn.addEventListener("click", () => {
        AppState.brandConfig.theme = { ...AppState.brandConfig.theme, ...preset.theme };
        if (AppState.colorMode === "dark") this.applyColorMode("light");
        this.applyBrand(AppState.brandConfig);
        this.populateBrandPanel();
      });
      presetsContainer.appendChild(btn);
    });
  },

  bindHiddenPanelEvents() {
    // 1) الفتح بالضغط المطول على الشعار (700 مللي ثانية)
    const logoBtn = document.getElementById("brand-logo-btn");
    let holdTimer = null;

    const startHold = () => {
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => {
        this.openBrandPanel();
      }, 700);
    };
    const cancelHold = () => clearTimeout(holdTimer);

    logoBtn.addEventListener("pointerdown", startHold);
    logoBtn.addEventListener("pointerup", cancelHold);
    logoBtn.addEventListener("pointerleave", cancelHold);
    logoBtn.addEventListener("pointercancel", cancelHold);

    // 2) الفتح بكلمة سر (من الزر المخفي في التذييل أو Ctrl+Shift+B)
    const openAuthModal = () => {
      document.getElementById("brand-password-input").value = "";
      document.getElementById("brand-auth-error").classList.add("hidden");
      openModal("modal-brand-auth");
    };

    document.getElementById("open-brand-password-btn").addEventListener("click", openAuthModal);
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        openAuthModal();
      }
    });

    const tryUnlock = () => {
      const entered = document.getElementById("brand-password-input").value;
      if (entered === SITE_CONFIG.adminPassword) {
        closeModal("modal-brand-auth");
        this.openBrandPanel();
      } else {
        document.getElementById("brand-auth-error").classList.remove("hidden");
      }
    };

    document.getElementById("brand-unlock-btn").addEventListener("click", tryUnlock);
    document.getElementById("brand-password-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") tryUnlock();
    });

    // 3) المعاينة الحية عند تعديل أي حقل في لوحة التخصيص
    const liveInputs = [
      "brand-input-name",
      "brand-input-primary",
      "brand-input-secondary",
      "brand-input-accent",
      "brand-input-bg",
      "brand-input-text",
      "brand-input-radius"
    ];

    liveInputs.forEach((id) => {
      document.getElementById(id).addEventListener("input", () => {
        const nameVal = document.getElementById("brand-input-name").value.trim() || SITE_CONFIG.siteName;
        AppState.brandConfig.siteName = nameVal;
        AppState.brandConfig.siteShortMark = nameVal.charAt(0);
        AppState.brandConfig.theme.primary = document.getElementById("brand-input-primary").value;
        AppState.brandConfig.theme.secondary = document.getElementById("brand-input-secondary").value;
        AppState.brandConfig.theme.accent = document.getElementById("brand-input-accent").value;
        AppState.brandConfig.theme.background = document.getElementById("brand-input-bg").value;
        AppState.brandConfig.theme.text = document.getElementById("brand-input-text").value;
        AppState.brandConfig.theme.radius = `${document.getElementById("brand-input-radius").value}px`;
        if (AppState.colorMode === "dark") this.applyColorMode("light");
        this.applyBrand(AppState.brandConfig);
      });
    });

    // حفظ التخصيص محلياً
    document.getElementById("brand-save-btn").addEventListener("click", () => {
      StorageManager.set(STORAGE_KEYS.BRAND_OVERRIDE, {
        siteName: AppState.brandConfig.siteName,
        theme: AppState.brandConfig.theme
      });
      showToast(getTranslation(AppState.lang, "settings.savedToast"));
      closeModal("modal-brand-panel");
    });

    // استعادة الإعدادات الأصلية من config.js
    document.getElementById("brand-reset-btn").addEventListener("click", () => {
      StorageManager.remove(STORAGE_KEYS.BRAND_OVERRIDE);
      AppState.brandConfig = this.mergeConfig(SITE_CONFIG, null);
      this.applyBrand(AppState.brandConfig);
      this.populateBrandPanel();
    });

    // تصدير كـ JSON
    document.getElementById("brand-export-json-btn").addEventListener("click", () => {
      const exportObj = {
        siteName: AppState.brandConfig.siteName,
        theme: AppState.brandConfig.theme,
        fontFamily: AppState.brandConfig.fontFamily
      };
      downloadJsonFile(exportObj, "site-theme-config.json");
    });

    // نسخ مقتطف config.js جاهز للصق
    document.getElementById("brand-copy-config-btn").addEventListener("click", async () => {
      const snippet = `siteName: ${JSON.stringify(AppState.brandConfig.siteName)},\ntheme: ${JSON.stringify(AppState.brandConfig.theme, null, 2)}`;
      try {
        await navigator.clipboard.writeText(snippet);
        showToast(getTranslation(AppState.lang, "brandPanel.copiedToast"));
      } catch {
        showToast(snippet);
      }
    });
  }
};

/* =========================================================
   3. طبقة الترجمة واللغات (I18nManager)
   ========================================================= */
const I18nManager = {
  init() {
    const savedLang = StorageManager.get(STORAGE_KEYS.LANG, SITE_CONFIG.defaultLang);
    const validLang = TRANSLATIONS[savedLang] ? savedLang : "ar";
    this.setLanguage(validLang, false);

    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.setLanguage(btn.dataset.lang, true);
      });
    });
  },

  setLanguage(lang, persist = true) {
    if (!TRANSLATIONS[lang]) return;
    AppState.lang = lang;

    const dir = TRANSLATIONS[lang].dir;
    document.documentElement.setAttribute("lang", lang);
    document.documentElement.setAttribute("dir", dir);

    if (persist) {
      StorageManager.set(STORAGE_KEYS.LANG, lang);
    }

    // تحديث أزرار اللغة النشطة
    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.lang === lang);
    });

    // تحديث جميع العناصر النصية الثابتة
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      el.textContent = getTranslation(lang, key);
      if (el.matches(".title-rotation > span, .section-intro h1, .upload-header h2")) {
        el.dataset.glitch = el.textContent;
      }
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const key = el.getAttribute("data-i18n-placeholder");
      el.setAttribute("placeholder", getTranslation(lang, key));
    });

    document.querySelectorAll("[data-i18n-title]").forEach((el) => {
      const key = el.getAttribute("data-i18n-title");
      el.setAttribute("title", getTranslation(lang, key));
    });

    // تحديث الشعار الفرعي من config.js
    const taglineEl = document.getElementById("hero-tagline");
    if (taglineEl) {
      taglineEl.textContent = SITE_CONFIG.tagline[lang] || SITE_CONFIG.tagline.ar;
    }

    // إعادة رسم المكونات الديناميكية باللغة الجديدة
    UIController.positionNavIndicator();
    UIController.populateUniversities();
    UIController.updateSelectedFileSizeLabel();
    SummaryView.render();
    QuizManager.updateAvailableHint();
    if (AppState.quizSession && !document.getElementById("quiz-runner-card").classList.contains("hidden")) {
      QuizManager.renderCurrentQuestion();
    }
    if (AppState.lastResults) {
      ResultsHistory.renderResults(AppState.lastResults, false);
    }
    ResultsHistory.renderHistoryLists();
  }
};

/* =========================================================
   4. استخراج النص من PDF عبر pdf.js (PdfExtractor)
   ========================================================= */
const PdfExtractor = {
  configureWorker() {
    if (!window.pdfjsLib) {
      throw new Error("PDF_LIB_MISSING");
    }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  },

  async extractText(file, onProgress) {
    if (!file) throw new Error("NO_FILE");
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    if (!isPdf) throw new Error("INVALID_FILE_TYPE");
    if (file.size === 0) throw new Error("EMPTY_FILE");

    this.configureWorker();
    const arrayBuffer = await file.arrayBuffer();

    let pdfDoc;
    try {
      const loadingTask = window.pdfjsLib.getDocument({ data: arrayBuffer });
      pdfDoc = await loadingTask.promise;
    } catch (workerErr) {
      // في حال حظر المتصفح للـ Worker عبر بروتوكول file:// نعيد المحاولة بدونه
      try {
        const fallbackTask = window.pdfjsLib.getDocument({
          data: arrayBuffer.slice(0),
          disableWorker: true
        });
        pdfDoc = await fallbackTask.promise;
      } catch (readErr) {
        console.error("خطأ قراءة PDF:", readErr);
        throw new Error("PDF_READ_FAILED");
      }
    }

    const totalPages = pdfDoc.numPages;
    const pageTexts = [];

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      if (typeof onProgress === "function") {
        onProgress(pageNum, totalPages);
      }
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();

      // إعادة بناء الأسطر اعتماداً على تغير الإحداثي العمودي Y للحفاظ على العناوين والجمل
      let lastY = null;
      let lines = [];
      let currentLine = [];

      for (const item of textContent.items) {
        const str = item.str;
        if (!str) continue;
        const y = item.transform ? Math.round(item.transform[5]) : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
          if (currentLine.length) {
            lines.push(currentLine.join(" ").replace(/\s+/g, " ").trim());
            currentLine = [];
          }
        }
        currentLine.push(str);
        if (y !== null) lastY = y;
      }
      if (currentLine.length) {
        lines.push(currentLine.join(" ").replace(/\s+/g, " ").trim());
      }

      pageTexts.push(lines.filter(Boolean).join("\n"));
    }

    const fullText = pageTexts.join("\n").trim();
    const meaningfulChars = fullText.replace(/[\s\d\p{P}\p{S}]/gu, "");

    // التحقق من ملفات PDF الممسوحة ضوئياً (صور بدون نص)
    if (meaningfulChars.length < 30) {
      throw new Error("SCANNED_PDF");
    }
    if (fullText.length < 80) {
      const err = new Error("INSUFFICIENT_TEXT");
      err.chars = fullText.length;
      throw err;
    }

    return fullText;
  }
};

/* =========================================================
   5. محرك التوليد المعزول: generateContent(text, options)
   ========================================================= */

/**
 * التحقق الصارم من صحة بنية JSON قبل العرض
 * البنية المطلوبة:
 * {
 *   summary: [],
 *   mcq: [{ q, options[4], answer, explanation }],
 *   tf: [{ q, answer, explanation }],
 *   flashcards: [{ front, back }]
 * }
 */
function validateSummaryItems(rawSummary) {
  if (!Array.isArray(rawSummary) || rawSummary.length === 0) {
    throw new Error("INVALID_JSON_SCHEMA");
  }

  // تطبيع عناصر الملخص (تقبل نصوصاً أو كائنات {title, point/text, terms})
  const cleanSummary = rawSummary
    .map((item) => {
      if (typeof item === "string" && item.trim()) {
        return { title: "", text: item.trim(), terms: [] };
      }
      if (item && typeof item === "object") {
        const textVal = (item.text || item.point || item.content || "").toString().trim();
        const titleVal = (item.title || item.heading || "").toString().trim();
        const termsVal = Array.isArray(item.terms)
          ? item.terms.map((t) => String(t).trim()).filter(Boolean)
          : [];
        if (textVal) return { title: titleVal, text: textVal, terms: termsVal };
      }
      return null;
    })
    .filter(Boolean);

  if (cleanSummary.length === 0) {
    throw new Error("INVALID_JSON_SCHEMA");
  }
  return cleanSummary;
}

function validateQuizPayload(data) {
  if (!data || typeof data !== "object") {
    throw new Error("INVALID_JSON_SCHEMA");
  }

  const cleanMcq = Array.isArray(data.mcq)
    ? data.mcq
        .map((q) => {
          if (!q || typeof q.q !== "string" || !Array.isArray(q.options) || q.options.length !== 4) {
            return null;
          }
          const options = q.options.map((o) => String(o).trim());
          if (options.some((o) => !o)) return null;

          let answerIdx = q.answer;
          if (typeof answerIdx === "string") {
            const parsedNum = Number(answerIdx);
            if (!Number.isNaN(parsedNum) && parsedNum >= 0 && parsedNum <= 3) {
              answerIdx = parsedNum;
            } else {
              answerIdx = options.findIndex((o) => o === answerIdx.trim());
            }
          }
          if (typeof answerIdx !== "number" || answerIdx < 0 || answerIdx > 3) return null;

          return {
            q: q.q.trim(),
            options,
            answer: answerIdx,
            explanation: String(q.explanation || "").trim()
          };
        })
        .filter(Boolean)
    : [];

  const cleanTf = Array.isArray(data.tf)
    ? data.tf
        .map((q) => {
          if (!q || typeof q.q !== "string") return null;
          let ans = q.answer;
          if (typeof ans === "string") {
            const lower = ans.trim().toLowerCase();
            if (["true", "صحيح", "صح", "vrai"].includes(lower)) ans = true;
            else if (["false", "خطأ", "faux"].includes(lower)) ans = false;
          }
          if (typeof ans !== "boolean") return null;
          return {
            q: q.q.trim(),
            answer: ans,
            explanation: String(q.explanation || "").trim()
          };
        })
        .filter(Boolean)
    : [];

  const cleanFlashcards = Array.isArray(data.flashcards)
    ? data.flashcards
        .map((c) => {
          if (!c || typeof c.front !== "string" || typeof c.back !== "string") return null;
          const front = c.front.trim();
          const back = c.back.trim();
          if (!front || !back) return null;
          return { front, back };
        })
        .filter(Boolean)
    : [];

  if (cleanMcq.length === 0 && cleanTf.length === 0 && cleanFlashcards.length === 0) {
    throw new Error("INVALID_JSON_SCHEMA");
  }

  return {
    mcq: cleanMcq,
    tf: cleanTf,
    flashcards: cleanFlashcards
  };
}

function validateGeneratedPayload(data) {
  if (!data || typeof data !== "object") {
    throw new Error("INVALID_JSON_SCHEMA");
  }
  return {
    summary: validateSummaryItems(data.summary),
    ...validateQuizPayload(data)
  };
}

/**
 * استدعاء دالة التوليد الرئيسية عبر الذكاء الاصطناعي
 * @param {string} text - النص المستخرج من ملف PDF
 * @param {object} options - خيارات التوليد (mode, lang, universityName, universityFocus, universityPrompt, aiSettings)
 */
async function generateContent(text, options = {}) {
  return generateContentWithAI(text, options);
}

const RETIRED_GEMINI_MODELS = new Set([
  "gemini-2.0-flash",
  "gemini-2.0-flash-001",
  "gemini-2.0-flash-exp",
  "gemini-2.5-flash",
  "gemini-1.5-flash",
  "gemini-1.5-pro"
]);

function normalizeGeminiModel(model) {
  const m = String(model || "").trim();
  if (!m || RETIRED_GEMINI_MODELS.has(m) || m.startsWith("gpt-")) {
    return "gemini-3.8-flash";
  }
  return m;
}

function extractApiErrorReason(status, errBody) {
  try {
    const parsed = JSON.parse(errBody);
    const msg = parsed?.error?.message || parsed?.message;
    if (msg) return `HTTP ${status}: ${msg}`;
  } catch {
    // نص عادي وليس JSON
  }
  return `HTTP ${status}: ${String(errBody || "").slice(0, 220)}`;
}

/* ---------- أ) وضع الذكاء الاصطناعي عبر API (مشترك) ---------- */
async function requestAiJson(systemPrompt, userPrompt, ai = {}) {
  const isProxyEndpoint =
    Boolean(ai.useSharedApi) &&
    typeof ai.endpoint === "string" &&
    (ai.endpoint.trim().startsWith("/") || ai.endpoint.trim().includes("/api/gemini"));
  if (!isProxyEndpoint && (!ai.apiKey || !ai.apiKey.trim())) {
    throw new Error("API_KEY_MISSING");
  }

  let rawResponseText = "";

  try {
    if (ai.provider === "gemini") {
      const primaryModel = normalizeGeminiModel(ai.model);
      const fallbackModels = ["gemini-3.8-flash", "gemini-4-hydrogen"];
      const candidateModels = [...new Set([primaryModel, ...fallbackModels])];
      const useInteractions =
        isProxyEndpoint || String(ai.endpoint || "").includes("/interactions");

      let lastErrReason = "";
      for (let i = 0; i < candidateModels.length; i += 1) {
        const modelName = candidateModels[i];
        const url = useInteractions
          ? ai.endpoint.trim()
          : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;
        const payload = useInteractions
          ? {
              model: modelName,
              system_instruction: systemPrompt,
              input: userPrompt
            }
          : {
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: "user", parts: [{ text: userPrompt }] }],
              generationConfig: {
                temperature: 0.3,
                responseMimeType: "application/json"
              }
            };

        const headers = { "Content-Type": "application/json" };
        if (!isProxyEndpoint && ai.apiKey && ai.apiKey.trim()) {
          headers["x-goog-api-key"] = ai.apiKey.trim();
        }

        const res = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify(payload)
        });
        if (!res.ok) {
          const errBody = await res.text();
          lastErrReason = extractApiErrorReason(res.status, errBody);
          const isTransient = res.status === 503 || res.status === 429 || res.status === 404;
          if (isTransient && i < candidateModels.length - 1) {
            continue;
          }
          if (res.status === 429 || res.status === 503) {
            throw new Error("AI_BUSY");
          }
          throw new Error(lastErrReason);
        }
        const json = await res.json();
        if (useInteractions) {
          const modelStep = [...(json?.steps || [])].reverse().find((s) => s.type === "model_output");
          const textPart = modelStep?.content?.find((c) => c.type === "text");
          rawResponseText =
            textPart?.text ||
            json?.outputs?.find?.((o) => o.type === "text")?.text ||
            "";
        } else {
          rawResponseText = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        }
        break;
      }
    } else {
      const endpoint = (ai.endpoint || "https://api.openai.com/v1/chat/completions").trim();
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ai.apiKey.trim()}`
        },
        body: JSON.stringify({
          model: ai.model || "gpt-4o-mini",
          temperature: 0.3,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt }
          ]
        })
      });
      if (!res.ok) {
        const errBody = await res.text();
        if (res.status === 429 || res.status === 503) {
          throw new Error("AI_BUSY");
        }
        throw new Error(extractApiErrorReason(res.status, errBody));
      }
      const json = await res.json();
      rawResponseText = json?.choices?.[0]?.message?.content || "";
    }
  } catch (err) {
    if (err?.message === "API_KEY_MISSING" || err?.message === "AI_BUSY") throw err;
    const wrapped = new Error("API_REQUEST_FAILED");
    wrapped.reason = err.message || "Network error";
    throw wrapped;
  }

  // استخلاص JSON حتى لو أرجع النموذج علامات markdown
  const cleanedJson = rawResponseText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleanedJson);
  } catch {
    throw new Error("INVALID_JSON_SCHEMA");
  }
}

function getOutputLangName(langCode) {
  const targetLangMap = { ar: "Arabic", fr: "French", en: "English" };
  return targetLangMap[langCode] || "Arabic";
}

/* المرحلة 1: توليد الملخص الذكي والمصطلحات بسرعة */
async function generateSummaryWithAI(text, options) {
  const outputLang = getOutputLangName(options.lang);
  const userPrompt = `Lecture Content:\n"""\n${text.slice(0, 18000)}\n"""`;
  const systemPrompt = `You are an expert university professor.
Analyze the provided lecture text and output ONLY valid JSON (no markdown fences, no commentary) matching this exact schema:
{
  "summary": [
    { "title": "short heading", "text": "clear bullet point", "terms": ["term1", "term2"] }
  ]
}
Requirements:
- Language of ALL generated content: ${outputLang}.
- University context: ${options.universityName || "General University"}.
- summary: 8 to 12 rich, distinct key points strictly grounded in the lecture text, with key technical terms in "terms".
- Never invent facts absent from the lecture.`;

  const parsed = await requestAiJson(systemPrompt, userPrompt, options.aiSettings);
  return {
    summary: validateSummaryItems(parsed?.summary),
    mcq: [],
    tf: [],
    flashcards: []
  };
}

/* المرحلة 2: توليد الأسئلة التفاعلية والبطاقات في الخلفية */
async function generateQuizWithAI(text, options) {
  const outputLang = getOutputLangName(options.lang);
  const userPrompt = `Lecture Content:\n"""\n${text.slice(0, 26000)}\n"""`;
  const systemPrompt = `You are an expert university professor and assessment designer.
Analyze the provided lecture text and output ONLY valid JSON (no markdown fences, no commentary) matching this exact schema:
{
  "mcq": [
    { "q": "question text", "options": ["opt1", "opt2", "opt3", "opt4"], "answer": 0, "explanation": "why this answer is correct" }
  ],
  "tf": [
    { "q": "statement text", "answer": true, "explanation": "why true or false" }
  ],
  "flashcards": [
    { "front": "term or concept", "back": "concise definition or answer" }
  ]
}
Requirements:
- Language of ALL generated content: ${outputLang}.
- University context: ${options.universityName || "General University"}.
- Question style adaptation: ${options.universityPrompt || "Balanced definitions and applied understanding"}.
- mcq: 8 to 12 items, each with exactly 4 plausible options and integer answer index (0..3).
- tf: 6 to 8 items with boolean answer.
- flashcards: 8 to 10 items.
- Never invent facts absent from the lecture.`;

  const parsed = await requestAiJson(systemPrompt, userPrompt, options.aiSettings);
  return validateQuizPayload(parsed);
}

async function generateContentWithAI(text, options) {
  const outputLang = getOutputLangName(options.lang);
  const userPrompt = `Lecture Content:\n"""\n${text.slice(0, 26000)}\n"""`;
  const systemPrompt = `You are an expert university professor and assessment designer.
Analyze the provided lecture text and output ONLY valid JSON (no markdown fences, no commentary) matching this exact schema:
{
  "summary": [
    { "title": "short heading", "text": "clear bullet point", "terms": ["term1", "term2"] }
  ],
  "mcq": [
    { "q": "question text", "options": ["opt1", "opt2", "opt3", "opt4"], "answer": 0, "explanation": "why this answer is correct" }
  ],
  "tf": [
    { "q": "statement text", "answer": true, "explanation": "why true or false" }
  ],
  "flashcards": [
    { "front": "term or concept", "back": "concise definition or answer" }
  ]
}
Requirements:
- Language of ALL generated content: ${outputLang}.
- University context: ${options.universityName || "General University"}.
- Question style adaptation: ${options.universityPrompt || "Balanced definitions and applied understanding"}.
- summary: 8 to 12 rich, distinct key points strictly grounded in the lecture text.
- mcq: 8 to 12 items, each with exactly 4 plausible options and integer answer index (0..3).
- tf: 6 to 8 items with boolean answer.
- flashcards: 8 to 10 items.
- Never invent facts absent from the lecture.`;

  const parsed = await requestAiJson(systemPrompt, userPrompt, options.aiSettings);
  return validateGeneratedPayload(parsed);
}

/* ---------- ب) الوضع الاحتياطي المحلي بدون إنترنت ---------- */
const STOPWORDS = new Set([
  // العربية
  "في", "من", "على", "إلى", "عن", "مع", "أن", "إن", "كان", "كانت", "هذا", "هذه", "ذلك", "تلك",
  "التي", "الذي", "الذين", "ما", "لا", "لم", "لن", "قد", "هو", "هي", "هم", "نحن", "أو", "ثم",
  "كما", "حيث", "بين", "كل", "بعض", "أي", "عند", "بعد", "قبل", "خلال", "ضد", "نحو", "لكن", "بل",
  "إذا", "إذ", "حتى", "منذ", "لها", "له", "لهم", "بها", "به", "فيها", "فيه", "عليه", "عليها", "منها",
  // الفرنسية
  "le", "la", "les", "un", "une", "des", "du", "de", "d", "et", "ou", "est", "sont", "été", "être",
  "avoir", "dans", "par", "pour", "avec", "sur", "sous", "entre", "vers", "chez", "sans", "ce", "cet",
  "cette", "ces", "qui", "que", "quoi", "dont", "où", "il", "elle", "ils", "elles", "nous", "vous",
  "on", "ne", "pas", "plus", "moins", "très", "aussi", "comme", "mais", "donc", "car", "si", "se",
  "en", "au", "aux", "son", "sa", "ses", "leur", "leurs", "même", "tout", "tous", "toute", "toutes",
  // الإنجليزية
  "the", "is", "are", "was", "were", "be", "been", "being", "a", "an", "and", "or", "but", "in",
  "on", "at", "to", "for", "of", "with", "by", "from", "as", "into", "like", "through", "after",
  "over", "between", "out", "against", "during", "without", "before", "under", "around", "among",
  "this", "that", "these", "those", "it", "its", "they", "their", "them", "we", "our", "you", "your",
  "which", "who", "whom", "what", "when", "where", "why", "how", "can", "could", "will", "would",
  "should", "may", "might", "must", "has", "have", "had", "do", "does", "did", "not", "no", "yes"
]);

function detectTextLanguage(text) {
  const arabicMatches = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const latinMatches = (text.match(/[A-Za-zÀ-ÿ]/g) || []).length;
  if (arabicMatches > latinMatches * 0.6) return "ar";
  const frenchHints = (text.match(/\b(le|la|les|des|est|sont|pour|dans|avec|une)\b/gi) || []).length;
  if (frenchHints >= 4) return "fr";
  return "en";
}

function tokenizeWords(sentence) {
  return (sentence.match(/[\u0600-\u06FFa-zA-ZÀ-ÿ0-9\-]{3,}/g) || [])
    .map((w) => w.toLowerCase())
    .filter((w) => !STOPWORDS.has(w) && !/^\d+$/.test(w));
}

function jaccardSimilarity(tokensA, tokensB) {
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  if (!setA.size || !setB.size) return 0;
  let inter = 0;
  for (const t of setA) {
    if (setB.has(t)) inter++;
  }
  return inter / (setA.size + setB.size - inter);
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateContentOffline(text, options) {
  const textLang = detectTextLanguage(text);
  const uiLang = options.lang || textLang;
  const focus = options.universityFocus || "comprehensive";

  // 1) تقسيم النص إلى جمل نظيفة
  const rawChunks = text
    .replace(/\r\n/g, "\n")
    .split(/(?<=[.!؟?\n؛])\s+|\n+/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => {
      if (s.length < 30 || s.length > 360) return false;
      const wordCount = s.split(/\s+/).length;
      return wordCount >= 5;
    });

  // إزالة التكرار التام
  const uniqueSentences = [];
  const seenNormalized = new Set();
  for (const s of rawChunks) {
    const norm = s.toLowerCase();
    if (!seenNormalized.has(norm)) {
      seenNormalized.add(norm);
      uniqueSentences.push(s);
    }
  }

  if (uniqueSentences.length < 3) {
    const err = new Error("INSUFFICIENT_TEXT");
    err.chars = text.length;
    throw err;
  }

  // 2) حساب تكرار الكلمات لبناء خريطة الأهمية
  const freqMap = new Map();
  const sentenceTokens = uniqueSentences.map((s) => {
    const tokens = tokenizeWords(s);
    tokens.forEach((t) => freqMap.set(t, (freqMap.get(t) || 0) + 1));
    return tokens;
  });

  // الكلمات المفتاحية الأعلى تكراراً (تجنب الكلمات العامة جداً أو النادرة)
  const topTerms = Array.from(freqMap.entries())
    .filter(([word, count]) => word.length >= 4 && count >= 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 32)
    .map(([word]) => word);

  // أنماط الترجيح حسب الجامعة المختارة
  const defRegex = /(هو|هي|يعرف|يُعرف|يقصد|تعريف|تتمثل|عبارة عن|est un|est une|désigne|définition|signifie|is a|is an|means|refers to|defined as|:)/i;
  const appRegex = /(لذلك|نتيجة|يؤدي|مثال|تطبيق|خطوات|يستخدم|تستخدم|donc|exemple|application|permet|étape|utilise|therefore|example|applied|process|used to|causes)/i;
  const anaRegex = /(بينما|مقارنة|الفرق|مقابل|ميزة|عيوب|على عكس|cependant|différence|comparé|avantage|tandis que|whereas|however|contrast|difference|advantage)/i;

  // 3) ترتيب الجمل بالأهمية
  const scored = uniqueSentences.map((sentence, idx) => {
    const tokens = sentenceTokens[idx];
    const tfScore = tokens.reduce((acc, t) => acc + (freqMap.get(t) || 0), 0) / Math.max(tokens.length, 1);

    let focusBoost = 1;
    if (focus === "definitions" && defRegex.test(sentence)) focusBoost = 1.45;
    else if (focus === "applied" && appRegex.test(sentence)) focusBoost = 1.45;
    else if (focus === "analytical" && anaRegex.test(sentence)) focusBoost = 1.45;
    else if (focus === "comprehensive" && (defRegex.test(sentence) || appRegex.test(sentence))) focusBoost = 1.25;

    // الجمل في بداية المحاضرة أو نهايتها غالباً ما تحمل مفاهيم تأسيسية
    const positionBoost = idx < 4 ? 1.15 : 1;

    return {
      idx,
      sentence,
      tokens,
      score: tfScore * focusBoost * positionBoost
    };
  });

  scored.sort((a, b) => b.score - a.score);

  // 4) اختيار 8–12 نقطة ملخص غير متكررة (مع الحفاظ على التسلسل المنطقي للمحاضرة)
  const targetSummaryCount = Math.min(12, Math.max(8, uniqueSentences.length));
  const chosenSummary = [];
  for (const item of scored) {
    if (chosenSummary.length >= targetSummaryCount) break;
    const isTooSimilar = chosenSummary.some((c) => jaccardSimilarity(c.tokens, item.tokens) > 0.52);
    if (!isTooSimilar) {
      chosenSummary.push(item);
    }
  }
  // لو كان النص قصيراً نكمل من البقية
  if (chosenSummary.length < Math.min(8, uniqueSentences.length)) {
    for (const item of scored) {
      if (chosenSummary.length >= Math.min(8, uniqueSentences.length)) break;
      if (!chosenSummary.includes(item)) chosenSummary.push(item);
    }
  }
  chosenSummary.sort((a, b) => a.idx - b.idx);

  const summary = chosenSummary.map((item, i) => {
    const matchingTerms = topTerms.filter((t) => item.tokens.includes(t)).slice(0, 3);
    // استخراج عنوان ذكي إذا وجد نقطتان ":" أو من أول المصطلحات
    let title = "";
    const colonIdx = item.sentence.indexOf(":");
    if (colonIdx > 4 && colonIdx < 48) {
      title = item.sentence.slice(0, colonIdx).trim();
    } else if (matchingTerms.length > 0) {
      title = matchingTerms[0];
    } else {
      const prefix = uiLang === "ar" ? "نقطة" : uiLang === "fr" ? "Point" : "Key Point";
      title = `${prefix} ${i + 1}`;
    }
    return {
      title,
      text: item.sentence,
      terms: matchingTerms
    };
  });

  // 5) توليد أسئلة الاختيار من متعدد (ملء فراغ ذكي من جمل المحاضرة)
  const mcq = [];
  const usedMcqSentences = new Set();

  // نجمع قائمة مفردات نظيفة للمشتتات من نفس المحاضرة
  const candidatePool = Array.from(new Set(
    uniqueSentences.flatMap((s) => tokenizeWords(s)).filter((w) => w.length >= 4)
  ));

  const labels = {
    ar: {
      mcqPrefix: "أكمل العبارة التالية بما يناسب محتوى المحاضرة:",
      mcqExplain: "وردت هذه المعلومة في المحاضرة كالتالي:",
      tfTrueExplain: "عبارة صحيحة مستخلصة مباشرة من المحاضرة:",
      tfFalseExplain: "عبارة معدّلة؛ الصواب كما ورد في المحاضرة هو:",
      fcPrompt: (term) => `ما المقصود أو الدور الأساسي لـ «${term}» حسب المحاضرة؟`
    },
    fr: {
      mcqPrefix: "Complétez l'énoncé suivant selon le cours :",
      mcqExplain: "D'après le cours :",
      tfTrueExplain: "Affirmation exacte issue directement du cours :",
      tfFalseExplain: "Affirmation modifiée ; le cours indique plutôt :",
      fcPrompt: (term) => `Quel est le sens ou le rôle de « ${term} » selon le cours ?`
    },
    en: {
      mcqPrefix: "Complete the following statement based on the lecture:",
      mcqExplain: "As stated in the lecture:",
      tfTrueExplain: "True statement directly supported by the lecture:",
      tfFalseExplain: "Modified statement; the lecture actually states:",
      fcPrompt: (term) => `What is the meaning or role of "${term}" in this lecture?`
    }
  }[textLang] || {
    mcqPrefix: "أكمل العبارة التالية:",
    mcqExplain: "المعلومة الأصلية:",
    tfTrueExplain: "عبارة صحيحة من المحاضرة:",
    tfFalseExplain: "الصواب كما ورد في المحاضرة:",
    fcPrompt: (term) => `ما المقصود بـ «${term}»؟`
  };

  for (const item of scored) {
    if (mcq.length >= 12) break;
    if (usedMcqSentences.has(item.sentence)) continue;

    // البحث عن كلمة مفتاحية واضحة داخل الجملة لاستبدالها بفراغ
    const originalWords = item.sentence.match(/[\u0600-\u06FFa-zA-ZÀ-ÿ0-9\-]+/g) || [];
    const targetWord = originalWords.find((w) => {
      const low = w.toLowerCase();
      return topTerms.includes(low) && low.length >= 4;
    }) || originalWords.find((w) => !STOPWORDS.has(w.toLowerCase()) && w.length >= 5);

    if (!targetWord) continue;

    // اختيار 3 مشتتات حقيقية من مصطلحات المحاضرة نفسها
    const distractors = shuffleArray(
      candidatePool.filter(
        (w) =>
          w.toLowerCase() !== targetWord.toLowerCase() &&
          !item.sentence.toLowerCase().includes(w.toLowerCase())
      )
    ).slice(0, 3);

    if (distractors.length < 3) continue;

    const blankSentence = item.sentence.replace(
      new RegExp(targetWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      "________"
    );
    if (blankSentence === item.sentence) continue;

    const optionsList = shuffleArray([targetWord, ...distractors]);
    const correctIdx = optionsList.indexOf(targetWord);

    mcq.push({
      q: `${labels.mcqPrefix}\n« ${blankSentence} »`,
      options: optionsList,
      answer: correctIdx,
      explanation: `${labels.mcqExplain} "${item.sentence}"`
    });
    usedMcqSentences.add(item.sentence);
  }

  // 6) توليد أسئلة صح / خطأ
  const tf = [];
  const tfCandidates = scored.slice(0, Math.min(12, scored.length));

  tfCandidates.forEach((item, index) => {
    if (tf.length >= 10) return;

    if (index % 2 === 0) {
      // سؤال صحيح مباشر من المحاضرة
      tf.push({
        q: item.sentence,
        answer: true,
        explanation: `${labels.tfTrueExplain} "${item.sentence}"`
      });
    } else {
      // سؤال خاطئ بتبديل مصطلح مفتاحي بمصطلح آخر من نفس المحاضرة
      const words = item.sentence.match(/[\u0600-\u06FFa-zA-ZÀ-ÿ0-9\-]+/g) || [];
      const target = words.find((w) => topTerms.includes(w.toLowerCase()) && w.length >= 4);
      const replacement = candidatePool.find(
        (c) =>
          target &&
          c.toLowerCase() !== target.toLowerCase() &&
          !item.sentence.toLowerCase().includes(c.toLowerCase())
      );

      if (target && replacement) {
        const mutated = item.sentence.replace(
          new RegExp(target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
          replacement
        );
        tf.push({
          q: mutated,
          answer: false,
          explanation: `${labels.tfFalseExplain} "${item.sentence}"`
        });
      } else {
        tf.push({
          q: item.sentence,
          answer: true,
          explanation: `${labels.tfTrueExplain} "${item.sentence}"`
        });
      }
    }
  });

  // 7) توليد البطاقات التعليمية (Flashcards)
  const flashcards = [];
  const usedCardTerms = new Set();
  for (const term of topTerms) {
    if (flashcards.length >= 10) break;
    const matchSentence = scored.find(
      (item) => item.tokens.includes(term) && !usedCardTerms.has(term)
    );
    if (matchSentence) {
      usedCardTerms.add(term);
      flashcards.push({
        front: labels.fcPrompt(term),
        back: matchSentence.sentence
      });
    }
  }

  return validateGeneratedPayload({ summary, mcq, tf, flashcards });
}

/* =========================================================
   6. عرض الملخص الذكي (SummaryView)
   ========================================================= */
const SummaryView = {
  render() {
    const lecture = AppState.currentLecture;
    const listEl = document.getElementById("summary-points-list");
    const metaEl = document.getElementById("summary-meta-badges");
    const termsWrap = document.getElementById("summary-terms-wrap");
    const termsList = document.getElementById("summary-terms-list");

    document.getElementById("summary-empty").classList.toggle("hidden", Boolean(lecture));
    if (!lecture) {
      metaEl.replaceChildren();
      termsWrap.classList.add("hidden");
      listEl.replaceChildren();
      return;
    }

    const lang = AppState.lang;
    const modeLabel =
      lecture.mode === "ai"
        ? getTranslation(lang, "summary.modeAiBadge")
        : getTranslation(lang, "summary.modeOfflineBadge");

    metaEl.innerHTML = `
      <span class="pill">${escapeHtml(getTranslation(lang, "summary.sourceBadge"))} ${escapeHtml(lecture.fileName)}</span>
      <span class="pill pill-secondary">${escapeHtml(getTranslation(lang, "summary.universityBadge"))} ${escapeHtml(lecture.universityName)}</span>
      <span class="pill pill-accent">${escapeHtml(modeLabel)}</span>
      <span class="pill">${escapeHtml(getTranslation(lang, "summary.pointsCount", { count: lecture.content.summary.length }))}</span>
    `;

    // جمع أبرز المصطلحات المفتاحية
    const allTerms = Array.from(
      new Set(lecture.content.summary.flatMap((p) => p.terms || []))
    ).slice(0, 14);

    if (allTerms.length > 0) {
      termsWrap.classList.remove("hidden");
      termsList.innerHTML = allTerms
        .map((t) => `<span class="term-chip">${escapeHtml(t)}</span>`)
        .join("");
    } else {
      termsWrap.classList.add("hidden");
      termsList.innerHTML = "";
    }

    // عرض النقاط مع تمييز المصطلحات المهمة داخل النص في تمريرة واحدة آمنة
    listEl.innerHTML = lecture.content.summary
      .map((point, idx) => {
        let htmlBody = escapeHtml(point.text);
        const sortedTerms = [...(point.terms || [])]
          .filter(Boolean)
          .sort((a, b) => b.length - a.length)
          .map((t) => escapeHtml(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
        if (sortedTerms.length > 0) {
          htmlBody = htmlBody.replace(
            new RegExp(`(${sortedTerms.join("|")})`, "gi"),
            '<mark class="highlight-term">$1</mark>'
          );
        }

        const headingHtml = point.title ? `<h3>${escapeHtml(point.title)}</h3>` : "";
        return `
          <li class="summary-point-card">
            <span class="summary-point-num">${idx + 1}</span>
            <div class="summary-point-content">
              ${headingHtml}
              <p>${htmlBody}</p>
            </div>
          </li>
        `;
      })
      .join("");
  }
};

/* =========================================================
   7. مركز الاختبارات (QuizManager)
   ========================================================= */
const QuizManager = {
  selectedCount: 5,
  selectedType: "mixed",
  timerInterval: null,

  init() {
    // أزرار اختيار عدد الأسئلة
    document.querySelectorAll("[data-qcount]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-qcount]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const val = btn.dataset.qcount;
        const customWrap = document.getElementById("custom-qcount-wrap");
        if (val === "custom") {
          customWrap.classList.remove("hidden");
          this.selectedCount = "custom";
        } else {
          customWrap.classList.add("hidden");
          this.selectedCount = Number(val);
        }
      });
    });

    // أزرار اختيار نمط الأسئلة
    document.querySelectorAll("[data-qtype]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-qtype]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.selectedType = btn.dataset.qtype;
        this.updateAvailableHint();
      });
    });

    document.getElementById("launch-quiz-btn").addEventListener("click", () => {
      this.startFromSetup();
    });

    document.getElementById("quiz-prev-btn").addEventListener("click", () => this.goPrev());
    document.getElementById("quiz-skip-btn").addEventListener("click", () => this.skipQuestion());
    document.getElementById("quiz-next-btn").addEventListener("click", () => this.goNext());

    // دعم اختصارات لوحة المفاتيح أثناء الاختبار
    document.addEventListener("keydown", (e) => {
      const quizRunner = document.getElementById("quiz-runner-card");
      if (!AppState.quizSession || quizRunner.classList.contains("hidden") || !quizRunner.closest(".view.active")) return;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) return;

      const currentQ = AppState.quizSession.questions[AppState.quizSession.currentIndex];
      if (!currentQ) return;

      if (currentQ.kind === "flashcard" && e.code === "Space") {
        e.preventDefault();
        const card = document.getElementById("active-flashcard");
        if (card) card.classList.toggle("flipped");
      } else if (currentQ.kind === "mcq" && ["1", "2", "3", "4"].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const btn = document.querySelector(`.option-btn[data-opt-idx="${idx}"]`);
        if (btn && !btn.disabled) btn.click();
      }
    });
  },

  updateAvailableHint() {
    const hintEl = document.getElementById("quiz-available-hint");
    const emptyWarn = document.getElementById("quiz-empty-warning");
    const launchBtn = document.getElementById("launch-quiz-btn");

    if (!AppState.currentLecture) {
      emptyWarn.classList.remove("hidden");
      launchBtn.disabled = true;
      hintEl.textContent = "";
      return;
    }

    emptyWarn.classList.add("hidden");
    launchBtn.disabled = false;

    const pool = this.buildPool(AppState.currentLecture.content, this.selectedType);
    hintEl.textContent = getTranslation(AppState.lang, "quiz.availableHint", { count: pool.length });
  },

  buildPool(content, type) {
    const mcqs = (content.mcq || []).map((q, i) => ({ ...q, kind: "mcq", uid: `mcq_${i}` }));
    const tfs = (content.tf || []).map((q, i) => ({ ...q, kind: "tf", uid: `tf_${i}` }));
    const cards = (content.flashcards || []).map((c, i) => ({ ...c, kind: "flashcard", uid: `fc_${i}` }));

    if (type === "mcq") return mcqs;
    if (type === "tf") return tfs;
    if (type === "flashcards") return cards;
    return shuffleArray([...mcqs, ...tfs, ...cards]);
  },

  startFromSetup() {
    if (!AppState.currentLecture) return;

    let count = this.selectedCount;
    if (count === "custom") {
      count = parseInt(document.getElementById("custom-qcount-input").value, 10) || 5;
    }
    count = Math.max(1, count);

    const pool = this.buildPool(AppState.currentLecture.content, this.selectedType);
    const questions = pool.slice(0, Math.min(count, pool.length));
    if (questions.length === 0) {
      showToast(getTranslation(AppState.lang, "errors.noQuizAvailable"));
      return;
    }

    const gradingMode = document.querySelector('input[name="grading-mode"]:checked')?.value || "instant";
    const timerMinutes = parseInt(document.getElementById("quiz-timer-select").value, 10) || 0;

    this.launchSession(questions, gradingMode, timerMinutes);
    UIController.switchView("quiz");
  },

  launchSession(questions, gradingMode, timerMinutes) {
    this.stopTimer();
    AppState.quizSession = {
      questions,
      answers: new Array(questions.length).fill(null),
      skipped: new Array(questions.length).fill(false),
      locked: new Array(questions.length).fill(false),
      currentIndex: 0,
      gradingMode,
      remainingSeconds: timerMinutes > 0 ? timerMinutes * 60 : null
    };

    document.getElementById("quiz-setup-card").classList.add("hidden");
    document.getElementById("quiz-runner-card").classList.remove("hidden");

    const timerBadge = document.getElementById("quiz-timer-badge");
    if (AppState.quizSession.remainingSeconds !== null) {
      timerBadge.classList.remove("hidden", "timer-low");
      this.updateTimerDisplay();
      this.timerInterval = setInterval(() => {
        if (!AppState.quizSession) return this.stopTimer();
        AppState.quizSession.remainingSeconds--;
        this.updateTimerDisplay();
        if (AppState.quizSession.remainingSeconds <= 0) {
          this.stopTimer();
          showToast(getTranslation(AppState.lang, "quiz.timeUpAlert"));
          this.finishQuiz();
        }
      }, 1000);
    } else {
      timerBadge.classList.add("hidden");
    }

    this.renderCurrentQuestion();
  },

  stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  },

  updateTimerDisplay() {
    const sec = Math.max(0, AppState.quizSession?.remainingSeconds || 0);
    const mins = String(Math.floor(sec / 60)).padStart(2, "0");
    const rem = String(sec % 60).padStart(2, "0");
    document.getElementById("quiz-timer-display").textContent = `${mins}:${rem}`;
    document.getElementById("quiz-timer-badge").classList.toggle("timer-low", sec <= 30);
  },

  renderCurrentQuestion() {
    const session = AppState.quizSession;
    if (!session) return;

    const lang = AppState.lang;
    const idx = session.currentIndex;
    const total = session.questions.length;
    const q = session.questions[idx];
    const userAns = session.answers[idx];
    const isLocked = session.locked[idx];

    document.getElementById("quiz-counter").textContent = getTranslation(lang, "quiz.questionCounter", {
      current: idx + 1,
      total
    });

    const typeTagKey =
      q.kind === "mcq"
        ? "quiz.typeTagMcq"
        : q.kind === "tf"
          ? "quiz.typeTagTf"
          : "quiz.typeTagFlashcard";
    document.getElementById("quiz-type-tag").textContent = getTranslation(lang, typeTagKey);

    const progressPct = Math.round(((idx + 1) / total) * 100);
    document.getElementById("quiz-progress-fill").style.width = `${progressPct}%`;

    const stage = document.getElementById("quiz-stage");
    const feedbackEl = document.getElementById("quiz-instant-feedback");
    feedbackEl.classList.add("hidden");
    feedbackEl.className = "feedback-box hidden";

    if (q.kind === "mcq") {
      const letters = ["A", "B", "C", "D"];
      stage.innerHTML = `
        <p class="quiz-question-text">${escapeHtml(q.q).replace(/\n/g, "<br/>")}</p>
        <div class="options-list">
          ${q.options
            .map((opt, optIdx) => {
              let cls = "option-btn";
              if (userAns === optIdx) cls += " selected";
              if (isLocked && session.gradingMode === "instant") {
                if (optIdx === q.answer) cls += " correct";
                else if (userAns === optIdx) cls += " wrong";
              }
              return `
                <button type="button" class="${cls}" data-opt-idx="${optIdx}" ${isLocked ? "disabled" : ""}>
                  <span class="option-letter">${letters[optIdx]}</span>
                  <span>${escapeHtml(opt)}</span>
                </button>
              `;
            })
            .join("")}
        </div>
      `;

      stage.querySelectorAll(".option-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.submitAnswer(Number(btn.dataset.optIdx));
        });
      });
    } else if (q.kind === "tf") {
      const tfOptions = [
        { val: true, label: getTranslation(lang, "quiz.trueOption"), letter: "✓" },
        { val: false, label: getTranslation(lang, "quiz.falseOption"), letter: "✕" }
      ];
      stage.innerHTML = `
        <p class="quiz-question-text">${escapeHtml(q.q)}</p>
        <div class="options-list">
          ${tfOptions
            .map((opt) => {
              let cls = "option-btn";
              if (userAns === opt.val) cls += " selected";
              if (isLocked && session.gradingMode === "instant") {
                if (opt.val === q.answer) cls += " correct";
                else if (userAns === opt.val) cls += " wrong";
              }
              return `
                <button type="button" class="${cls}" data-tf-val="${opt.val}" ${isLocked ? "disabled" : ""}>
                  <span class="option-letter">${opt.letter}</span>
                  <span>${escapeHtml(opt.label)}</span>
                </button>
              `;
            })
            .join("")}
        </div>
      `;

      stage.querySelectorAll(".option-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.submitAnswer(btn.dataset.tfVal === "true");
        });
      });
    } else {
      // بطاقة تعليمية تفاعلية قابلة للقلب
      stage.innerHTML = `
        <div class="flashcard-scene">
          <div id="active-flashcard" class="flashcard" tabindex="0" role="button" aria-label="Flip flashcard">
            <div class="flashcard-face flashcard-front">
              <span class="flashcard-face-label">${escapeHtml(getTranslation(lang, "quiz.frontLabel"))}</span>
              <div class="flashcard-face-content">${escapeHtml(q.front)}</div>
              <span class="flashcard-hint">${escapeHtml(getTranslation(lang, "quiz.flipHint"))}</span>
            </div>
            <div class="flashcard-face flashcard-back">
              <span class="flashcard-face-label">${escapeHtml(getTranslation(lang, "quiz.backLabel"))}</span>
              <div class="flashcard-face-content">${escapeHtml(q.back)}</div>
            </div>
          </div>
        </div>
        <div class="flashcard-actions">
          <button type="button" id="fc-knew-btn" class="btn ${userAns === true ? "btn-secondary" : "btn-outline"}">
            ${escapeHtml(getTranslation(lang, "quiz.knewItBtn"))}
          </button>
          <button type="button" id="fc-didnt-btn" class="btn ${userAns === false ? "btn-accent" : "btn-outline"}">
            ${escapeHtml(getTranslation(lang, "quiz.didntKnowBtn"))}
          </button>
        </div>
      `;

      const cardEl = document.getElementById("active-flashcard");
      cardEl.addEventListener("click", () => cardEl.classList.toggle("flipped"));
      document.getElementById("fc-knew-btn").addEventListener("click", () => this.submitAnswer(true));
      document.getElementById("fc-didnt-btn").addEventListener("click", () => this.submitAnswer(false));
    }

    // إظهار التغذية الراجعة الفورية إن كان السؤال مُقيّماً مسبقاً
    if (isLocked && session.gradingMode === "instant" && q.kind !== "flashcard") {
      this.showInstantFeedback(q, userAns);
    }

    // أزرار التنقل
    document.getElementById("quiz-prev-btn").disabled = idx === 0;
    const nextBtn = document.getElementById("quiz-next-btn");
    nextBtn.textContent =
      idx === total - 1
        ? getTranslation(lang, "quiz.finishBtn")
        : getTranslation(lang, "quiz.nextBtn");
  },

  submitAnswer(value) {
    const session = AppState.quizSession;
    if (!session) return;
    const idx = session.currentIndex;

    session.answers[idx] = value;
    session.skipped[idx] = false;

    if (session.gradingMode === "instant") {
      session.locked[idx] = true;
    }

    this.renderCurrentQuestion();
  },

  showInstantFeedback(q, userAns) {
    const lang = AppState.lang;
    const isCorrect = userAns === q.answer;
    const feedbackEl = document.getElementById("quiz-instant-feedback");
    feedbackEl.classList.remove("hidden", "correct", "wrong");
    feedbackEl.classList.add(isCorrect ? "correct" : "wrong");

    const title = isCorrect
      ? getTranslation(lang, "quiz.correctFeedback")
      : getTranslation(lang, "quiz.wrongFeedback");
    const explLabel = getTranslation(lang, "quiz.explanationLabel");

    feedbackEl.innerHTML = `
      <strong>${isCorrect ? "✅" : "❌"} ${escapeHtml(title)}</strong>
      ${q.explanation ? `<p style="margin:0.35rem 0 0"><strong>${escapeHtml(explLabel)}</strong> ${escapeHtml(q.explanation)}</p>` : ""}
    `;
  },

  goPrev() {
    if (!AppState.quizSession || AppState.quizSession.currentIndex === 0) return;
    AppState.quizSession.currentIndex--;
    this.renderCurrentQuestion();
  },

  skipQuestion() {
    const session = AppState.quizSession;
    if (!session) return;
    const idx = session.currentIndex;
    session.answers[idx] = null;
    session.skipped[idx] = true;
    if (idx < session.questions.length - 1) {
      session.currentIndex++;
      this.renderCurrentQuestion();
    } else {
      this.finishQuiz();
    }
  },

  goNext() {
    const session = AppState.quizSession;
    if (!session) return;
    if (session.currentIndex < session.questions.length - 1) {
      session.currentIndex++;
      this.renderCurrentQuestion();
    } else {
      this.finishQuiz();
    }
  },

  finishQuiz() {
    this.stopTimer();
    const session = AppState.quizSession;
    if (!session) return;

    const results = ResultsHistory.evaluateSession(session);
    AppState.lastResults = results;

    // تحديث سجل المحاضرة بالنتيجة الأخيرة والأفضل
    if (AppState.currentLecture) {
      ResultsHistory.updateLectureScore(AppState.currentLecture.id, results.percent);
    }

    // إعادة تجهيز شاشة الإعداد للمرة القادمة والانتقال لصفحة النتائج
    document.getElementById("quiz-runner-card").classList.add("hidden");
    document.getElementById("quiz-setup-card").classList.remove("hidden");

    ResultsHistory.renderResults(results, true);
    UIController.switchView("results");
  }
};

/* =========================================================
   8. التقويم والنتائج والسجل الشخصي (ResultsHistory)
   ========================================================= */
const ResultsHistory = {
  init() {
    document.getElementById("retry-all-btn").addEventListener("click", () => {
      if (!AppState.lastResults) return;
      QuizManager.launchSession(
        AppState.lastResults.sessionQuestions,
        AppState.lastResults.gradingMode,
        0
      );
      UIController.switchView("quiz");
    });

    document.getElementById("retry-wrong-btn").addEventListener("click", () => {
      if (!AppState.lastResults || !AppState.lastResults.wrongQuestions.length) return;
      QuizManager.launchSession(
        AppState.lastResults.wrongQuestions,
        AppState.lastResults.gradingMode,
        0
      );
      UIController.switchView("quiz");
    });

    document.getElementById("results-to-summary-btn").addEventListener("click", () => {
      UIController.switchView("summary");
    });

    document.getElementById("export-history-btn").addEventListener("click", () => {
      const history = this.getHistory();
      downloadJsonFile(history, `smartlecture-history-${new Date().toISOString().slice(0, 10)}.json`);
    });

    document.getElementById("clear-history-btn").addEventListener("click", () => {
      if (confirm(getTranslation(AppState.lang, "results.confirmClearHistory"))) {
        StorageManager.remove(STORAGE_KEYS.HISTORY);
        this.renderHistoryLists();
      }
    });

    this.renderHistoryLists();
  },

  evaluateSession(session) {
    let correct = 0;
    let wrong = 0;
    let skipped = 0;
    const mistakes = [];
    const wrongQuestions = [];

    const byType = {
      mcq: { total: 0, correct: 0 },
      tf: { total: 0, correct: 0 },
      flashcard: { total: 0, correct: 0 }
    };

    session.questions.forEach((q, idx) => {
      const ans = session.answers[idx];
      const isSkipped = ans === null || session.skipped[idx];
      byType[q.kind].total++;

      let isCorrect = false;
      if (!isSkipped) {
        if (q.kind === "flashcard") {
          isCorrect = ans === true;
        } else {
          isCorrect = ans === q.answer;
        }
      }

      if (isSkipped) {
        skipped++;
        mistakes.push({ q, userAns: null, isSkipped: true });
        wrongQuestions.push(q);
      } else if (isCorrect) {
        correct++;
        byType[q.kind].correct++;
      } else {
        wrong++;
        mistakes.push({ q, userAns: ans, isSkipped: false });
        wrongQuestions.push(q);
      }
    });

    const total = session.questions.length;
    const percent = total > 0 ? Math.round((correct / total) * 100) : 0;

    return {
      total,
      correct,
      wrong,
      skipped,
      percent,
      byType,
      mistakes,
      wrongQuestions,
      sessionQuestions: session.questions,
      gradingMode: session.gradingMode
    };
  },

  renderResults(results, animate = true) {
    const card = document.getElementById("results-summary-card");
    if (!results) {
      card.classList.add("hidden");
      return;
    }
    card.classList.remove("hidden");

    const lang = AppState.lang;
    document.getElementById("results-score-percent").textContent = `${results.percent}%`;
    document.getElementById("stat-correct-val").textContent = results.correct;
    document.getElementById("stat-wrong-val").textContent = results.wrong;
    document.getElementById("stat-skipped-val").textContent = results.skipped;

    // تقييم نصي + لون الدائرة
    const ring = document.getElementById("score-ring-progress");
    const circumference = 2 * Math.PI * 58;
    const offset = circumference - (results.percent / 100) * circumference;

    let ratingKey = "results.ratingNeedsReview";
    let strokeColor = "var(--color-danger)";
    if (results.percent >= 85) {
      ratingKey = "results.ratingExcellent";
      strokeColor = "var(--color-success)";
    } else if (results.percent >= 60) {
      ratingKey = "results.ratingGood";
      strokeColor = "var(--color-primary)";
    }

    ring.style.stroke = strokeColor;
    if (animate) {
      ring.style.strokeDashoffset = String(circumference);
      requestAnimationFrame(() => {
        ring.style.strokeDashoffset = String(offset);
      });
    } else {
      ring.style.strokeDashoffset = String(offset);
    }

    document.getElementById("results-rating-badge").textContent = getTranslation(lang, ratingKey);

    // رسم شريطي لكل نمط
    const barsEl = document.getElementById("results-breakdown-bars");
    const typeLabels = {
      mcq: getTranslation(lang, "quiz.typeTagMcq"),
      tf: getTranslation(lang, "quiz.typeTagTf"),
      flashcard: getTranslation(lang, "quiz.typeTagFlashcard")
    };

    barsEl.innerHTML = Object.entries(results.byType)
      .filter(([, stats]) => stats.total > 0)
      .map(([kind, stats]) => {
        const pct = Math.round((stats.correct / stats.total) * 100);
        return `
          <div>
            <div class="bar-row-head">
              <span>${escapeHtml(typeLabels[kind])}</span>
              <span>${stats.correct}/${stats.total} (${pct}%)</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join("");

    // زر إعادة الأسئلة الخاطئة فقط
    const retryWrongBtn = document.getElementById("retry-wrong-btn");
    if (results.wrongQuestions.length > 0) {
      retryWrongBtn.classList.remove("hidden");
      retryWrongBtn.textContent = getTranslation(lang, "results.retryWrongBtn", {
        count: results.wrongQuestions.length
      });
    } else {
      retryWrongBtn.classList.add("hidden");
    }

    // مراجعة الأخطاء
    const mistakesEl = document.getElementById("mistakes-list");
    if (results.mistakes.length === 0) {
      mistakesEl.innerHTML = `<div class="alert" style="background:color-mix(in srgb,var(--color-success) 12%,var(--color-surface));color:var(--color-success)">🎉 ${escapeHtml(getTranslation(lang, "results.noMistakes"))}</div>`;
    } else {
      mistakesEl.innerHTML = results.mistakes
        .map((m) => {
          const q = m.q;
          let title = "";
          let userText = getTranslation(lang, "results.skippedLabel");
          let correctText = "";
          let expl = q.explanation || "";

          if (q.kind === "mcq") {
            title = q.q;
            if (!m.isSkipped && q.options[m.userAns] !== undefined) userText = q.options[m.userAns];
            correctText = q.options[q.answer];
          } else if (q.kind === "tf") {
            title = q.q;
            if (!m.isSkipped) {
              userText = m.userAns ? getTranslation(lang, "quiz.trueOption") : getTranslation(lang, "quiz.falseOption");
            }
            correctText = q.answer ? getTranslation(lang, "quiz.trueOption") : getTranslation(lang, "quiz.falseOption");
          } else {
            title = q.front;
            if (!m.isSkipped) {
              userText = getTranslation(lang, "results.didntKnowLabel");
            }
            correctText = q.back;
          }

          return `
            <article class="mistake-card">
              <h4>${escapeHtml(title)}</h4>
              <p><strong>${escapeHtml(getTranslation(lang, "results.yourAnswer"))}</strong> <span class="text-danger">${escapeHtml(userText)}</span></p>
              <p><strong>${escapeHtml(getTranslation(lang, "results.correctAnswer"))}</strong> <span style="color:var(--color-success);font-weight:700">${escapeHtml(correctText)}</span></p>
              ${expl ? `<p class="muted"><strong>${escapeHtml(getTranslation(lang, "quiz.explanationLabel"))}</strong> ${escapeHtml(expl)}</p>` : ""}
            </article>
          `;
        })
        .join("");
    }
  },

  getHistory() {
    const list = StorageManager.get(STORAGE_KEYS.HISTORY, []);
    return Array.isArray(list) ? list : [];
  },

  saveLecture(lectureRecord) {
    const history = this.getHistory();
    const updated = [lectureRecord, ...history.filter((item) => item.id !== lectureRecord.id)].slice(0, 30);
    const ok = StorageManager.set(STORAGE_KEYS.HISTORY, updated);
    if (!ok) {
      showToast(getTranslation(AppState.lang, "errors.storageQuota"));
    }
    this.renderHistoryLists();
  },

  updateLectureScore(lectureId, scorePercent) {
    const history = this.getHistory();
    const idx = history.findIndex((item) => item.id === lectureId);
    if (idx === -1) return;
    const prevBest = typeof history[idx].bestScore === "number" ? history[idx].bestScore : -1;
    history[idx].lastScore = scorePercent;
    history[idx].bestScore = Math.max(prevBest, scorePercent);
    StorageManager.set(STORAGE_KEYS.HISTORY, history);
    this.renderHistoryLists();
  },

  deleteLecture(lectureId) {
    const updated = this.getHistory().filter((item) => item.id !== lectureId);
    StorageManager.set(STORAGE_KEYS.HISTORY, updated);
    this.renderHistoryLists();
  },

  openLecture(lectureId) {
    const found = this.getHistory().find((item) => item.id === lectureId);
    if (!found) return;
    UIController.showLecture(found);
  },

  renderHistoryLists() {
    const history = this.getHistory();
    this.renderHistoryInto("home-recent-list", history.slice(0, 4));
    document.getElementById("history-empty").classList.toggle("hidden", history.length > 0);
    if (history.length) this.renderHistoryInto("full-history-list", history);
    else document.getElementById("full-history-list").replaceChildren();
  },

  renderHistoryInto(containerId, items) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const lang = AppState.lang;

    if (!items.length) {
      el.innerHTML = `<p class="muted">${escapeHtml(getTranslation(lang, "results.emptyHistory"))}</p>`;
      return;
    }

    el.innerHTML = items
      .map((item) => {
        const dateStr = new Date(item.date).toLocaleDateString(
          lang === "ar" ? "ar-DZ" : lang === "fr" ? "fr-FR" : "en-US"
        );
        const lastStr =
          typeof item.lastScore === "number"
            ? `${item.lastScore}%`
            : getTranslation(lang, "results.notTestedYet");
        const bestStr =
          typeof item.bestScore === "number"
            ? `${item.bestScore}%`
            : getTranslation(lang, "results.notTestedYet");

        return `
          <article class="history-item">
            <div>
              <h3 class="history-item-title">${escapeHtml(item.fileName)}</h3>
              <div class="history-meta">
                <span>${escapeHtml(dateStr)}</span>
                <span>•</span>
                <span>${escapeHtml(item.universityName)}</span>
                <span>•</span>
                <span>${escapeHtml(String(item.lang || "").toUpperCase())}</span>
              </div>
            </div>
            <div class="history-scores">
              <span>${escapeHtml(getTranslation(lang, "results.lastScore"))} ${escapeHtml(lastStr)}</span>
              <span>•</span>
              <span class="best-score">${escapeHtml(getTranslation(lang, "results.bestScore"))} ${escapeHtml(bestStr)}</span>
            </div>
            <div class="history-actions">
              <button type="button" class="btn btn-primary btn-sm" data-open-id="${escapeHtml(item.id)}">
                ${escapeHtml(getTranslation(lang, "results.openLectureBtn"))}
              </button>
              <button type="button" class="btn btn-ghost btn-sm text-danger" data-delete-id="${escapeHtml(item.id)}">
                ${escapeHtml(getTranslation(lang, "results.deleteLectureBtn"))}
              </button>
            </div>
          </article>
        `;
      })
      .join("");

    el.querySelectorAll("[data-open-id]").forEach((btn) => {
      btn.addEventListener("click", () => this.openLecture(btn.dataset.openId));
    });
    el.querySelectorAll("[data-delete-id]").forEach((btn) => {
      btn.addEventListener("click", () => this.deleteLecture(btn.dataset.deleteId));
    });
  }
};

/* =========================================================
   9. التحكم العام بالواجهة والنوافذ (UIController)
   ========================================================= */
function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove("hidden");
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add("hidden");
}

function downloadJsonFile(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const NotifyManager = {
  swReg: null,
  originalTitle: "",
  titleUpdated: false,

  init() {
    this.originalTitle = document.title || SITE_CONFIG.siteName;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => {
          this.swReg = reg;
        })
        .catch(() => {
          // تجاهل الخطأ في البيئات التي لا تدعم Service Worker
        });
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && this.titleUpdated) {
        document.title = this.originalTitle;
        this.titleUpdated = false;
      }
    });
  },

  requestPermission() {
    if (typeof Notification === "undefined") return;
    if (Notification.permission === "default") {
      try {
        const res = Notification.requestPermission();
        if (res && typeof res.catch === "function") {
          res.catch(() => {});
        }
      } catch {
        // بعض المتصفحات القديمة تستخدم callback
      }
    }
  },

  async send(title, body, tag = "easy-course-ready") {
    if (!document.hidden) return;

    // تحديث عنوان التبويب لتنبيه المستخدم بصرياً عند العودة
    this.originalTitle = this.originalTitle || document.title || SITE_CONFIG.siteName;
    document.title = `✅ ${title}`;
    this.titleUpdated = true;

    if (typeof Notification === "undefined" || Notification.permission !== "granted") {
      return;
    }

    const iconHref = document.querySelector('link[rel="icon"]')?.href || undefined;
    const options = {
      body,
      tag,
      renotify: true,
      ...(iconHref ? { icon: iconHref, badge: iconHref } : {}),
      data: { url: window.location.href }
    };

    try {
      const reg =
        this.swReg ||
        ("serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : null);
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(title, options);
        return;
      }
    } catch {
      // الرجوع إلى Notification العادي
    }

    try {
      const n = new Notification(title, options);
      n.onclick = () => {
        window.focus();
        n.close();
      };
    } catch {
      // تجاهل إذا منع المتصفح الإشعار
    }
  },

  notifyReady(fileName) {
    const lang = AppState.lang;
    const title = getTranslation(lang, "notifications.readyTitle");
    const body = getTranslation(lang, "notifications.readyBody", { fileName: fileName || "" });
    this.send(title, body, "easy-course-ready");
  },

  notifyError() {
    const lang = AppState.lang;
    const title = getTranslation(lang, "notifications.errorTitle");
    const body = getTranslation(lang, "notifications.errorBody");
    this.send(title, body, "easy-course-error");
  }
};

const InstallManager = {
  deferredPrompt: null,

  isStandalone() {
    return (
      window.matchMedia?.("(display-mode: standalone)")?.matches ||
      window.navigator.standalone === true
    );
  },

  isIos() {
    return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
  },

  init() {
    const btn = document.getElementById("install-app-btn");
    if (!btn) return;

    if (this.isStandalone()) {
      btn.classList.add("hidden");
      return;
    }

    // إظهار الزر على iPhone/iPad لتوجيه المستخدم إلى Add to Home Screen
    if (this.isIos()) {
      btn.classList.remove("hidden");
    }

    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      this.deferredPrompt = event;
      btn.classList.remove("hidden");
    });

    window.addEventListener("appinstalled", () => {
      this.deferredPrompt = null;
      btn.classList.add("hidden");
    });

    btn.addEventListener("click", async () => {
      if (this.deferredPrompt) {
        this.deferredPrompt.prompt();
        try {
          const choice = await this.deferredPrompt.userChoice;
          if (choice?.outcome === "accepted") {
            btn.classList.add("hidden");
          }
        } catch {
          // تجاهل
        }
        this.deferredPrompt = null;
        return;
      }

      if (this.isIos()) {
        showToast(getTranslation(AppState.lang, "nav.installIosHint"));
      }
    });
  }
};

const UIController = {
  init() {
    this.loadAiSettings();
    this.bindNavigation();
    this.bindUploadEvents();
    this.bindUniversityEvents();
    this.bindSettingsModal();
    this.bindSummaryButtons();
    this.populateUniversities();
    this.updateAiNotice();
    NotifyManager.init();
    InstallManager.init();

    document.getElementById("theme-mode-btn").addEventListener("click", () => {
      ThemeManager.toggleColorMode();
    });

    const motionSetting = document.getElementById("reduce-motion");
    const motionToggle = document.getElementById("motion-toggle");
    const syncMotion = (paused) => {
      motionSetting.checked = paused;
      motionToggle.setAttribute("aria-pressed", String(paused));
      document.documentElement.toggleAttribute("data-reduce-motion", paused);
    };
    motionToggle.addEventListener("click", () => motionSetting.click());
    motionSetting.addEventListener("change", () => {
      syncMotion(motionSetting.checked);
      StorageManager.set(STORAGE_KEYS.REDUCE_MOTION, motionSetting.checked);
    });
    syncMotion(StorageManager.get(STORAGE_KEYS.REDUCE_MOTION, false));

    document.querySelectorAll(".modal-close").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });

    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.classList.add("hidden");
      });
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        document.querySelectorAll(".modal-backdrop").forEach((m) => m.classList.add("hidden"));
      }
    });
  },

  loadAiSettings() {
    if (DEFAULT_AI_SETTINGS.useSharedApi) {
      AppState.aiSettings = {
        ...DEFAULT_AI_SETTINGS,
        provider: DEFAULT_AI_SETTINGS.provider || "gemini",
        model:
          (DEFAULT_AI_SETTINGS.provider || "gemini") === "gemini"
            ? normalizeGeminiModel(DEFAULT_AI_SETTINGS.model)
            : DEFAULT_AI_SETTINGS.model
      };
      return;
    }

    const saved = StorageManager.get(STORAGE_KEYS.AI_SETTINGS, null);
    if (saved && typeof saved === "object") {
      const merged = { ...DEFAULT_AI_SETTINGS, ...saved };
      if (merged.provider === "gemini") {
        const fixedModel = normalizeGeminiModel(merged.model);
        if (fixedModel !== merged.model) {
          merged.model = fixedModel;
          StorageManager.set(STORAGE_KEYS.AI_SETTINGS, merged);
        }
      }
      AppState.aiSettings = merged;
    }
  },

  showLecture(lecture) {
    // All sections stay mounted, so never show another lecture's quiz or score.
    QuizManager.stopTimer();
    AppState.quizSession = null;
    AppState.lastResults = null;
    document.getElementById("quiz-runner-card").classList.add("hidden");
    document.getElementById("quiz-setup-card").classList.remove("hidden");
    document.getElementById("results-summary-card").classList.add("hidden");
    AppState.currentLecture = lecture;
    SummaryView.render();
    QuizManager.updateAvailableHint();
    this.switchView("summary");
  },

  scrollToSection(target) {
    if (!target) return;
    const paused = document.documentElement.hasAttribute("data-reduce-motion");
    target.scrollIntoView({ block: "start", behavior: paused ? "instant" : "smooth" });
  },

  switchView(viewName) {
    this.scrollToSection(document.getElementById(`view-${viewName}`));
  },

  positionNavIndicator(tab = document.querySelector(".nav-tab.active")) {
    if (!tab?.offsetWidth) return;
    const marker = document.querySelector(".nav-indicator");
    marker.style.width = `${tab.offsetWidth}px`;
    marker.style.transform = `translate(${tab.offsetLeft}px, ${tab.offsetTop + tab.offsetHeight - 3}px)`;
  },

  bindNavigation() {
    const nav = document.getElementById("primary-nav");
    const restore = () => this.positionNavIndicator(nav.querySelector(":focus-visible") || undefined);
    const resize = new ResizeObserver(restore);
    resize.observe(nav);
    const bar = document.querySelector(".topbar");
    const tabs = [...nav.querySelectorAll(".nav-tab")];
    const sections = tabs.map(tab => document.getElementById(`view-${tab.dataset.view}`));
    const rail = document.querySelector(".section-rail");
    const stops = [...rail.querySelectorAll("a")].map(link => {
      const target = document.getElementById(link.hash.slice(1));
      const viewIndex = sections.indexOf(target.closest(".view"));
      link.addEventListener("click", event => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        event.preventDefault();
        this.scrollToSection(target);
      });
      return { link, target, viewIndex };
    });
    let currentStop = -1;
    let labelTimer;
    let current = -1;
    let pending = false;
    const trackSection = () => {
      pending = false;
      const threshold = bar.offsetHeight + Math.min(130, window.innerHeight * 0.18);
      let stop = 0;
      for (let i = 1; i < stops.length; i++) {
        if (stops[i].target.getBoundingClientRect().top > threshold) break;
        stop = i;
      }
      bar.classList.toggle("scrolled", window.scrollY > 12);
      if (stop === currentStop) return;
      currentStop = stop;
      rail.style.setProperty("--stop", stop);
      stops.forEach(({ link }, i) => {
        link.classList.toggle("passed", i < stop);
        if (i === stop) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
      rail.classList.add("show-current");
      clearTimeout(labelTimer);
      labelTimer = setTimeout(() => rail.classList.remove("show-current"), 1800);

      const index = stops[stop].viewIndex;
      if (index === current) return;
      current = index;
      sections.forEach((section, i) => {
        section.classList.toggle("active", i === index);
        tabs[i].classList.toggle("active", i === index);
        if (i === index) tabs[i].setAttribute("aria-current", "location");
        else tabs[i].removeAttribute("aria-current");
      });
      this.positionNavIndicator(tabs[index]);
    };
    const scheduleTracking = () => {
      if (!pending) requestAnimationFrame(trackSection);
      pending = true;
    };
    const layout = new ResizeObserver(scheduleTracking);
    stops.forEach(({ target }) => layout.observe(target));
    window.addEventListener("scroll", scheduleTracking, { passive: true });
    window.addEventListener("resize", scheduleTracking);
    trackSection();
    nav.addEventListener("pointerleave", restore);
    nav.addEventListener("focusout", event => {
      if (!nav.contains(event.relatedTarget)) this.positionNavIndicator();
    });
    const showUpload = () => {
      document.getElementById("choose-file-btn").focus({ preventScroll: true });
      this.scrollToSection(document.getElementById("upload-panel"));
    };
    document.querySelectorAll("[data-upload], #summary-back-home-btn").forEach((button) => {
      button.addEventListener("click", showUpload);
    });
    document.querySelectorAll("[data-library], #view-all-history-btn").forEach((button) => {
      button.addEventListener("click", () => this.scrollToSection(document.getElementById("history-section-title")));
    });
    const menu = document.querySelector(".menu-toggle");
    menu.addEventListener("click", () => {
      menu.setAttribute("aria-expanded", String(menu.getAttribute("aria-expanded") !== "true"));
    });
    document.addEventListener("click", (event) => {
      if (!menu.contains(event.target)) menu.setAttribute("aria-expanded", "false");
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
        menu.setAttribute("aria-expanded", "false");
        menu.focus();
      }
    });
    tabs.forEach((tab) => {
      resize.observe(tab);
      tab.addEventListener("pointerenter", () => this.positionNavIndicator(tab));
      tab.addEventListener("focus", () => this.positionNavIndicator(tab));
      tab.addEventListener("click", () => {
        menu.setAttribute("aria-expanded", "false");
        this.switchView(tab.dataset.view);
      });
    });
  },

  bindSummaryButtons() {
    const goToQuiz = () => {
      QuizManager.updateAvailableHint();
      this.switchView("quiz");
    };
    document.getElementById("summary-start-quiz-btn").addEventListener("click", goToQuiz);
    document.getElementById("summary-start-quiz-btn-bottom").addEventListener("click", goToQuiz);
    const regenBtn = document.getElementById("summary-regenerate-btn");
    regenBtn.addEventListener("click", async () => {
      if (!AppState.currentLecture?.rawText) return;
      regenBtn.disabled = true;
      try {
        await this.runGenerationPipeline(AppState.currentLecture.rawText, AppState.currentLecture.fileName);
        showToast(getTranslation(AppState.lang, "summary.title"));
      } catch (err) {
        showToast(this.mapErrorToMessage(err));
      } finally {
        this.hideProgress();
        regenBtn.disabled = false;
      }
    });
  },

  populateUniversities() {
    const select = document.getElementById("university-select");
    if (!select) return;
    const prevValue = select.value;
    const lang = AppState.lang;

    select.innerHTML = UNIVERSITIES_CONFIG.map((u) => {
      const name = u.name[lang] || u.name.ar;
      return `<option value="${escapeHtml(u.id)}">${escapeHtml(name)}</option>`;
    }).join("") + `<option value="other">${escapeHtml(getTranslation(lang, "home.universityOther"))}</option>`;

    if (prevValue && Array.from(select.options).some((o) => o.value === prevValue)) {
      select.value = prevValue;
    }
    this.updateUniversityStyleHint();
  },

  bindUniversityEvents() {
    document.getElementById("university-select").addEventListener("change", () => {
      this.updateUniversityStyleHint();
    });
  },

  updateUniversityStyleHint() {
    const select = document.getElementById("university-select");
    const customWrap = document.getElementById("custom-university-wrap");
    const styleText = document.getElementById("university-style-text");
    const lang = AppState.lang;

    if (select.value === "other") {
      customWrap.classList.remove("hidden");
      styleText.textContent = getTranslation(lang, "home.customUniversityStyle");
    } else {
      customWrap.classList.add("hidden");
      const uni = UNIVERSITIES_CONFIG.find((u) => u.id === select.value);
      styleText.textContent = uni ? uni.styleLabel[lang] || uni.styleLabel.ar : "";
    }
  },

  getSelectedUniversityInfo() {
    const select = document.getElementById("university-select");
    const lang = AppState.lang;
    if (select.value === "other") {
      const customName = document.getElementById("custom-university-input").value.trim();
      return {
        isOther: true,
        name: customName,
        focus: "comprehensive",
        promptInstruction: "Balanced academic definitions and applied scenarios."
      };
    }
    const uni = UNIVERSITIES_CONFIG.find((u) => u.id === select.value) || UNIVERSITIES_CONFIG[0];
    return {
      isOther: false,
      name: uni.name[lang] || uni.name.ar,
      focus: uni.focus,
      promptInstruction: uni.promptInstruction
    };
  },

  updateAiNotice() {
    const notice = document.getElementById("no-api-notice");
    const settingsBtn = document.getElementById("open-settings-btn");
    const isProxy =
      Boolean(DEFAULT_AI_SETTINGS.useSharedApi) &&
      typeof AppState.aiSettings.endpoint === "string" &&
      (AppState.aiSettings.endpoint.trim().startsWith("/") ||
        AppState.aiSettings.endpoint.trim().includes("/api/gemini"));
    const hasKey = isProxy || Boolean(AppState.aiSettings.apiKey && AppState.aiSettings.apiKey.trim());
    if (notice) notice.classList.toggle("hidden", hasKey);
    if (settingsBtn) settingsBtn.classList.toggle("hidden", Boolean(DEFAULT_AI_SETTINGS.useSharedApi));
  },

  bindUploadEvents() {
    const dropZone = document.getElementById("drop-zone");
    const fileInput = document.getElementById("pdf-file-input");
    const clearBtn = document.getElementById("clear-file-btn");
    const processBtn = document.getElementById("process-pdf-btn");

    dropZone.addEventListener("click", () => fileInput.click());

    fileInput.addEventListener("change", () => {
      if (fileInput.files && fileInput.files[0]) {
        this.handleFileSelection(fileInput.files[0]);
      }
    });

    dropZone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropZone.classList.add("drag-over");
    });

    dropZone.addEventListener("dragleave", (event) => {
      if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove("drag-over");
    });

    dropZone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropZone.classList.remove("drag-over");
      const file = e.dataTransfer?.files?.[0];
      if (file) this.handleFileSelection(file);
    });

    clearBtn.addEventListener("click", () => {
      AppState.selectedFile = null;
      fileInput.value = "";
      document.getElementById("selected-file-bar").classList.add("hidden");
      document.getElementById("choose-file-btn").focus({ preventScroll: true });
      this.hideHomeError();
    });

    processBtn.addEventListener("click", () => this.handleProcessClick());
  },

  handleFileSelection(file) {
    this.hideHomeError();
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    if (!isPdf) {
      this.showHomeError(getTranslation(AppState.lang, "errors.invalidFileType"));
      return;
    }
    if (file.size === 0) {
      this.showHomeError(getTranslation(AppState.lang, "errors.emptyFile"));
      return;
    }

    AppState.selectedFile = file;
    document.getElementById("selected-file-name").textContent = file.name;
    this.updateSelectedFileSizeLabel();
    document.getElementById("selected-file-bar").classList.remove("hidden");
  },

  updateSelectedFileSizeLabel() {
    const sizeEl = document.getElementById("selected-file-size");
    if (!AppState.selectedFile || !sizeEl) return;
    const kb = Math.max(1, Math.round(AppState.selectedFile.size / 1024));
    sizeEl.textContent = `(${getTranslation(AppState.lang, "home.fileSizeKb", { size: kb })})`;
  },

  showHomeError(msg) {
    const box = document.getElementById("home-error-box");
    box.textContent = msg;
    box.classList.remove("hidden");
  },

  hideHomeError() {
    document.getElementById("home-error-box").classList.add("hidden");
  },

  setProgress(percent, statusText) {
    const wrap = document.getElementById("process-progress-wrap");
    wrap.classList.remove("hidden");
    document.getElementById("process-progress-fill").style.width = `${percent}%`;
    document.getElementById("process-percent-text").textContent = `${percent}%`;
    document.getElementById("process-status-text").textContent = statusText;
  },

  hideProgress() {
    document.getElementById("process-progress-wrap").classList.add("hidden");
  },

  async handleProcessClick() {
    this.hideHomeError();
    const lang = AppState.lang;

    if (!AppState.selectedFile) {
      this.showHomeError(getTranslation(lang, "errors.noFileSelected"));
      return;
    }

    const uniInfo = this.getSelectedUniversityInfo();
    if (uniInfo.isOther && !uniInfo.name) {
      this.showHomeError(getTranslation(lang, "errors.enterCustomUniversity"));
      document.getElementById("custom-university-input").focus();
      return;
    }

    const processBtn = document.getElementById("process-pdf-btn");
    processBtn.disabled = true;
    const source = document.querySelector(".upload-source");
    source.inert = true;

    // طلب إذن الإشعارات بلطف عند بدء التحليل لتنبيه المستخدم إذا خرج من الصفحة
    NotifyManager.requestPermission();

    try {
      this.setProgress(5, getTranslation(lang, "home.readingPdf"));
      const extractedText = await PdfExtractor.extractText(AppState.selectedFile, (current, total) => {
        const pct = Math.min(70, Math.round((current / total) * 70));
        this.setProgress(pct, getTranslation(lang, "home.readingPageProgress", { current, total }));
      });

      await this.runGenerationPipeline(extractedText, AppState.selectedFile.name);
    } catch (err) {
      this.showHomeError(this.mapErrorToMessage(err));
      NotifyManager.notifyError();
    } finally {
      this.hideProgress();
      processBtn.disabled = false;
      source.inert = false;
    }
  },

  async runGenerationPipeline(rawText, fileName) {
    const lang = AppState.lang;
    const uniInfo = this.getSelectedUniversityInfo();
    const mode = "ai";

    this.setProgress(80, getTranslation(lang, "home.generatingContent"));

    const generated = await generateContent(rawText, {
      mode,
      lang,
      universityName: uniInfo.name || getTranslation(lang, "home.universityOther"),
      universityFocus: uniInfo.focus,
      universityPrompt: uniInfo.promptInstruction,
      aiSettings: AppState.aiSettings
    });

    this.setProgress(100, getTranslation(lang, "home.generatingContent"));

    const lectureRecord = {
      id: `lec_${Date.now()}`,
      fileName,
      date: new Date().toISOString(),
      universityName: uniInfo.name || getTranslation(lang, "home.universityOther"),
      lang,
      mode,
      rawText: rawText.slice(0, 35000),
      content: generated,
      lastScore: null,
      bestScore: null
    };

    ResultsHistory.saveLecture(lectureRecord);
    this.showLecture(lectureRecord);
    NotifyManager.notifyReady(fileName);
  },

  mapErrorToMessage(err) {
    const lang = AppState.lang;
    switch (err.message) {
      case "INVALID_FILE_TYPE":
        return getTranslation(lang, "errors.invalidFileType");
      case "EMPTY_FILE":
        return getTranslation(lang, "errors.emptyFile");
      case "NO_FILE":
        return getTranslation(lang, "errors.noFileSelected");
      case "PDF_LIB_MISSING":
        return getTranslation(lang, "errors.pdfLibMissing");
      case "PDF_READ_FAILED":
        return getTranslation(lang, "errors.pdfReadFailed");
      case "SCANNED_PDF":
        return getTranslation(lang, "errors.scannedPdf");
      case "INSUFFICIENT_TEXT":
        return getTranslation(lang, "errors.insufficientText", { chars: err.chars || 0 });
      case "API_KEY_MISSING":
        return getTranslation(lang, "errors.apiKeyMissing");
      case "AI_BUSY":
        return getTranslation(lang, "errors.aiBusy");
      case "API_REQUEST_FAILED":
        return getTranslation(lang, "errors.apiRequestFailed", { reason: err.reason || "" });
      case "INVALID_JSON_SCHEMA":
        return getTranslation(lang, "errors.invalidJsonSchema");
      default:
        return err.message || getTranslation(lang, "errors.pdfReadFailed");
    }
  },

  bindSettingsModal() {
    if (DEFAULT_AI_SETTINGS.useSharedApi) {
      const settingsBtn = document.getElementById("open-settings-btn");
      if (settingsBtn) settingsBtn.classList.add("hidden");
      return;
    }

    const providerSelect = document.getElementById("ai-provider-select");
    const apiKeyInput = document.getElementById("ai-apikey-input");
    const modelInput = document.getElementById("ai-model-input");
    const endpointInput = document.getElementById("ai-endpoint-input");
    const endpointGroup = document.getElementById("ai-endpoint-group");

    const geminiHelpLink = document.getElementById("gemini-key-help");

    const syncEndpointVisibility = () => {
      const p = providerSelect.value;
      endpointGroup.classList.toggle("hidden", p === "gemini");
      if (geminiHelpLink) geminiHelpLink.classList.toggle("hidden", p !== "gemini");
      if (p === "openai" && !endpointInput.value) {
        endpointInput.value = "https://api.openai.com/v1/chat/completions";
      }
    };

    providerSelect.addEventListener("change", () => {
      syncEndpointVisibility();
      if (providerSelect.value === "gemini") {
        modelInput.value = "gemini-3.8-flash";
      } else if (providerSelect.value === "openai") {
        modelInput.value = "gpt-4o-mini";
        endpointInput.value = "https://api.openai.com/v1/chat/completions";
      }
    });

    document.getElementById("open-settings-btn").addEventListener("click", () => {
      providerSelect.value = AppState.aiSettings.provider || "gemini";
      apiKeyInput.value = AppState.aiSettings.apiKey || "";
      modelInput.value = AppState.aiSettings.model || "gemini-3.8-flash";
      endpointInput.value = AppState.aiSettings.endpoint || "https://api.openai.com/v1/chat/completions";
      syncEndpointVisibility();
      openModal("modal-settings");
    });

    document.getElementById("save-settings-btn").addEventListener("click", () => {
      const selectedProvider = providerSelect.value;
      const rawModel = modelInput.value.trim();
      const resolvedModel =
        selectedProvider === "gemini" ? normalizeGeminiModel(rawModel) : rawModel || "gpt-4o-mini";
      AppState.aiSettings = {
        provider: selectedProvider,
        apiKey: apiKeyInput.value.trim(),
        model: resolvedModel,
        endpoint: endpointInput.value.trim() || "https://api.openai.com/v1/chat/completions"
      };
      StorageManager.set(STORAGE_KEYS.AI_SETTINGS, AppState.aiSettings);
      this.updateAiNotice();
      closeModal("modal-settings");
      showToast(getTranslation(AppState.lang, "settings.savedToast"));
    });

    document.getElementById("clear-apikey-btn").addEventListener("click", () => {
      apiKeyInput.value = "";
      AppState.aiSettings.apiKey = "";
      StorageManager.set(STORAGE_KEYS.AI_SETTINGS, AppState.aiSettings);
      this.updateAiNotice();
      showToast(getTranslation(AppState.lang, "settings.savedToast"));
    });
  }
};

/* =========================================================
   نقطة التشغيل عند اكتمال تحميل DOM + تأثير الإمالة ثلاثي الأبعاد
   ========================================================= */
function initScrollMotion() {
  const root = document.documentElement;
  const narrow = window.matchMedia("(max-width: 760px)");
  const emblems = document.querySelectorAll(".hero-emblem");
  const water = document.querySelector(".water");
  const sky = document.querySelector(".sky");
  const journey = document.querySelector(".sky-journey");
  const lite = navigator.connection?.saveData || navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 2;
  root.toggleAttribute("data-lite-motion", Boolean(lite));
  let frame = 0;
  let skyOffset = -1;
  let x = 0;
  let y = 0;

  function update() {
    frame = 0;
    const height = Math.max(1, window.innerHeight);
    const offset = Math.min(height, Math.max(0, window.scrollY));
    if (offset !== skyOffset) {
      const progress = offset / height;
      journey.style.setProperty("--flight", Math.min(1, progress * 2.5));
      journey.style.setProperty("--campus", Math.max(0, Math.min(1, (progress - .22) / .66)));
      sky.style.setProperty("--sky-y", `${-Math.round(offset * .055)}px`);
      skyOffset = offset;
    }
    if (root.hasAttribute("data-reduce-motion")) return;
    if (!lite) {
      water.style.setProperty("--flow-x", `${x * 1.7}vw`);
      water.style.setProperty("--flow-y", `${y * 1.9}vh`);
    }
    const emblem = document.querySelector(".view.active .hero-emblem");
    if (!emblem || emblem.closest(".out-of-frame")) return;
    const compact = narrow.matches || emblem.closest(".section-intro");
    if (!lite) {
      emblem.style.setProperty("--tilt-x", `${-y * 8}deg`);
      emblem.style.setProperty("--tilt-y", `${x * 12}deg`);
    }
    const range = compact ? 300 : Math.min(760, window.innerHeight);
    const section = emblem.closest(".view");
    const progress = Math.min(1, Math.max(0, (window.scrollY - section.offsetTop) / range));
    // Leave room for the copy below the logo on narrow screens.
    const distance = compact ? 34 : range * 0.28;
    emblem.style.setProperty("--drift", `${progress * distance}px`);
    emblem.style.setProperty("--zoom", 1 - progress * 0.24);
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  if (!lite) {
    const follow = event => {
      if (!event.isPrimary || root.hasAttribute("data-reduce-motion")) return;
      x = event.clientX / window.innerWidth * 2 - 1;
      y = event.clientY / window.innerHeight * 2 - 1;
      schedule();
    };
    const center = () => {
      x = y = 0;
      schedule();
    };
    document.addEventListener("pointerdown", follow, { passive: true });
    document.addEventListener("pointermove", follow, { passive: true });
    document.addEventListener("pointerup", event => {
      if (event.pointerType !== "mouse") center();
    });
    document.addEventListener("pointercancel", center);
    document.addEventListener("pointerleave", center);
    window.addEventListener("blur", center);
  }
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", () => {
    skyOffset = -1;
    schedule();
  });
  const changes = new MutationObserver(schedule);
  changes.observe(root, { attributes: true, attributeFilter: ["data-reduce-motion"] });
  const visibility = new IntersectionObserver(entries => {
    for (const entry of entries) {
      entry.target.closest(".view").classList.toggle("out-of-frame", !entry.isIntersecting);
    }
  }, { rootMargin: "60px" });
  emblems.forEach(emblem => {
    visibility.observe(emblem.parentElement);
    changes.observe(emblem.closest(".view"), { attributes: true, attributeFilter: ["class"] });
  });
  update();

  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) entry.target.classList.add("in-sight");
      else if (entry.boundingClientRect.top >= window.innerHeight) {
        entry.target.classList.remove("in-sight");
      }
    }
  });
  document.querySelectorAll(".upload-header, .upload-workspace, .section-intro, .view > .card, .mistakes-section")
    .forEach(panel => reveal.observe(panel));
}

function init3DTilt() {
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (!finePointer || window.matchMedia("(prefers-reduced-motion: reduce)").matches
      || document.documentElement.hasAttribute("data-lite-motion")) return;

  const selector = ".history-item, .stat-box, .summary-point-card";
  let activeCard = null;

  document.addEventListener("pointermove", (e) => {
    const target = document.documentElement.hasAttribute("data-reduce-motion") ? null : e.target.closest(selector);
    if (activeCard && activeCard !== target) {
      activeCard.style.transform = "";
      activeCard = null;
    }
    if (!target) return;
    activeCard = target;
    const rect = target.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    const rotY = (x * 6).toFixed(2);
    const rotX = (-y * 6).toFixed(2);
    target.style.transform = `perspective(850px) translateY(-3px) rotateX(${rotX}deg) rotateY(${rotY}deg)`;
  });

  document.addEventListener("pointerleave", () => {
    if (activeCard) {
      activeCard.style.transform = "";
      activeCard = null;
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  ThemeManager.init();
  UIController.init();
  I18nManager.init();
  QuizManager.init();
  ResultsHistory.init();
  initScrollMotion();
  init3DTilt();
});
