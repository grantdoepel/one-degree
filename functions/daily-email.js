// One Degree — daily email (scheduled Netlify Function)
// Sends each subscriber the day's story every morning via Resend.
// Schedule is set in netlify.toml. You can also hit /.netlify/functions/daily-email to test-send now.
// Needs: RESEND_API_KEY (and ideally EMAIL_FROM = "One Degree <hello@yourverifieddomain>").

const { getStore } = require("@netlify/blobs");
function blobStore(name){
  if (process.env.BLOBS_SITE_ID && process.env.BLOBS_TOKEN) return getStore({ name, siteID: process.env.BLOBS_SITE_ID, token: process.env.BLOBS_TOKEN });
  return getStore(name);
}

function dayOfYear() {
  const n = new Date();
  const s = new Date(n.getFullYear(), 0, 0);
  return Math.floor((n - s) / 86400000);
}

exports.handler = async () => {
  if (!process.env.RESEND_API_KEY) return { statusCode: 200, body: "No RESEND_API_KEY set — skipped." };
  const site = process.env.URL || "https://one-degree.netlify.app";

  // build the story list: the shared library + any admin-added stories
  let stories = [];
  try { const r = await fetch(site + "/stories.json"); if (r.ok) stories = await r.json(); } catch (e) {}
  try {
    const extra = (await blobStore("od-stories").get("stories", { type: "json" })) || [];
    extra.forEach((s) => { if (s && s.id && s.story && s.q && !stories.some((x) => x.id === s.id)) stories.push(s); });
  } catch (e) {}
  if (!stories.length) return { statusCode: 200, body: "No stories available." };

  const m = stories[dayOfYear() % stories.length];

  let subs = [];
  try { subs = (await blobStore("od-subscribers").get("subscribers", { type: "json" })) || []; } catch (e) {}
  if (!subs.length) return { statusCode: 200, body: "No subscribers yet." };

  const from = process.env.EMAIL_FROM || "One Degree <onboarding@resend.dev>";
  const story = String(m.story || "");
  const html = `<div style="font-family:Georgia,'Times New Roman',serif;max-width:520px;margin:0 auto;color:#16130F;padding:8px">
  <p style="color:#C75B39;font-size:12px;letter-spacing:2px;text-transform:uppercase;margin:0 0 6px">Today's light</p>
  <h2 style="font-weight:500;font-size:22px;margin:0 0 14px">${m.name}</h2>
  <p style="font-size:17px;line-height:1.65;margin:0 0 18px">${story}</p>
  <p style="font-size:18px;font-style:italic;line-height:1.45;margin:0 0 22px">${m.q}</p>
  <p style="margin:0 0 22px"><a href="${site}" style="display:inline-block;background:#C75B39;color:#fff;text-decoration:none;padding:12px 26px;border-radius:999px;font-family:Arial,sans-serif;font-size:15px">Open today's moment</a></p>
  <p style="font-size:12px;color:#9d9484;font-family:Arial,sans-serif;margin:0">One Degree · one story, one person, one degree closer.</p>
</div>`;

  let sent = 0, failed = 0;
  for (const sub of subs) {
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [sub.email], subject: "Today's light · One Degree", html }),
      });
      if (r.ok) sent++; else failed++;
    } catch (e) { failed++; }
  }
  return { statusCode: 200, body: JSON.stringify({ story: m.id, sent, failed, total: subs.length }) };
};
