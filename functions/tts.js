// One Degree — Text-to-Speech proxy (Netlify Function)
// POST { text, voice } -> returns audio/mpeg (base64).
// Keeps the OpenAI key server-side. Set OPENAI_API_KEY in Netlify env vars.
// OpenAI tts-1 voices: alloy, echo, fable, onyx, nova, shimmer.

exports.handler = async (event) => {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: cors, body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers: cors, body: "Method not allowed" };

  try {
    const { text, voice } = JSON.parse(event.body || "{}");
    if (!text || !text.trim()) return { statusCode: 400, headers: cors, body: "Missing text" };
    if (!process.env.OPENAI_API_KEY) return { statusCode: 500, headers: cors, body: "OPENAI_API_KEY not set" };

    const allowed = ["alloy", "echo", "fable", "onyx", "nova", "shimmer"];
    const v = allowed.includes(voice) ? voice : "onyx";

    const r = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "tts-1",
        voice: v,
        input: text.slice(0, 4000),
        response_format: "mp3",
        speed: 0.95,
      }),
    });

    if (!r.ok) {
      const detail = await r.text();
      return { statusCode: r.status, headers: cors, body: `TTS upstream error: ${detail}` };
    }

    const buf = Buffer.from(await r.arrayBuffer());
    return {
      statusCode: 200,
      headers: { ...cors, "Content-Type": "audio/mpeg" },
      body: buf.toString("base64"),
      isBase64Encoded: true,
    };
  } catch (e) {
    return { statusCode: 500, headers: cors, body: `Server error: ${String(e)}` };
  }
};
