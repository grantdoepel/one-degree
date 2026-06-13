// One Degree — content store (Netlify Function + Blobs)
// GET    -> all stories (JSON array)
// POST   -> add/update a story  (header x-admin-token: ADMIN_TOKEN)  body: {name,loc,story,q,carry,deepen?,face?,id?}
// DELETE -> ?id=<id>            (header x-admin-token: ADMIN_TOKEN)
// The app falls back to its built-in stories if this ever errors, so the live site never breaks.

const { getStore } = require("@netlify/blobs");
const KEY = "stories";
function blobStore(name){
  if (process.env.BLOBS_SITE_ID && process.env.BLOBS_TOKEN) return getStore({ name, siteID: process.env.BLOBS_SITE_ID, token: process.env.BLOBS_TOKEN });
  return getStore(name);
}

function slug(s){ return (s||"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,40); }

exports.handler = async (event) => {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, x-admin-token",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Content-Type": "application/json",
  };
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: cors, body: "" };

  let store;
  try { store = blobStore("od-stories"); }
  catch (e) { return { statusCode: 500, headers: cors, body: JSON.stringify({ error: "Blobs unavailable: " + String(e) }) }; }

  const readList = async () => (await store.get(KEY, { type: "json" })) || [];

  try {
    if (event.httpMethod === "GET") {
      return { statusCode: 200, headers: cors, body: JSON.stringify(await readList()) };
    }

    // mutations require the admin token
    const token = event.headers["x-admin-token"] || event.headers["X-Admin-Token"];
    if (!process.env.ADMIN_TOKEN || token !== process.env.ADMIN_TOKEN) {
      return { statusCode: 401, headers: cors, body: JSON.stringify({ error: "Unauthorized" }) };
    }

    if (event.httpMethod === "POST") {
      const s = JSON.parse(event.body || "{}");
      if (!s.name || !s.story || !s.q || !s.carry) {
        return { statusCode: 400, headers: cors, body: JSON.stringify({ error: "Need name, story, q (question), carry" }) };
      }
      s.id = s.id || slug(s.name);
      if (s.face) s.face = Number(s.face) || 0;
      if (!s.deepen) s.deepen = null;
      let list = await readList();
      list = list.filter((x) => x.id !== s.id);
      list.push(s);
      await store.setJSON(KEY, list);
      return { statusCode: 200, headers: cors, body: JSON.stringify({ ok: true, id: s.id, count: list.length }) };
    }

    if (event.httpMethod === "DELETE") {
      const id = (event.queryStringParameters || {}).id;
      let list = await readList();
      list = list.filter((x) => x.id !== id);
      await store.setJSON(KEY, list);
      return { statusCode: 200, headers: cors, body: JSON.stringify({ ok: true, count: list.length }) };
    }

    return { statusCode: 405, headers: cors, body: JSON.stringify({ error: "Method not allowed" }) };
  } catch (e) {
    return { statusCode: 500, headers: cors, body: JSON.stringify({ error: String(e) }) };
  }
};
