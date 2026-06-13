// One Degree — Compare reveal (Netlify Function)
// POST { person, question, reader, other, readerReflection, otherReflection }
// -> { reveal } : a short, warm sentence naming where two people's reactions met and differed.
// Uses the same OPENAI_API_KEY as the voice function.

exports.handler = async (event) => {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: cors, body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers: cors, body: "Method not allowed" };

  try {
    const { person, question, reader, other, readerReflection, otherReflection } = JSON.parse(event.body || "{}");
    if (!readerReflection || !otherReflection) return { statusCode: 400, headers: cors, body: "Need both reflections" };
    if (!process.env.OPENAI_API_KEY) return { statusCode: 500, headers: cors, body: "OPENAI_API_KEY not set" };

    const sys = [
      "You write for One Degree, an app that helps two people grow closer through one shared story.",
      "Two people went through the same short true story about a real person and answered the same question.",
      "Reflect back, in 2–3 warm, plain sentences, where their two reactions MET and where they DIVERGED — as a small, true revelation about the two of them.",
      "Rules: address the reader as 'you' and refer to the other person by their first name. Be specific to what they actually wrote. Never judge, rank, score, or use percentages. Don't praise, don't be saccharine, don't restate the story. If they felt the same, say so plainly, then name the one degree of difference. Under 50 words. End on something that invites them toward each other, not apart.",
    ].join(" ");

    const usr = `Story is about: ${person || "a stranger"}.
Question both answered: "${question}"
${reader || "You"} wrote: "${readerReflection}"
${other || "Your person"} wrote: "${otherReflection}"

Write the reveal, addressed to ${reader || "you"}, referring to ${other || "the other person"} by name.`;

    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.7,
        max_tokens: 130,
        messages: [
          { role: "system", content: sys },
          { role: "user", content: usr },
        ],
      }),
    });

    if (!r.ok) {
      const detail = await r.text();
      return { statusCode: r.status, headers: cors, body: `Compare upstream error: ${detail}` };
    }
    const data = await r.json();
    const reveal = (data.choices && data.choices[0] && data.choices[0].message.content || "").trim();
    return { statusCode: 200, headers: { ...cors, "Content-Type": "application/json" }, body: JSON.stringify({ reveal }) };
  } catch (e) {
    return { statusCode: 500, headers: cors, body: `Server error: ${String(e)}` };
  }
};
