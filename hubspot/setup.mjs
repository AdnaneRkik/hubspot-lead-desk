// Prepares an empty HubSpot account: names of the stages, the extra deal fields and five made-up customers. Safe to run twice.
import { readFileSync } from "node:fs";
import { api, create, link, read, wait } from "./client.mjs";
import { STAGES, DEAL_FIELDS, LEGAL_BASIS } from "./config.mjs";
const P = "/crm/pipelines/2026-09/deals/default";
const now = (await api("GET", P)).stages, todo = Object.values(STAGES).filter(([id, label]) => now.find((s) => s.id === id)?.label !== label);
const deals = (await api("GET", "/crm/objects/2026-09/deals?limit=1")).results.length;
if (todo.length && deals) { console.error("This account already has deals. Renaming the stages would change how they look, so nothing was changed. Rename them by hand or use an empty account."); process.exit(1); }
for (const [id, label] of todo) await api("PATCH", `${P}/stages/${id}`, { label, metadata: now.find((s) => s.id === id).metadata });
console.log(`Stages: ${todo.length} renamed`);
try { await api("POST", "/crm/properties/2026-09/deals/groups", { name: "lead_desk", label: "Lead desk", displayOrder: 1 }); } catch (e) { if (e.status !== 409) throw e; }
let made = 0;
for (const f of DEAL_FIELDS) try { await api("POST", "/crm/properties/2026-09/deals", { groupName: "lead_desk", ...f }); made++; } catch (e) { if (e.status !== 409) throw e; }
console.log(`Deal fields: ${made} created`);
let people = 0;
for (const c of JSON.parse(readFileSync(new URL("../public/contacts.json", import.meta.url), "utf8"))) {
  if (await read("contacts", c.email, { by: "email" })) continue;
  const [firstname, ...last] = c.name.split(" "), company = c.company && await create("companies", { name: c.company, domain: c.email.split("@")[1], city: c.town });
  await create("contacts", { email: c.email, firstname, lastname: last.join(" "), phone: c.phone, city: c.town, ...(c.company ? { company: c.company } : {}), hs_legal_basis: LEGAL_BASIS }, company ? [link("contacts", "companies", company.id)] : []);
  people++;
}
console.log(`Customers: ${people} added`);
