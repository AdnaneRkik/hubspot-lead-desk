// Files one enquiry in HubSpot: contact, company, deal with points and draft reply, a note and a task. Running it again changes nothing.
import { createHash } from "node:crypto";
import { api, create, link, linked, read, search, update, waitUntilFound } from "./client.mjs";
import { stage, LEGAL_BASIS, OWNER } from "./config.mjs";
import { handle } from "../functions/_lib/leads/core.js";
import { SERVICES, digits, domainOf, sameCompany } from "../functions/_lib/leads/rules.js";

const PERSON = ["firstname", "lastname", "email", "phone", "company"];
const person = (c) => ({ id: c.id, name: [c.properties.firstname, c.properties.lastname].filter(Boolean).join(" "), email: c.properties.email, phone: c.properties.phone, company: c.properties.company, url: c.url });
const html = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
export const enquiryId = (text) => "E-" + createHash("sha256").update(text.toLowerCase().replace(/\s+/g, " ").trim()).digest("hex").slice(0, 10);

// The few people it could be: same email, same phone number, or same last name.
export async function lookUp(r) {
  const found = new Map(), keep = (c) => c && found.set(c.id, person(c));
  if (r.email) keep(await read("contacts", r.email, { by: "email", properties: PERSON }));
  if (!found.size && r.phone) (await search("contacts", [{ propertyName: "hs_searchable_calculated_phone_number", operator: "CONTAINS_TOKEN", value: "*" + digits(r.phone).slice(-9) }], PERSON)).forEach(keep);
  if (!found.size && r.name?.includes(" ")) (await search("contacts", [{ propertyName: "lastname", operator: "EQ", value: r.name.split(" ").slice(1).join(" ") }], PERSON)).forEach(keep);
  return [...found.values()];
}
async function companyFor(r, known) {
  if (known) { const c = await read("contacts", known.id, { links: ["companies"] }), id = linked(c, "companies")[0]; if (id) return id; }
  const domain = domainOf(r.email), props = ["name", "domain"];
  if (domain) { const hit = (await search("companies", [{ propertyName: "domain", operator: "EQ", value: domain }], props))[0]; if (hit) return hit.id; }
  if (!r.company) return null;
  const hit = (await search("companies", [{ propertyName: "name", operator: "CONTAINS_TOKEN", value: r.company.split(/\s+/)[0] }], props)).find((c) => sameCompany(c.properties.name, r.company));
  if (hit) return hit.id;
  const made = await create("companies", { name: r.company, ...(domain ? { domain } : {}), ...(r.town ? { city: r.town } : {}) });
  await waitUntilFound("companies", made.id); return made.id;
}
async function contactFor(r, match, companyId) {
  if (match.person) {
    if (!match.sure) return null; // a person decides, nothing is linked or created
    // Fill what is empty, never change what is there.
    const add = {}; if (r.phone && !match.person.phone) add.phone = r.phone; if (Object.keys(add).length) await update("contacts", match.person.id, add);
    return match.person.id;
  }
  if (!r.email) return null;
  const [firstname, ...last] = (r.name || "").split(/\s+/);
  try {
    const c = await create("contacts", { email: r.email, ...(firstname ? { firstname } : {}), ...(last.length ? { lastname: last.join(" ") } : {}), ...(r.phone ? { phone: r.phone } : {}), ...(r.company ? { company: r.company } : {}), ...(r.town ? { city: r.town } : {}), hs_legal_basis: LEGAL_BASIS }, companyId ? [link("contacts", "companies", companyId)] : []);
    await waitUntilFound("contacts", c.id); return c.id;
  } catch (e) {
    if (e.status === 400 && /INVALID_EMAIL/.test(e.message)) return "bad email"; // a typing mistake of the customer
    if (e.status !== 409 && !/already has that value/.test(e.message)) throw e; // the second answer comes when two runs collide at the same instant
    return (await read("contacts", r.email, { by: "email" })).id; } // somebody else added this person a moment ago
}
const due = (level) => new Date(Date.now() + { High: 4, Medium: 24, Low: 48 }[level || "High"] * 3600000).toISOString();
const noteText = (x, text) => {
  const lines = [`<b>What they want</b><br>${html(x.read?.summary || "Could not be read")}`];
  if (x.read?.questions.length) lines.push(`<b>They ask</b><br>${x.read.questions.map(html).join("<br>")}`);
  if (x.points) lines.push(`<b>${x.points.total} points, ${x.points.level}</b><br>${x.points.rows.map((p) => `${p.n} of ${p.of}: ${html(p.why)}`).join("<br>")}`);
  if (x.route.why) lines.push(`<b>Why a person has to look</b><br>${html(x.route.why)}${x.match?.person && !x.match.sure && x.match.person.url ? `<br><a href="${x.match.person.url}">Open ${html(x.match.person.name)}</a>` : ""}`);
  if (x.removed.length) lines.push(`<b>Removed, not written in the message</b><br>${x.removed.map(html).join("<br>")}`);
  return lines.concat(`<b>The message</b><br>${html(text)}`).join("<br><br>");
};

