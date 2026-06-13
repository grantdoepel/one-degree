// One Degree — subscribe (Netlify Function + Blobs)
// POST { email } -> adds an email to the daily list (public, dedup).
// GET  (header x-admin-token: ADMIN_TOKEN) -> { count, subscribers }

const { getStore } = require("@netlify/blobs");
const KEY = "subscribers";
function blobStore(name){
  if (process.env.BLOBS_SITE_ID && process.env.BLOBS_TOKEN) return getStore({ name, siteID: process.env.BLOBS_SITE_ID, token: process.env.BLOBS_TOKEN });
  return getStore(name);
}
const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

exports.handler = async (event) => {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, x-admin-token",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Content-Type": "application/json",
  };
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: cors, body: "" };

  let store;
  try { store = blobStore("od-subscribers"); }
  catch (e) { return { statusCode: 500, headers: cors, body: JSON.stringify({ error: "Blobs unavailable: " + String(e) }) }; }
  const read = async () => (await store.get(KEY, { type: "json" })) || [];

  try {
    if (event.httpMethod === "POST") {
      const { email } = JSON.parse(event.body || "{}");
      const e = (email || "").trim().toLowerCase();
      if (!re.test(e)) return { statusCode: 400, headers: cors, body: JSON.stringify({ error: "Enter a valid email" }) };
      let list = await read();
      if (!list.some((x) => x.email === e)) { list.push({ email: e, ts: Date.now() }); await store.setJSON(KEY, list); }
      return { statusCode: 200, headers: cors, body: JSON.stringify({ ok: true }) };
    }
    if (event.httpMethod === "GET") {
      const token = event.headers["x-admin-token"] || event.headers["X-Admin-Token"];
      if (!process.env.ADMIN_TOKEN || token !== process.env.ADMIN_TOKEN) return { statusCode: 401, headers: cors, body: JSON.stringify({ error: "Unauthorized" }) };
      const list = await read();
      return { statusCode: 200, headers: cors, body: JSON.stringify({ count: list.length, subscribers: list }) };
    }
    return { statusCode: 405, headers: cors, body: JSON.stringify({ error: "Method not allowed" }) };
  } catch (e) {
    return { statusCode: 500, headers: cors, body: JSON.stringify({ error: String(e) }) };
  }
};
