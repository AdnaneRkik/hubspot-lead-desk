// Tries the difficult cases in a real HubSpot account and removes its own records afterwards. The AI is replaced by fixed answers, so only the HubSpot part is tested.
// Usage: node hubspot/try.mjs
import { api, link, linked, create, read, search, update, wait, waitUntilFound } from "./client.mjs";
import { file, enquiryId } from "./desk.mjs";
import { sendApproved } from "./send.mjs";
import { stage } from "./config.mjs";
const run = Date.now().toString(36), made = { deals: new Set(), contacts: new Set(), companies: new Set(), tasks: new Set(), notes: new Set() };
let bad = 0; const check = (what, ok, more = "") => { console.log(`${ok ? "ok  " : "FAIL"}  ${what}${ok ? "" : ` ${more}`}`); if (!ok) bad++; };
const answer = { kind: "new_work", name: "Test Person", email: `one.${run}@testco${run}.example.com`, phone: null, company: `Testco ${run}`, service: "window", town: "Dunmere", budget: null, deadline: null, language: "en", summary: "They want lettering on a window.", questions: [] };
const draft = "We make window graphics and the site visit is free. For the written quote, could you send us a few photos and measurements of the window?";
const ai = (over = {}) => { let n = 0; return { run: async () => ({ response: n++ ? draft : JSON.stringify({ ...answer, ...over }) }) }; };
const text = (over = {}) => { const a = { ...answer, ...over }; return `[${over.tag || ""}] Lettering in Dunmere please. ${a.name} ${a.company} ${a.email || ""} ${a.phone || ""}`; };
const go = async (over = {}, opt) => { const r = await file(ai(over), text(over), opt); if (r.task) made.tasks.add(r.task); return r; };
const deal = (id) => read("deals", id, { by: "enquiry_id", properties: ["dealname", "dealstage", "reply_draft", "reply_sent_at", "person_reason"], links: ["contacts", "companies", "notes", "tasks"] });
const sizes = (d) => ["contacts", "companies", "notes", "tasks"].map((t) => linked(d, t).length).join();
async function collect() { for (const d of await search("deals", [{ propertyName: "dealname", operator: "CONTAINS_TOKEN", value: run }])) { const x = await read("deals", d.id, { links: ["contacts", "companies", "notes", "tasks"] }); made.deals.add(d.id); for (const t of ["contacts", "companies", "notes", "tasks"]) linked(x, t).forEach((i) => made[t].add(i)); } for (const c of await search("contacts", [{ propertyName: "email", operator: "CONTAINS_TOKEN", value: `*testco${run}*` }])) made.contacts.add(c.id); for (const c of await search("companies", [{ propertyName: "name", operator: "CONTAINS_TOKEN", value: run }])) made.companies.add(c.id); }
try {
  const a = { tag: "a", phone: "(555) 010-9931" }, first = await go(a), d = await deal(first.id);
  check("a new enquiry makes one contact, company, note and task", first.result === "filed" && sizes(d) === "1,1,1,1", sizes(d)); check("the reply waits for approval", d.properties.dealstage === stage("check"));
  check("the same message again changes nothing", (await go(a)).result === "already filed" && sizes(await deal(first.id)) === "1,1,1,1");
  const b = { tag: "b", email: `two.${run}@other.example.com`, phone: "555 010 9931" }, second = await go(b);
  check("same phone, other address, a moment later: a person decides", second.to === "person" && /same phone/.test(second.why) && !second.contact, JSON.stringify(second.why));
  const again = await go({ tag: "again", email: answer.email.toUpperCase() });
  check("a second enquiry of the same person uses the same contact", again.contact === first.contact, `${again.contact} ${first.contact}`);

  // These do not depend on each other, so they run side by side.
  await Promise.all([...["contact", "deal"].map(async (stopAfter) => {
    const o = { tag: `stop-${stopAfter}`, email: `${stopAfter}.${run}@testco${run}.example.com`, name: `Stop ${stopAfter}` }; let broke = ""; try { await go(o, { stopAfter }); } catch (e) { broke = e.message; }
    const r = await go(o), x = await deal(r.id); check(`stopped after the ${stopAfter}, run again: complete and nothing double`, /stopped/.test(broke) && sizes(x) === "1,1,1,1" && (await search("contacts", [{ propertyName: "email", operator: "EQ", value: o.email }])).length === 1, sizes(x));
  }), (async () => {
    const o = { tag: "race", email: `race.${run}@testco${run}.example.com`, name: "Race Test" }, both = await Promise.all([go(o), go(o)].map((p) => p.catch((e) => ({ result: "error " + e.message }))));
    await wait(6000); const raced = await search("deals", [{ propertyName: "enquiry_id", operator: "EQ", value: enquiryId(text(o)) }]); check("two runs at the same moment make one deal", raced.length === 1 && both.every((x) => !/^error/.test(x.result)), both.map((x) => x.result).join(" / "));
  })(), (async () => {
    const typo = await go({ tag: "typo", email: `x.${run}@testco.exampl`, name: "Typo Test", company: `Typo ${run}` }); check("a mistyped address goes to a person", typo.to === "person" && /does not accept/.test(typo.why), typo.why);
  })(), (async () => {
    const complaint = { tag: "complaint", kind: "existing" }, c1 = await go(complaint); check("a complaint makes a task and no deal", c1.result === "task for a person" && !(await deal(c1.id))); check("the same complaint again makes no second task", (await go(complaint)).result === "already filed as a task");
  })()]);

  // Approval
  const sent = [], mail = async (m) => { sent.push(m); }, mine = (l) => l.filter((x) => x.deal.includes(run) || x.deal.includes("Testco"));
  const approve = async (id, more = {}) => { await update("deals", id, { dealstage: stage("approved"), ...more }); for (let i = 0; i < 20; i++) { if ((await search("deals", [{ propertyName: "dealstage", operator: "EQ", value: stage("approved") }, { propertyName: "hs_object_id", operator: "EQ", value: id }])).length) return; await wait(800); } };
  check("nothing goes out before approval", (await sendApproved(mail)).length === 0 && !sent.length);
  await approve(first.deal, { reply_draft: "Hi, I changed this text by hand.\n\nJo" }); const s1 = await sendApproved(mail), after = await deal(first.id);
  check("the edited text is sent, once, to the right address", sent.length === 1 && sent[0].text.startsWith("Hi, I changed") && sent[0].to === answer.email, JSON.stringify(s1));
  check("the card moves on and the task is done", after.properties.dealstage === stage("sent") && (await read("tasks", linked(after, "tasks")[0], { properties: ["hs_task_status"] })).properties.hs_task_status === "COMPLETED");
  await sendApproved(mail); check("the next run sends nothing", sent.length === 1);
  await approve(again.deal); const f = await sendApproved(async () => { throw Object.assign(new Error("mailbox full"), { refused: true }); }), fd = await deal(again.id); check("mail service fails: back to a person, marked as not sent", /mailbox full/.test(f[0]?.why) && fd.properties.dealstage === stage("person") && !fd.properties.reply_sent_at, JSON.stringify(f));
  await approve(again.deal, { reply_sent_at: new Date().toISOString() }); const h = await sendApproved(mail); check("a run that died while sending is not repeated blindly", sent.length === 1 && /stopped while sending/.test(h[0]?.why), JSON.stringify(h));
  await approve(second.deal); const n = await sendApproved(mail); check("no contact on the deal: nothing is sent", sent.length === 1 && /no contact/.test(n[0]?.why), JSON.stringify(n));
} catch (e) { check("the test ran to the end", false, e.stack); }
await wait(6000); await collect();
for (const [type, ids] of Object.entries(made)) for (const id of ids) await api("DELETE", `/crm/objects/2026-09/${type}/${id}`).catch((e) => console.log("could not remove", type, id, e.message));
console.log(`\n${bad ? `${bad} failed` : "All good"}. Test records removed: ${Object.values(made).reduce((s, x) => s + x.size, 0)}`); process.exitCode = bad ? 1 : 0;
