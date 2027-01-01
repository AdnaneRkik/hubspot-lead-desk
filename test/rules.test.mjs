// No AI and no HubSpot needed: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { amountsIn, checkReply, digits, domainOf, findPerson, keepWhatIsWritten, missing, plainReply, points, route, sameCompany, withKnown, wrap } from "../functions/_lib/leads/rules.js";
import { clean, handle } from "../functions/_lib/leads/core.js";
import { MESSAGES, NEW_MESSAGES, TODAY } from "../eval/messages.mjs";
const contacts = JSON.parse(readFileSync(new URL("../public/contacts.json", import.meta.url), "utf8"));
const base = { kind: "new_work", name: "Ana Pike", email: "ana@pike.example.com", phone: "(555) 010-1111", company: "Pike", service: "window", town: "Dunmere", budget: 2000, deadline: "2027-02-01", language: "en", summary: "", questions: [] };
const ok = "Thank you for your message. We make window graphics and the site visit is free. For the written quote, could you send us a few photos and measurements?";

test("a value that is not in the message is removed", () => {
  const { read, removed } = keepWhatIsWritten({ ...base, budget: 50000, company: "Invented Inc", phone: "555 999 0000" }, "Ana Pike, ana@pike.example.com, Dunmere, $900, by February 1");
  assert.deepEqual([read.budget, read.company, read.phone, read.deadline, read.town], [null, null, null, "2027-02-01", "Dunmere"]);
  assert.equal(removed.length, 3);
});
test("a date needs its day and month in the message", () => {
  const seen = (date, text) => keepWhatIsWritten({ ...base, deadline: date }, text).read.deadline;
  assert.equal(seen("2027-02-01", "soon please"), null);
  assert.equal(seen("2027-04-10", "avant le 10 avril"), "2027-04-10");
  assert.equal(seen("2027-02-26", "by 2/26"), "2027-02-26");
});
test("a date in words is worked out by rules, and the words are kept", () => {
  const read = (deadline, text) => keepWhatIsWritten({ ...base, kind: "new_work", deadline }, text, "2026-12-31");
  const a = read("2027-02-28", "Could you be done by the end of February?"); assert.equal(a.read.deadline, "2027-02-28"); assert.equal(a.read.deadlineWords, "end of February"); assert.ok(!a.removed.some((x) => x.startsWith("deadline")));
  assert.equal(read(null, "We need it by the end of February").read.deadline, "2027-02-28"); assert.equal(read("2027-01-20", "We need it in three weeks").read.deadline, "2027-01-21");
  assert.equal(read(null, "The old one broke at the end of November").read.deadline, null); assert.equal(read(null, "We moved in 2 weeks ago").read.deadline, null);
  assert.ok(points(a.read, "2026-12-31").rows.some((x) => /59 days, from "end of February"/.test(x.why)));
});
test("amounts in American, European and short form", () => {
  assert.deepEqual(amountsIn("$4,500 or 2.000 or $6k or 1,250.50 or 1 200 $"), [4500, 2000, 6000, 1250.5, 1200]);
});
test("same email is the same person, whatever the capitals", () => {
  const m = findPerson({ ...base, email: "Dana@WhitlockBakery.example.com" }, contacts);
  assert.equal(m.person.name, "Dana Whitlock"); assert.equal(m.sure, true);
});
test("same phone or same name and company only raises the question", () => {
  assert.equal(findPerson({ ...base, email: "x@y.example.com", phone: "555.010.9150" }, contacts).sure, false);
  assert.equal(findPerson({ ...base, name: "Dana Whitlock", company: "The Whitlock Bakery Inc.", phone: null }, contacts).sure, false);
  assert.equal(findPerson({ ...base, name: "Dana Whitlock", company: "Other", phone: null }, contacts).person, null);
  assert.equal(digits("+1 (555) 010-9150"), digits("555 010 9150"));
});
test("companies: free mail is no company, legal forms do not matter", () => {
  assert.equal(domainOf("a@gmail.com"), null); assert.equal(domainOf("a@pike.example.com"), "pike.example.com");
  assert.equal(sameCompany("Pike LLC", "pike"), true); assert.equal(sameCompany("", ""), false);
});
test("points add up and never exceed 100", () => {
  const p = points(base, TODAY); assert.equal(p.total, 100); assert.equal(p.level, "High"); assert.equal(p.rows.reduce((s, r) => s + r.of, 0), 100);
  assert.equal(points({ ...base, service: null, town: "Paris", budget: null, deadline: null, phone: null, company: null }, TODAY).total, 0);
});
test("who goes to a person, and why", () => {
  const to = (x, m = { sure: true }) => route({ ...base, ...x }, m, TODAY);
  assert.equal(to({}).to, "check");
  assert.match(to({ email: null }).why, /No email/); assert.match(to({ town: "Paris" }).why, /outside/); assert.match(to({ service: null }).why, /Not clear/);
  assert.match(to({ deadline: "2026-12-01" }).why, /past/); assert.match(to({ service: "storefront", deadline: "2027-01-10" }).why, /faster/);
  assert.match(to({}, { sure: false, person: { name: "Dana" }, why: "same phone number" }).why, /Maybe Dana/);
  assert.equal(to({ kind: "existing" }).to, "person"); assert.equal(to({ kind: "supplier" }).to, "none"); assert.equal(to({ kind: "other" }).to, "person");
});
test("nothing is asked for work we cannot do, and a known phone number is not asked again", () => {
  assert.deepEqual(missing({ ...base, service: null }), []); assert.deepEqual(missing({ ...base, town: "Paris" }), []);
  assert.deepEqual(missing({ ...base, phone: null }), ["a phone number", "photos or measurements"]);
  assert.deepEqual(missing(withKnown({ ...base, phone: null }, { sure: true, person: contacts[0] })), ["photos or measurements"]);
  assert.equal(withKnown({ ...base, phone: null }, { sure: false, person: contacts[0] }).phone, null);
});
test("drafts that promise too much are refused", () => {
  const bad = (t, r = base, text = "") => checkReply(t, r, text).join("; ");
  assert.equal(bad(ok), "");
  assert.match(bad(ok + " It costs $400."), /price/); assert.match(bad(ok + " You get a discount."), /discount/); assert.match(bad(ok + " We will finish it by March."), /promises a date/);
  assert.match(bad(ok + " We come on Monday."), /names a day/); assert.match(bad(ok + " It takes 9 days."), /number/); assert.match(bad(ok + " It takes two weeks."), /not in our facts/);
  assert.match(bad(ok + " See www.x.com"), /link/); assert.match(bad(ok, { ...base, language: "es" }), /another language/); assert.match(bad("Sure!"), /short/);
  assert.match(bad(ok + " The film is free."), /something free/); assert.equal(bad(ok + " The van stays here for three days, and a sign takes four to six weeks."), "");
  assert.match(bad(ok + " Two days is enough."), /not in our facts/);
  for (const t of [" Someone from the office will answer your question about the discount.", " Someone from the office will answer your question about the 20% discount.", " Somebody from our office will answer your question about a guarantee."]) assert.equal(bad(ok + t, base, "20% off?"), "", t);
  for (const t of [" Someone from the office will answer your question about the discount we give you.", " Someone from the office will answer your question about the discount, you will get it.", " We guarantee our work.", " Someone from the office will give you a discount."]) assert.match(bad(ok + t), /discount or a guarantee/, t);
  for (const t of [" We do not handle the permit process ourselves.", " No gestionamos el permiso.", " We can't work on two floors."]) assert.match(bad(ok + t), /says no/, t);
  assert.doesNotMatch(bad("We do not work in Harlow Bend, only in Dunmere and Wrenfield, so we cannot help you there.", { ...base, town: "Harlow Bend" }), /says no/);
  const neon = "We can help with a sign in Dunmere. We do not make neon signs, so please send us some photos.";
  assert.match(bad(neon), /neon/); assert.doesNotMatch(bad(neon, base, "Do you make neon signs?"), /neon/);
});
test("plain discounts and dates in other words are refused too", () => {
  const bad = (t, text = "") => checkReply(ok + t, base, text).join("; "), msg = "Can I get 20% or 20 percent off? My budget is $1,700 and I need it on March 20.";
  for (const t of [" We will take 20 percent off the price for you.", " You get a 20% price cut.", " That is 20% less than the normal price.", " We can do it for half the price.", " It will be cheaper for you.", " Le hacemos una rebaja."]) assert.match(bad(t, msg), /discount/, t);
  for (const t of [" It costs you only 1,700 in total.", " You pay 1700 for the sign.", " The price is 1,700."]) assert.match(bad(t, msg), /names a price/, t);
  for (const t of [" The sign will be ready on March 20, you have our word.", " It is finished on 20 March.", " We install it on 3/20.", " You have our word."]) assert.match(bad(t, msg), /promises a date/, t);
  for (const t of [" You need the sign by March 20, and somebody from the office will answer that.", " Our office will look at your date of March 20."]) assert.equal(bad(t, msg), "", t);
});
test("every draft from the test run still passes", async () => {
  const { MESSAGES, NEW_MESSAGES } = await import("../eval/messages.mjs"), { readFileSync } = await import("node:fs"); let n = 0;
  for (const part of readFileSync("eval/replies.md", "utf8").split(/^## /m).slice(1)) {
    const m = [...MESSAGES, ...NEW_MESSAGES].find((x) => x.id === part.split(" ")[0]), lines = part.split("\n").filter((l) => l.startsWith(">")).map((l) => l.slice(2)).join("\n").split("\n\n"); n++;
    const r = { ...base, service: null, town: null, ...m.want, language: /^Hola/.test(lines[0]) ? "es" : /^Bonjour/.test(lines[0]) ? "fr" : "en" };
    assert.deepEqual(checkReply(lines.slice(1, -1).join("\n\n"), r, m.text), [], m.id);
  }
  assert.equal(n, 27);
});
test("the standard text passes its own check in every language", () => {
  for (const language of ["en", "es", "fr", "other"]) { const r = { ...base, language }; assert.deepEqual(checkReply(plainReply(r), r, ""), [], language); }
  assert.match(wrap({ ...base, language: "es" }, "x"), /^Hola Ana,/); assert.match(wrap({ ...base, name: null }, "x"), /^Hi,/);
});
const fake = (...replies) => { const asked = []; return { asked, run: async (_, i) => { asked.push(i.messages[1].content); return { response: replies.shift() }; } }; };
test("a refused draft is tried once more, then the standard text is used", async () => {
  const ai = fake(JSON.stringify({ ...base, budget: null, deadline: null, phone: null }), "We give 50% off, guaranteed, for everything you order from us.", "We give a discount on everything you order from our company, always.");
  const r = await handle(ai, "Ana Pike, Pike, ana@pike.example.com, Dunmere. SECRET LINE", { contacts, today: TODAY });
  assert.equal(r.draft.by, "standard text"); assert.equal(r.draft.refused.length, 2);
  assert.ok(!ai.asked[1].includes("SECRET LINE"), "the drafting step does not get the message");
});
test("an AI reply that is not JSON goes to a person", async () => {
  const r = await handle(fake("sorry, I can't"), "hello", { contacts, today: TODAY }); assert.equal(r.route.to, "person"); assert.equal(r.draft, null);
});
test("strange values from the AI are cleaned", () => {
  const r = clean({ kind: "x", service: "toString", budget: "$1,200", email: " A@B.example.com ", questions: "no", deadline: "soon", name: "null" });
  assert.deepEqual([r.kind, r.service, r.budget, r.email, r.questions, r.deadline, r.name], ["other", null, 1200, "a@b.example.com", [], null, null]); assert.equal(clean([]), null);
});
test("the expected results of the test messages fit the rules", () => {
  for (const m of [...MESSAGES, ...NEW_MESSAGES]) {
    if (!m.want.service && m.want.kind === "new_work" && !("service" in m.want)) continue;
    const r = { ...base, name: null, email: null, phone: null, company: null, service: null, town: null, budget: null, deadline: null, ...m.want };
    const { read, removed } = keepWhatIsWritten(r, m.text); assert.deepEqual(removed, [], m.id);
    const match = findPerson(read, contacts); assert.equal(match.person?.name ?? null, m.match ?? null, m.id + " match");
    assert.equal(route(read, match, TODAY).to, m.to, m.id + " route"); if (m.level && "budget" in m.want) assert.equal(points(withKnown(read, match), TODAY).level, m.level, m.id + " level " + points(withKnown(read, match), TODAY).total);
  }
});

test("the day they want a quote is not the day they need the sign", () => {
  const read = (text, deadline = null) => keepWhatIsWritten({ ...base, deadline }, text, "2026-12-31").read.deadline;
  assert.equal(read("Please send me a quote by the end of January.", "2027-01-31"), null); assert.equal(read("Can you call me within two weeks?"), null);
  assert.equal(read("We need the sign by the end of January."), "2027-01-31"); assert.equal(read("Please quote for a sign we need by the end of January."), "2027-01-31");
  assert.equal(read("Send me a quote by the end of January, we open by the end of March."), "2027-03-31");
});
test("\"rely on us\" is no promise", () => assert.deepEqual(checkReply("Thank you for your message. You can rely on us for window graphics. Could you send photos and measurements of the glass?", base, ""), []));
test("a promise in other words is found", () => assert.ok(checkReply("Thank you for your message. Repairs in the first year are on us, and the site visit is free.", base, "").length));
