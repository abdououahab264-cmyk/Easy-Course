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

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: { message: "Method not allowed" } });
  }

  const keys = collectApiKeys(process.env);
  if (keys.length === 0) {
    return res.status(500).json({ error: { message: "GEMINI_API_KEY is not configured on the server" } });
  }

  const start = rrIndex % keys.length;
  rrIndex = (rrIndex + 1) % keys.length;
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

  res.status(lastStatus);
  res.setHeader("Content-Type", lastContentType);
  return res.send(lastText);
};
