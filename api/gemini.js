function collectApiKeys(env) {
  const keys = [];
  const addRaw = (raw) => {
    if (!raw) return;
    String(raw)
      .split(/[\s,;]+/)
      .map((k) => k.trim())
      .filter(Boolean)
      .forEach((k) => {
        if (!keys.includes(k)) keys.push(k);
      });
  };
  addRaw(env.GEMINI_API_KEY);
  for (let i = 1; i <= 10; i += 1) {
    addRaw(env[`GEMINI_API_KEY_${i}`]);
  }
  return keys;
}

let rrIndex = 0;

async function callOpenAiCompatible({ url, apiKey, model, systemPrompt, userPrompt, extraHeaders = {}, useJsonFormat = true }) {
  const payload = {
    model,
    temperature: 0.3,
    messages: [
      ...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []),
      { role: "user", content: userPrompt }
    ]
  };
  if (useJsonFormat) {
    payload.response_format = { type: "json_object" };
  }
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...extraHeaders
    },
    body: JSON.stringify(payload)
  });
  const text = await res.text();
  if (!res.ok) {
    return { ok: false, status: res.status, text };
  }
  const parsed = JSON.parse(text);
  const content = parsed?.choices?.[0]?.message?.content || "";
  return {
    ok: true,
    status: 200,
    text: JSON.stringify({
      steps: [{ type: "model_output", status: "done", content: [{ type: "text", text: content }] }]
    })
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: { message: "Method not allowed" } });
  }

  const keys = collectApiKeys(process.env);
  const groqKey = (process.env.GROQ_API_KEY || "").trim();
  const openRouterKey = (process.env.OPENROUTER_API_KEY || "").trim();

  if (keys.length === 0 && !groqKey && !openRouterKey) {
    return res.status(500).json({ error: { message: "GEMINI_API_KEY is not configured on the server" } });
  }

  const start = keys.length > 0 ? rrIndex % keys.length : 0;
  if (keys.length > 0) rrIndex = (rrIndex + 1) % keys.length;
  const orderedKeys = [...keys.slice(start), ...keys.slice(0, start)];

  let lastStatus = 502;
  let lastContentType = "application/json";
  let lastText = JSON.stringify({ error: { message: "Upstream request failed" } });

  for (const apiKey of orderedKeys) {
    try {
      const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify(req.body || {})
      });

      lastStatus = upstream.status;
      lastContentType = upstream.headers.get("content-type") || "application/json";
      lastText = await upstream.text();

      if (upstream.ok || (upstream.status !== 429 && upstream.status !== 503)) {
        res.status(lastStatus);
        res.setHeader("Content-Type", lastContentType);
        return res.send(lastText);
      }
    } catch (err) {
      lastStatus = 502;
      lastContentType = "application/json";
      lastText = JSON.stringify({ error: { message: err?.message || "Upstream request failed" } });
    }
  }

  // Fallback to free OpenAI-compatible providers (Groq, OpenRouter) if configured
  const systemPrompt = req.body?.system_instruction || "";
  const userPrompt = typeof req.body?.input === "string" ? req.body.input : JSON.stringify(req.body?.input || "");

  const fallbacks = [];
  if (groqKey) {
    fallbacks.push({
      url: "https://api.groq.com/openai/v1/chat/completions",
      apiKey: groqKey,
      model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile"
    });
  }
  if (openRouterKey) {
    const orModels = process.env.OPENROUTER_MODEL
      ? [process.env.OPENROUTER_MODEL]
      : [
          "openrouter/free",
          "google/gemma-3-27b-it:free",
          "meta-llama/llama-3.3-70b-instruct:free",
          "mistralai/mistral-small-3.1-24b-instruct:free"
        ];
    for (const orModel of orModels) {
      fallbacks.push({
        url: "https://openrouter.ai/api/v1/chat/completions",
        apiKey: openRouterKey,
        model: orModel,
        useJsonFormat: false,
        extraHeaders: { "HTTP-Referer": "https://easy-course-indol.vercel.app" }
      });
    }
  }

  for (const fb of fallbacks) {
    try {
      const result = await callOpenAiCompatible({ ...fb, systemPrompt, userPrompt });
      if (result.ok) {
        res.status(200);
        res.setHeader("Content-Type", "application/json");
        return res.send(result.text);
      }
      lastStatus = result.status;
      lastText = result.text;
    } catch (err) {
      lastStatus = 502;
      lastText = JSON.stringify({ error: { message: err?.message || "Fallback provider failed" } });
    }
  }

  res.status(lastStatus);
  res.setHeader("Content-Type", lastContentType);
  return res.send(lastText);
};
