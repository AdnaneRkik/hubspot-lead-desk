// A small client for the HubSpot CRM API, version 2026-09. The key is a service key with only contact, company and deal rights.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
const key = () => { if (process.env.HUBSPOT_KEY) return process.env.HUBSPOT_KEY; try { return readFileSync(`${homedir()}/.hubspot-demo-key`, "utf8").trim(); } catch { console.error('No HubSpot key. Set HUBSPOT_KEY, see "Run it" in the README.'); process.exit(1); } };
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function api(method, path, body, tries = 4) {
  const res = await fetch(`https://api.hubapi.com${path}`, { method, headers: { Authorization: `Bearer ${key()}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  // 429 means too many calls, 5xx means HubSpot is busy. Creating is only repeated after 429, because then nothing was made.
  if (tries && (res.status === 429 || (res.status >= 500 && method !== "POST"))) { await wait(res.status === 429 ? 1500 : 3000); return api(method, path, body, tries - 1); }
  const text = await res.text(); let data; try { data = text ? JSON.parse(text) : {}; } catch { data = {}; }
  if (!res.ok) throw Object.assign(new Error(`${method} ${path.split("?")[0]}: ${res.status} ${data.message || ""}`), { status: res.status, data });
  return data;
}
const O = "/crm/objects/2026-09";
export const create = (type, properties, associations = []) => api("POST", `${O}/${type}`, { properties, associations });
export const update = (type, id, properties) => api("PATCH", `${O}/${type}/${id}`, { properties });
export async function read(type, id, { by, properties = [], links = [] } = {}) {
  const q = new URLSearchParams({ properties: properties.join(","), ...(by ? { idProperty: by } : {}), ...(links.length ? { associations: links.join(",") } : {}) });
  try { return await api("GET", `${O}/${type}/${encodeURIComponent(id)}?${q}`); } catch (e) { if (e.status === 404) return null; throw e; }
}
export async function search(type, filters, properties = []) {
  await wait(220); // five searches a second for the whole account
  return (await api("POST", `${O}/${type}/search`, { filterGroups: [{ filters }], properties, limit: 50 })).results;
}
// The search of HubSpot runs a few seconds behind. Without this, two quick messages from one person become two contacts.
export async function waitUntilFound(type, id) {
  for (let i = 0; i < 25; i++) { if ((await search(type, [{ propertyName: "hs_object_id", operator: "EQ", value: id }])).length) return; await wait(800); }
  console.log(`  note: HubSpot search does not show ${type} ${id} yet`);
}
// Numbers that HubSpot gives to its standard links.
const KIND = { "contacts-companies": 1, "deals-contacts": 3, "deals-companies": 5, "notes-deals": 214, "notes-contacts": 202, "tasks-deals": 216, "tasks-contacts": 204 };
export const link = (from, to, id) => ({ to: { id }, types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: KIND[`${from}-${to}`] }] });
export const linked = (record, type) => [...new Set((record.associations?.[type]?.results || []).map((x) => x.id))];