const dealName = (r, known) => { const from = r.company || known?.company || r.name || r.email; return `${SERVICES[r.service] || "Enquiry"}${from ? `, ${from}` : " without a name"}`; };

// "stopAfter" is only for the test that breaks off halfway.
export async function file(ai, text, { today = new Date().toISOString().slice(0, 10), stopAfter } = {}) {
  const id = enquiryId(text), who = (r) => r?.name || r?.email || r?.company || "somebody without a name";
  const task = (subject, body, links, level) => create("tasks", { hs_timestamp: due(level), hs_task_subject: subject, hs_task_body: body, hs_task_status: "NOT_STARTED", hs_task_type: "TODO", hs_task_priority: level === "Low" ? "LOW" : level === "Medium" ? "MEDIUM" : "HIGH", ...(OWNER ? { hubspot_owner_id: OWNER } : {}) }, links);
  const old = await read("deals", id, { by: "enquiry_id", properties: ["dealname"], links: ["notes", "tasks", "contacts"] });
  if (old && linked(old, "notes").length && linked(old, "tasks").length) return { id, result: "already filed", deal: old.id };
  if (!old && (await search("tasks", [{ propertyName: "hs_task_body", operator: "CONTAINS_TOKEN", value: id }])).length) return { id, result: "already filed as a task" };

  const x = await handle(ai, text, { contacts: lookUp, today });
  if (x.route.to === "none") return { id, result: "set aside", why: x.route.why, x };
  // Something about an order, an invoice or a quote is work for a person, but it is not a new deal.
  if (x.read && x.read.kind !== "new_work") {
    const known = x.match.sure ? x.match.person : null;
    const t = await task(`Answer ${known?.name || who(x.read)}: ${x.route.why}`.slice(0, 200), `${noteText(x, text)}<br><br>${id}`, known ? [link("tasks", "contacts", known.id)] : [], "High");
    await waitUntilFound("tasks", t.id); return { id, result: "task for a person", why: x.route.why, task: t.id, x };
  }
  const r = x.read || {}, unsure = x.match?.person && !x.match.sure;
  let deal = old?.id, contact = old && linked(old, "contacts")[0];
  if (!deal) {
    const companyId = x.read && !unsure ? await companyFor(r, x.match.sure ? x.match.person : null) : null;
    contact = x.read ? await contactFor(r, x.match, companyId) : null;
    if (contact === "bad email") { contact = null; x.route = { to: "person", why: [`HubSpot does not accept the address ${r.email}, probably a typing mistake`, x.route.why].filter(Boolean).join(". ") }; }
    if (stopAfter === "contact") throw new Error("stopped after the contact");
    const links = [...(contact ? [link("deals", "contacts", contact)] : []), ...(companyId ? [link("deals", "companies", companyId)] : [])];
    try {
      deal = (await create("deals", { dealname: dealName(r, x.match?.person), pipeline: "default", dealstage: stage(x.route.to), enquiry_id: id, ...(r.budget ? { amount: String(r.budget) } : {}), ...(x.points ? { lead_points: String(x.points.total), lead_level: x.points.level, hs_priority: x.points.level.toLowerCase(), lead_reasons: x.points.rows.map((p) => `${p.n} of ${p.of}: ${p.why}`).join("\n") } : {}), person_reason: x.route.why, reply_draft: x.draft?.reply || "" }, links)).id;
    } catch (e) { if (!/already has that value/.test(e.message)) throw e; return { id, result: "already filed" }; } // two runs at the same moment
    if (stopAfter === "deal") throw new Error("stopped after the deal");
  }
  if (!old || !linked(old, "notes").length) await create("notes", { hs_timestamp: new Date().toISOString(), hs_note_body: noteText(x, text) }, [link("notes", "deals", deal), ...(contact ? [link("notes", "contacts", contact)] : [])]);
  if (!old || !linked(old, "tasks").length) await task(x.route.to === "check" ? `Check the reply to ${who(r)}` : `Look at this first: ${who(r)}`, html(x.route.why || "Edit the reply in the deal if needed, then move the card to Reply approved."), [link("tasks", "deals", deal), ...(contact ? [link("tasks", "contacts", contact)] : [])], x.points?.level);
  return { id, result: old ? "finished what was missing" : "filed", to: x.route.to, why: x.route.why, deal, contact, x };
}
