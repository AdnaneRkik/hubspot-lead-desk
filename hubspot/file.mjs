// Reads the text files in a folder and files each one. Usage: node hubspot/file.mjs inbox
import { readdirSync, readFileSync } from "node:fs";
import { file } from "./desk.mjs";
import { restAi } from "../scripts/rest-ai.mjs";
const folder = process.argv[2] || "inbox", ai = restAi(), today = process.env.TODAY;
// One after the other on purpose: the second message of the same person has to find the first one.
for (const f of readdirSync(folder).filter((n) => n.endsWith(".txt")).sort()) {
  try { const r = await file(ai, readFileSync(`${folder}/${f}`, "utf8"), { today }); console.log(`${f}: ${r.result}${r.to ? ` (${r.to === "check" ? "reply waits for approval" : "person first"})` : ""}${r.x?.points ? `, ${r.x.points.total} points ${r.x.points.level}` : ""}${r.why ? `, ${r.why}` : ""}`); }
  catch (e) { console.log(`${f}: FAILED, ${e.message}. Run it again, it continues where it stopped.`); process.exitCode = 1; }
}
