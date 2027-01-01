// Sends the replies that a person approved by moving the card to "Reply approved". Run it every few minutes.
// No mailbox is connected here: "mail" writes the message to the outbox folder. Put your own mail service there.
import { closeSync, mkdirSync, openSync, rmSync, writeFileSync } from "node:fs";
import { create, link, linked, read, search, update } from "./client.mjs";
import { stage } from "./config.mjs";
export const outbox = async ({ to, subject, text, id }) => { mkdirSync("outbox", { recursive: true }); writeFileSync(`outbox/${id}.txt`, `To: ${to}\nSubject: ${subject}\n\n${text}\n`); };
const html = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>");

// One run at a time: a second run that starts while the first is still sending stops here. After a crash the file stays,
// so a person looks at the sent mail before anything goes out again.
export async function sendApproved(mail = outbox, lock = "outbox/.sending") {
  mkdirSync("outbox", { recursive: true });
  let file; try { file = openSync(lock, "wx"); } catch { return [{ deal: "All", result: "not started", why: `another run is still sending. If not, check the sent mail and delete ${lock}` }]; }
  try { return await sendAll(mail); } finally { closeSync(file); rmSync(lock); }
}
async function sendAll(mail) {
  const done = [];
  for (const { id } of await search("deals", [{ propertyName: "dealstage", operator: "EQ", value: stage("approved") }])) {
    // Search can be a few seconds old, so the deal itself is read again before anything is sent.
    const d = await read("deals", id, { properties: ["dealname", "dealstage", "enquiry_id", "reply_draft", "reply_sent_at"], links: ["contacts", "tasks"] }), p = d?.properties;
    if (p?.dealstage !== stage("approved")) continue;
    const contact = linked(d, "contacts")[0], to = contact && (await read("contacts", contact, { properties: ["email"] })).properties.email;
    const back = async (why) => { await update("deals", id, { dealstage: stage("person"), person_reason: why }); done.push({ deal: p.dealname, result: "back to a person", why }); };
    if (p.reply_sent_at) { await back("The last run stopped while sending. Check the sent mail first, then empty \"Reply sent at\" and approve again"); continue; }
    if (!to) { await back("There is no contact with an email address on this deal"); continue; }
    if (!p.reply_draft?.trim()) { await back("The reply is empty"); continue; }
    // Written down before sending: after a crash the customer gets no reply twice, and a person is asked to look.
    await update("deals", id, { reply_sent_at: new Date().toISOString() });
    try { await mail({ to, subject: "Your message to Pennybrook Signs", text: p.reply_draft, id: p.enquiry_id }); }
    catch (e) {
      // Only a clear no (set e.refused in your mail function) means that nothing went out. After a timeout it may have, so the mark stays.
      if (e.refused) { await update("deals", id, { reply_sent_at: "" }); await back(`The mail service refused it: ${e.message}`); }
      else await back(`Not clear if the mail went out (${e.message}). Check the sent mail first, then empty "Reply sent at" and approve again`);
      continue;
    }
    await update("deals", id, { dealstage: stage("sent"), person_reason: "" });
    await create("notes", { hs_timestamp: new Date().toISOString(), hs_note_body: `<b>Reply sent to ${html(to)}</b><br><br>${html(p.reply_draft)}` }, [link("notes", "deals", id), link("notes", "contacts", contact)]);
    for (const t of linked(d, "tasks")) await update("tasks", t, { hs_task_status: "COMPLETED" });
    done.push({ deal: p.dealname, result: "sent", to });
  }
  return done;
}
if (import.meta.url === `file://${encodeURI(process.argv[1])}`) { const r = await sendApproved(); console.log(r.length ? r.map((x) => `${x.deal}: ${x.result}${x.why ? `, ${x.why}` : ` to ${x.to}`}`).join("\n") : "Nothing approved"); }
