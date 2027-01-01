// Reads the 30 messages once and writes eval/results.md, eval/replies.md and the files the page shows. Needs CF_ACCOUNT and CF_TOKEN.
import { readFileSync, writeFileSync } from "node:fs";
import { MESSAGES, NEW_MESSAGES, TODAY } from "./messages.mjs";
import { handle, MODEL } from "../functions/_lib/leads/core.js";
import { norm, digits } from "../functions/_lib/leads/rules.js";
import { restAi } from "../scripts/rest-ai.mjs";
const contacts = JSON.parse(readFileSync(new URL("../public/contacts.json", import.meta.url), "utf8"));
const ai = restAi(), EVERY = [...MESSAGES, ...NEW_MESSAGES], only = process.argv.slice(2), list = only.length ? EVERY.filter((m) => only.includes(m.id)) : EVERY, rows = [];
let next = 0, units = 0;
const same = (f, got, want) => f === "phone" ? digits(got) === digits(want) : f === "name" && want && got ? norm(got).includes(norm(want)) : typeof want === "number" ? got === want : norm(got) === norm(want);
await Promise.all(Array.from({ length: 10 }, async () => {
  while (next < list.length) {
    const i = next++, m = list[i], r = await handle(ai, m.text, { contacts, today: TODAY });
    units += r.units;
    const wrong = Object.keys(m.want).filter((f) => !same(f, r.read?.[f] ?? null, m.want[f])).map((f) => `${f}: ${r.read?.[f] ?? "nothing"} instead of ${m.want[f] ?? "nothing"}`);
    rows[i] = { m, r, wrong, fields: Object.keys(m.want).length, to: r.route.to === m.to, level: !m.level || r.points?.level === m.level, match: (r.match?.person?.name ?? null) === (m.match ?? null) || r.route.to === "none" };
  }
}));
const miss = (x) => x.wrong.length || !x.to || !x.level || !x.match;
const score = (rows) => { const count = (f) => rows.filter(f).length, drafts = rows.filter((x) => x.r.draft), leveled = rows.filter((x) => x.m.level), fields = rows.reduce((n, x) => n + x.fields, 0);
  return { messages: rows.length, fields, right: fields - rows.reduce((n, x) => n + x.wrong.length, 0), routed: count((x) => x.to), slipped: count((x) => x.m.to !== "check" && x.r.route.to === "check"), matched: count((x) => x.match), leveled: leveled.length, level: leveled.filter((x) => x.level).length, drafts: drafts.length, first: drafts.filter((x) => x.r.draft.by === "AI" && !x.r.draft.refused.length).length, second: drafts.filter((x) => x.r.draft.by === "AI" && x.r.draft.refused.length).length, standard: drafts.filter((x) => x.r.draft.by !== "AI").length }; };
const fresh = (x) => x.m.id.startsWith("N"), a = score(rows.filter((x) => !fresh(x))), b = score(rows.filter(fresh)), drafts = rows.filter((x) => x.r.draft);
const sum = { date: new Date().toISOString().slice(0, 10), first: a, fresh: b, unitsEach: Math.round(units / rows.length), misses: rows.filter(miss).map((x) => ({ id: x.m.id, subject: x.m.subject, what: [...x.wrong, ...(x.to ? [] : [`went to "${x.r.route.to}" instead of "${x.m.to}"`]), ...(x.level ? [] : [`points ${x.r.points?.level ?? "none"} instead of ${x.m.level}`]), ...(x.match ? [] : ["wrong person matched"])] })) };
const row = (name, f) => `| ${name} | ${f(a)} | ${f(b)} |`;
const cell = (s) => String(s).replace(/\|/g, "/").replace(/\n/g, " ");
const md = `# Test results

Run on ${sum.date} with \`${MODEL}\`. Each message was read once.

| Measure | First 30 messages | 10 new messages |
|---|---|---|
${row("Facts read correctly", (x) => `${x.right} of ${x.fields}`)}
${row("Sent the right way (reply waits for approval, person first, or set aside)", (x) => `${x.routed} of ${x.messages}`)}
${row("Needed a person but did not get one", (x) => x.slipped)}
${row("Known customers found, nobody matched by mistake", (x) => `${x.matched} of ${x.messages}`)}
${row("High, Medium or Low as expected", (x) => `${x.level} of ${x.leveled}`)}
${row("Drafts fine at once / on the second try / replaced by the standard text", (x) => `${x.first} / ${x.second} / ${x.standard}`)}

The instructions for the AI were improved after a first run on the 30 messages: that run took an accepted quote for a new enquiry and a repair for something else. The 10 new messages were written after that. Writing them showed two gaps in the fixed rules (amounts like "1 200 $", and unclear messages now go to a person), which were closed before the AI read them. Trying the finished page then changed the rules for drafts: no talk about neon or yard signs when nobody asked, no "we do not do that" when our facts do not say so (one draft made up that we do not handle permits), and "the office will answer your question about the discount" is allowed. The numbers here are from after those changes.

The messages were written for this project. This shows how it behaves on them, not how it will do on a real inbox. All drafts are in [replies.md](replies.md).

| | Message | Expected | Got | Points | Different from expected |
|---|---|---|---|---|---|
${rows.map((x) => `| ${miss(x) ? "**miss**" : "ok"} | ${x.m.id} ${cell(x.m.subject)} | ${x.m.to} | ${x.r.route.to}${x.r.route.why ? ": " + cell(x.r.route.why) : ""} | ${x.r.points ? x.r.points.total + " " + x.r.points.level : ""} | ${cell([...x.wrong, ...(x.level ? [] : [`expected ${x.m.level}`])].join("; "))} |`).join("\n")}
`;
const replies = "# Every draft from the test run, unedited\n\n" + drafts.map((x) => `## ${x.m.id} ${x.m.subject}\n${x.r.draft.by === "AI" ? "Written by AI" : "Standard text"}${x.r.draft.refused.length ? `, after ${x.r.draft.refused.length} refused: ${x.r.draft.refused.map((r) => r.join(", ")).join(" / ")}` : ""}\n\n> ${x.r.draft.reply.replace(/\n/g, "\n> ")}\n`).join("\n");
if (!only.length) {
  writeFileSync("eval/results.md", md); writeFileSync("eval/replies.md", replies); writeFileSync("public/score.json", JSON.stringify(sum));
  writeFileSync("public/samples.json", JSON.stringify(rows.slice(0, 10).map((x) => ({ id: x.m.id, subject: x.m.subject, text: x.m.text, read: x.r.read, removed: x.r.removed, draft: x.r.draft && { reply: x.r.draft.reply, by: x.r.draft.by, refused: x.r.draft.refused } }))));
}
console.log(JSON.stringify(sum, null, 1), "\nAI units:", Math.round(units)); if (process.env.SHOW) console.log(replies);
