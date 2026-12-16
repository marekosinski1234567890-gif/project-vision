const MAX_IMAGE_LENGTH = 4_000_000;
const IMAGE_DATA_URL = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

module.exports = async function describeScene(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const host = req.headers.host;
  const origin = req.headers.origin;
  const forwardedProto = req.headers["x-forwarded-proto"];
  const isLocal = host && /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
  if (!isLocal && forwardedProto !== "https") {
    return res.status(426).json({ error: "HTTPS is required." });
  }
  if (origin) {
    try {
      if (new URL(origin).host !== host) return res.status(403).json({ error: "Cross-origin requests are not allowed." });
    } catch {
      return res.status(400).json({ error: "Invalid request origin." });
    }
  }

  const contentType = req.headers["content-type"] || "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    return res.status(415).json({ error: "Send a JSON request." });
  }
  const rawBody = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
  if (Buffer.byteLength(rawBody, "utf8") > MAX_IMAGE_LENGTH + 100) {
    return res.status(413).json({ error: "Image is too large." });
  }
  let body;
  try {
    body = typeof req.body === "object" && req.body !== null ? req.body : JSON.parse(rawBody);
  } catch {
    return res.status(400).json({ error: "Invalid JSON request." });
  }
  if (body?.consent !== true) {
    return res.status(400).json({ error: "Explicit consent is required before sending an image for a description." });
  }
  if (!body || typeof body.image !== "string" || body.image.length > MAX_IMAGE_LENGTH) {
    return res.status(400).json({ error: "Provide a supported image smaller than 3 MB." });
  }
  const imageMatch = IMAGE_DATA_URL.exec(body.image);
  if (!imageMatch) return res.status(400).json({ error: "Image must be JPEG, PNG, or WebP data." });
  const imageBytes = Buffer.from(imageMatch[2], "base64");
  if (!imageBytes.length || imageBytes.length > 3_000_000) {
    return res.status(400).json({ error: "Image must be smaller than 3 MB." });
  }
  const imageType = imageMatch[1];
  const isJpeg = imageType === "jpeg" && imageBytes[0] === 0xff && imageBytes[1] === 0xd8 && imageBytes[2] === 0xff;
  const isPng = imageType === "png" && imageBytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = imageType === "webp" && imageBytes.toString("ascii", 0, 4) === "RIFF" && imageBytes.toString("ascii", 8, 12) === "WEBP";
  if (!isJpeg && !isPng && !isWebp) {
    return res.status(400).json({ error: "Image contents do not match the declared image type." });
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!apiKey || !model) {
    return res.status(503).json({ error: "AI descriptions are not configured on the server." });
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);
  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": origin || `https://${host}`,
        "X-Title": "Vision Object Detection"
      },
      body: JSON.stringify({
        model,
        max_tokens: 300,
        reasoning: { effort: "low" },
        messages: [{
          role: "user",
          content: [
            { type: "text", text: "Describe the visible scene briefly and objectively. Mention visible objects and their arrangement. Do not infer identity or sensitive personal traits." },
            { type: "image_url", image_url: { url: body.image } }
          ]
        }]
      })
    });
    if (!response.ok) {
      console.error("OpenRouter request failed with status", response.status);
      const message = response.status === 401 || response.status === 403
        ? "OpenRouter rejected the server API key. Check that it is active and saved in the server environment."
        : response.status === 404
          ? "The configured OpenRouter model was not found. Check its exact model ID."
          : response.status === 402 || response.status === 429
            ? "OpenRouter could not process the request because of a credit or rate limit."
            : "The AI service could not create a description. Try again later.";
      return res.status(502).json({ error: message });
    }
    const result = await response.json();
    const description = result.choices?.[0]?.message?.content;
    if (typeof description !== "string" || !description.trim()) {
      console.error("OpenRouter returned no description.");
      return res.status(502).json({ error: "The AI service returned an empty description." });
    }
    return res.status(200).json({ description: description.trim().slice(0, 2000) });
  } catch (error) {
    console.error("Scene description request failed:", error.name);
    return res.status(error.name === "AbortError" ? 504 : 502).json({
      error: error.name === "AbortError" ? "The AI service timed out. Try again." : "The AI service is temporarily unavailable."
    });
  } finally {
    clearTimeout(timeout);
  }
};
