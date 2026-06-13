// One Degree — anonymous analytics (Netlify Function + Blobs)
// POST { sid, e }  -> logs an anonymous event (no PII; sid is a random per-device id)
// GET  (header x-admin-token: ADMIN_TOKEN) -> aggregate stats incl. return rates
// Privacy: stores only a random session id, an event name, and a UTC day. No emails, names, or IPs.

const { getStore } = require("@netlify/blobs");
const KEY = "events";
const CAP = 8000;
function blobStore(name){
  if (process.env.BLOBS_SITE_ID && process.env.BLOBS_TOKEN) return getStore({ name, siteID: process.env.BLOBS_SITE_ID, token: process.env.BLOBS_TOKEN });
  return getStore(name);
}
const dayKey = () => new Date().toISOString().slice(0, 10);

exports.handler = async (event) => {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, x-admin-token",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Content-Type": "application/json",
  };
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: cors, body: "" };

  let store;
  try { store = blobStore("od-events"); }
  catch (e) { return { statusCode: 500, headers: cors, body: JSON.stringify({ error: "Blobs unavailable: " + String(e) }) }; }
  const read = async () => (await store.get(KEY, { type: "json" })) || [];

  try {
    if (event.httpMethod === "POST") {
      const { sid, e } = JSON.parse(event.body || "{}");
      if (!sid || !e) return { statusCode: 400, headers: cors, body: JSON.stringify({ error: "Need sid + e" }) };
      let list = await read();
      list.push({ sid: String(sid).slice(0, 40), e: String(e).slice(0, 30), day: dayKey(), ts: Date.now() });
      if (list.length > CAP) list = list.slice(-CAP);
      await store.setJSON(KEY, list);
      return { statusCode: 200, headers: cors, body: JSON.stringify({ ok: true }) };
    }

    if (event.httpMethod === "GET") {
      const token = event.headers["x-admin-token"] || event.headers["X-Admin-Token"];
      if (!process.env.ADMIN_TOKEN || token !== process.env.ADMIN_TOKEN) return { statusCode: 401, headers: cors, body: JSON.stringify({ error: "Unauthorized" }) };
      const list = await read();

      const sids = {};            // sid -> Set of distinct days with an "open"
      const byEvent = {};         // event name -> count
      const opensByDay = {};      // day -> Set of sids that opened
      list.forEach((row) => {
        byEvent[row.e] = (byEvent[row.e] || 0) + 1;
        if (row.e === "open") {
          (sids[row.sid] = sids[row.sid] || new Set()).add(row.day);
          (opensByDay[row.day] = opensByDay[row.day] || new Set()).add(row.sid);
        }
      });

      const sidList = Object.values(sids).map((s) => s.size);
      const uniquePeople = sidList.length;
      const returned2 = sidList.filter((n) => n >= 2).length;
      const returned3 = sidList.filter((n) => n >= 3).length;
      const opensByDayCounts = Object.fromEntries(Object.entries(opensByDay).map(([d, s]) => [d, s.size]));

      return {
        statusCode: 200, headers: cors,
        body: JSON.stringify({
          uniquePeople,
          returned2, returned3,
          returnRate2: uniquePeople ? Math.round((returned2 / uniquePeople) * 100) : 0,
          returnRate3: uniquePeople ? Math.round((returned3 / uniquePeople) * 100) : 0,
          completes: byEvent.complete || 0,
          reflections: byEvent.reflect || 0,
          invitesCreated: byEvent.invite || 0,
          invitesOpened: byEvent.invite_opened || 0,
          comparesViewed: byEvent.compare || 0,
          subscribes: byEvent.subscribe || 0,
          totalEvents: list.length,
          opensByDay: opensByDayCounts,
        }),
      };
    }

    return { statusCode: 405, headers: cors, body: JSON.stringify({ error: "Method not allowed" }) };
  } catch (e) {
    return { statusCode: 500, headers: cors, body: JSON.stringify({ error: String(e) }) };
  }
};
