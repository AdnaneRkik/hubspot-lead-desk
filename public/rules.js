// Everything that is decided by fixed rules: what counts as true, who it is, the points, and what a reply may say.
// No AI here. The same file runs in the page, on the server, in the HubSpot scripts and in the tests.
// Pennybrook Signs is an example company. Its towns, customers and numbers are sample data.
export const SERVICES = { storefront: "Storefront sign", window: "Window graphics", vehicle: "Vehicle wrap", event: "Banners and event displays", repair: "Sign repair" };
export const TOWNS = ["Fallow Ridge", "Dunmere", "Castle Orchard", "Wrenfield", "Port Ellery"];
export const FACTS = `Pennybrook Signs makes storefront signs, window graphics, vehicle wraps, and banners and event displays, and repairs signs.
It works in Fallow Ridge, Dunmere, Castle Orchard, Wrenfield and Port Ellery.
A site visit is free. A person from the office arranges the day.
A storefront sign usually takes 4 to 6 weeks after the design is approved, because the town has to give a permit.
For a wrap, a vehicle stays in the workshop for 3 days.
Prices are given in a written quote, after measurements or photos.
It does not make yard signs or neon signs.`;

export const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "");
export const digits = (s) => String(s ?? "").replace(/\D/g, "").replace(/^(00|1(?=\d{10}$))/, "");
const FREE_MAIL = ["gmail", "outlook", "hotmail", "yahoo", "icloud", "proton", "aol", "live", "gmx"];
export function domainOf(email) { const d = String(email || "").split("@")[1]?.toLowerCase(); return d && !FREE_MAIL.includes(d.split(".")[0]) ? d : null; }
export const sameCompany = (a, b) => { const n = (s) => norm(String(s ?? "").replace(/\b(the|inc|llc|ltd|co|company|sl|sarl|gmbh)\b\.?/gi, "")); return !!n(a) && n(a) === n(b); };

const MONTHS = ["jan|ene", "feb|fév|fev", "mar", "apr|abr|avr", "may|mai", "jun|juin", "jul|juil", "aug|ago|août|aout", "sep", "oct", "nov", "dec|dic|déc"];
const dateSeen = (date, text) => {
  const m = /^\d{4}-(\d\d)-(\d\d)$/.exec(date || ""); if (!m) return false;
  const nums = (text.match(/\d+/g) || []).map(Number);
  return nums.includes(Number(m[2])) && (nums.includes(Number(m[1])) || new RegExp("(^|[^a-z])(" + MONTHS[m[1] - 1] + ")", "i").test(text));
};
// "By the end of February", "in three weeks", "mid March": a date without a day. Fixed rules work out the day and keep the customer's words, so nobody has to ask again.
const M_NAMES = "january|february|march|april|may|june|july|august|september|october|november|december".split("|"), COUNT = "one two three four five six seven eight nine ten eleven twelve".split(" ");
const iso = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
// "Send me a quote by the end of January" says when they want an answer, not when they need the sign.
const ANSWER_BY = /\b(quotes?|estimate|proposal|prices?|pricing|reply|answer|respond|call|get back to (?:me|us)|hear (?:back|from you))\b(?:(?!\b(?:need|needed|want|installed?|ready|open|opens|opening|up)\b)[^.!?]){0,25}?\b(?:by|before|until|within|in|at)\b[^.!?,;]*/gi;
export function spokenDate(text, today) {
  const t = String(text).replace(/\s+/g, " ").replace(ANSWER_BY, "$1"), [y, m0, d0] = today.split("-").map(Number), month = `(${M_NAMES.join("|")}|next month|this month|the month)`;
  let m = new RegExp(`\\b(?:by|before|until|for|in|at|around)? ?(?:the )?(end|beginning|start|middle|mid)(?:[- ]of|-)? ?(?:of )?${month}\\b`, "i").exec(t);
  if (m) {
    m = [m[0], ...m.slice(1).map((x) => x.toLowerCase())];
    const named = M_NAMES.indexOf(m[2]), at = named < 0 ? m0 - 1 + (m[2] === "next month" ? 1 : 0) : named, year = named >= 0 && named < m0 - 1 ? y + 1 : y;
    const date = m[1] === "end" ? iso(year, at + 1, 0) : iso(year, at, /^mid/.test(m[1]) ? 15 : 5);
    return { date, firm: /^(by|before|until)\b/i.test(m[0].trim()), words: m[0].trim().replace(/^(by|before|until|for|in|at|around) /i, "").replace(/^the /i, "") };
  }
  m = new RegExp(`\\b(?:in|within)(?: the)?(?: next)? (\\d{1,2}|a|${COUNT.join("|")}) (day|week|month)s?\\b(?! (?:ago|old|warranty))`, "i").exec(t);
  if (m) {
    m = [m[0], ...m.slice(1).map((x) => x.toLowerCase())];
    const n = m[1] === "a" ? 1 : COUNT.includes(m[1]) ? COUNT.indexOf(m[1]) + 1 : Number(m[1]);
    return { date: m[2] === "month" ? iso(y, m0 - 1 + n, d0) : iso(y, m0 - 1, d0 + n * (m[2] === "week" ? 7 : 1)), firm: /^within/i.test(m[0]), words: m[0] };
  }
  return null;
}
export const amountsIn = (text) => (String(text).match(/\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)|\d[\d.,]*\s*k?\b/gi) || []).map((x) => {
  let s = x.replace(/[.,]+$/, ""), k = /k$/i.test(s.trim()); s = s.replace(/[^\d.,]/g, "");
  const dec = /[.,](\d{1,2})$/.exec(s); s = dec ? s.slice(0, dec.index).replace(/[.,]/g, "") + "." + dec[1] : s.replace(/[.,]/g, "");
  return Number(s) * (k ? 1000 : 1);
});

// The AI may only hand over what is written in the message. Everything else is removed and listed.
export function keepWhatIsWritten(read, text, today) {
  const r = { ...read }, removed = [], flat = norm(text);
  const drop = (f) => { removed.push(`${f}: ${r[f]}`); r[f] = null; };
  for (const f of ["name", "company"]) if (r[f] && !flat.includes(norm(r[f]))) drop(f);
  if (r.email && !text.toLowerCase().includes(r.email.toLowerCase())) drop("email");
  if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(r.email)) drop("email");
  if (r.phone && !(digits(r.phone).length >= 7 && String(text).replace(/\D/g, "").includes(digits(r.phone)))) drop("phone");
  if (r.town && !TOWNS.includes(r.town)) r.town = TOWNS.find((t) => norm(t) === norm(r.town)) || r.town;
  if (r.town && !flat.includes(norm(r.town))) drop("town");
  if (r.budget !== null && !amountsIn(text).includes(r.budget)) drop("budget");
  const spoken = today && r.kind === "new_work" && (!r.deadline || !dateSeen(r.deadline, text)) ? spokenDate(text, today) : null;
  // Without a date from the AI, only "by", "before", "until" and "within" count. "It broke at the end of May" is no deadline.
  if (spoken && (r.deadline || spoken.firm)) { r.deadline = spoken.date; r.deadlineWords = spoken.words; }
  else if (r.deadline && !dateSeen(r.deadline, text)) drop("deadline");
  return { read: r, removed };
}

// Is this somebody we already have? Email decides. A phone number or a name at the same company only raises the question.
export function findPerson(r, contacts) {
  const byEmail = r.email && contacts.find((c) => norm(c.email) === norm(r.email));
  if (byEmail) return { person: byEmail, sure: true, why: "same email" };
  const byPhone = r.phone && contacts.find((c) => digits(c.phone) && digits(c.phone) === digits(r.phone));
  if (byPhone) return { person: byPhone, sure: false, why: "same phone number, other email" };
  const byName = r.name && r.company && contacts.find((c) => norm(c.name) === norm(r.name) && sameCompany(c.company, r.company));
  if (byName) return { person: byName, sure: false, why: "same name and company, other email" };
  return { person: null, sure: true, why: "" };
}

const dayGap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
// A lead we cannot serve is never "High". Points are fixed, so two people reading the same enquiry get the same number, and the reasons can be shown.
export function points(r, today) {
  const rows = [], add = (n, of, why) => rows.push({ n, of, why });
  add(SERVICES[r.service] ? 30 : 0, 30, SERVICES[r.service] ? `${SERVICES[r.service]} is work we do` : "Not clear that this is work we do");
  add(TOWNS.includes(r.town) ? 20 : 0, 20, TOWNS.includes(r.town) ? `${r.town} is in our area` : r.town ? `${r.town} is outside our area` : "No town named");
  add(r.budget >= 1500 ? 20 : r.budget ? 10 : 0, 20, r.budget ? `Budget named: $${r.budget.toLocaleString("en-US")}` : "No budget named");
  const gap = r.deadline ? dayGap(today, r.deadline) : null;
  add(gap !== null && gap >= 0 && gap <= 90 ? 15 : gap > 90 ? 5 : 0, 15, gap === null ? "No date named" : gap < 0 ? "The date is in the past" : `Needed in ${gap} days${r.deadlineWords ? `, from "${r.deadlineWords}"` : ""}`);
  add(r.phone ? 10 : 0, 10, r.onFile ? "Phone number already on file" : r.phone ? "Left a phone number" : "No phone number");
  add(r.company ? 5 : 0, 5, r.company ? `Company named: ${r.company}` : "No company named");
  const total = rows.reduce((s, x) => s + x.n, 0);
  return { total, level: total >= 65 && canServe(r) ? "High" : total >= 40 ? "Medium" : "Low", rows };
}

// Where the enquiry goes, and why.
export function route(r, match, today) {
  if (["supplier", "job_seeker", "newsletter"].includes(r.kind)) return { to: "none", why: { supplier: "Somebody selling something", job_seeker: "Somebody looking for a job", newsletter: "A newsletter or an automatic message" }[r.kind] };
  const why = [];
  if (r.kind === "other") why.push("Not clear what this is about");
  if (r.kind === "existing") why.push("About a quote, order or job we already have");
  if (!r.email && r.kind !== "other") why.push("No email address to answer");
  if (!match.sure) why.push(`Maybe ${match.person.name}, who we already have (${match.why})`);
  if (r.kind === "new_work" && !SERVICES[r.service]) why.push("Not clear that this is work we do");
  if (r.town && !TOWNS.includes(r.town)) why.push(`${r.town} is outside our area`);
  if (r.deadline && dayGap(today, r.deadline) < 0) why.push("The date is in the past");
  if (r.service === "storefront" && r.deadline && dayGap(today, r.deadline) >= 0 && dayGap(today, r.deadline) < 28) why.push("Wants a storefront sign faster than the usual 4 weeks");
  return why.length ? { to: "person", why: why.join(". ") } : { to: "check", why: "" };
}

export const canServe = (r) => !!SERVICES[r.service] && (!r.town || TOWNS.includes(r.town));
// A known customer does not have to give the phone number again.
export const withKnown = (r, match) => (match?.sure && match.person ? { ...r, onFile: !r.phone && !!match.person.phone, phone: r.phone || match.person.phone, company: r.company || match.person.company } : r);
// What the reply should ask for: at most two things. Nothing when we cannot do the work anyway.
export const missing = (r) => !canServe(r) ? [] : [["town", "the town where the work is"], ["deadline", "the date it is needed"], ["phone", "a phone number"]].filter(([f]) => !r[f]).map(([, t]) => t).slice(0, 1).concat("photos or measurements").slice(0, 2);

const HELLO = { en: "Hi", es: "Hola", fr: "Bonjour" }, BYE = { en: "Kind regards", es: "Un saludo", fr: "Cordialement" };
const PLAIN = {
  en: (r) => `Thank you for your message${SERVICES[r.service] ? ` about the ${SERVICES[r.service].toLowerCase()}` : ""}. ${missing(r).length ? `To prepare a written quote we need ${missing(r).join(" and ")}. ` : ""}Somebody from our office will answer your questions.`,
  es: () => "Gracias por su mensaje. Para preparar un presupuesto por escrito necesitamos fotos o medidas. Una persona de la oficina responderá a sus preguntas.",
  fr: () => "Merci pour votre message. Pour préparer un devis écrit, il nous faut des photos ou des mesures. Une personne du bureau répondra à vos questions.",
};
export const lang = (r) => (HELLO[r.language] ? r.language : "en");
export const plainReply = (r) => PLAIN[lang(r)](r);
export const wrap = (r, body) => `${HELLO[lang(r)]}${r.name ? " " + r.name.split(/\s+/)[0] : ""},\n\n${body.trim()}\n\n${BYE[lang(r)]},\nPennybrook Signs`;

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const SAYS_NO = /\b(we|our team|pennybrook signs) (do not|don't|does not|doesn't|cannot|can't|can not|never|are not|aren't|is not|isn't|won't|will not)\b|\bno (hacemos|trabajamos|podemos|ofrecemos|gestionamos|tramitamos|nos (encargamos|ocupamos))\b|\bnous (ne |n['’])/i;
const PROMO = /guarante|(\b(is|are|be)|['’](s|re)) on us\b|\bon the house\b|discount|\d\s*%|\bper ?cent\b|por ciento|pour ?cent|\b(price|rate|cost)s? (cut|drop|reduction)|\b(lower|reduced?|better|special|half) (the )?(price|rate|cost)|\boff the (\w+ )?(price|bill|total)|less than (the |our |your )?(\w+ )?price|cheap(er|est)|descuento|rebaja|garant[ií]|remise|réduction/i;
const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|ene|abr|ago|dic|janv|f[ée]vr|avr|mai|juin|juil|ao[ûu]t|d[ée]c)[a-zé]*";
const A_DATE = new RegExp(`\\b${MONTH}\\.? \\d{1,2}\\b|\\b\\d{1,2}(?:st|nd|rd|th|er)? (?:de |of )?${MONTH}\\b|\\b\\d{1,2}[/.]\\d{1,2}\\b`, "i"), DONE = /\b(ready|finish(ed)?|done|complet\w*|deliver\w*|install\w*|in place|put up|hung|start\w*|list[oa]s?|terminad\w*|entreg\w*|instal\w*|pr[êe]te?s?|livr\w*|termin\w*)\b/i;
// "Somebody from the office will answer your question about the discount" is fine, as long as the sentence says nothing more.
const PASSED_ON = /^\s*(some(one|body) from (the|our) office will answer your (other )?questions? about (the |a |an |any |your )?|alguien de (la|nuestra) oficina (le )?(responderá|contestará) (a )?su pregunta sobre (el |la |un |una )?|une personne (du|de notre) bureau (vous )?répondra à votre question sur (la |le |une? )?)(\d+ ?% )?[\p{L}\d%]+( (off|request))?\s*$/iu;
const FREE = /\bfree\b|gratis|gratuit|sin cost[eo]|sans frais/i, VISIT = /visit|d[ée]plac|desplaz/i;
// A draft that promises something the company has not promised is thrown away before anybody sees it.
export function checkReply(body, r, text) {
  const bad = [], t = String(body || "").trim(), known = amountsIn(FACTS + " " + text).filter((n) => n !== r.budget), low = t.toLowerCase();
  if (t.length < 40) bad.push("too short");
  if (t.split(/\s+/).length > 130) bad.push("longer than 130 words");
  if (/[$€£]|\b(usd|eur|dollars?|euros?)\b/i.test(t)) bad.push("names a price");
  if (/\b(costs?|pay|charge|price (is|will be|of)|in total|total of|for only|cuesta|precio de|co[ûu]te)\b[^.!?\n]{0,30}\b\d{1,3}([., ]?\d{3})+\b|\b\d{1,3}([., ]?\d{3})+\b[^.!?\n]{0,15}\b(in total|altogether|all in)\b/i.test(t)) bad.push("names a price");
  const odd = amountsIn(t).filter((n) => !known.includes(n)); if (odd.length) bad.push(`number that is not in the message or in our facts: ${odd.join(", ")}`);
  for (const m of low.matchAll(new RegExp(`\\b(${WORDS.join("|")})\\s+(hour|day|week|month)s?\\b`, "g"))) if (!(FACTS + text).toLowerCase().includes(m[0]) && !FACTS.includes(`${WORDS.indexOf(m[1])} ${m[2]}`)) bad.push(`"${m[0]}" is not in our facts`);
  if (t.split(/[.!?]/).some((x) => PROMO.test(x) && !PASSED_ON.test(x))) bad.push("offers a discount or a guarantee");
  if (t.replace(/feel free/gi, "").split(/[.!?]/).some((x) => FREE.test(x) && !VISIT.test(x))) bad.push("offers something free");
  if (/\b(we|i)( can| will|'ll| are able to)[^.?!]{0,60}\b(by|before|in time|on time)\b/i.test(t) || t.split(/[.!?]/).some((x) => A_DATE.test(x) && DONE.test(x)) || /\b(our word|we promise|i promise|count on (it|us))\b/i.test(t)) bad.push("promises a date");
  if (t.split(/[.!?]/).some((x) => DONE.test(x) && /\b(for|before|by|at) (your|the) (grand )?(opening|event|launch|fair|show|party|wedding)\b/i.test(x)) || /\b(up|ready) (for|before|by) (your|the) (grand )?(opening|event|launch)\b/i.test(t)) bad.push("promises a date");
  if (/\b(match|beat) (any|their|that|the|your|every)\b[^.?!]{0,30}\b(quote|price|offer)\b|\bno (extra |additional )?(charge|cost)\b|\ball[- ]?included\b|\bis enough for\b/i.test(t)) bad.push("says something about the price");
  if (/\b(we|our team)( can| will|'ll)? (take care of|handle|arrange|get|apply for)\b[^.?!]{0,40}\bpermits?\b/i.test(t)) bad.push("promises to get the permit, and our facts do not say that");
  if (/\b(tomorrow|tonight|today|this week|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|lunes|martes|mi[ée]rcoles|jueves|viernes|lundi|mardi|mercredi|jeudi|vendredi|demain)\b/i.test(t)) bad.push("names a day");
  if (canServe(r) && t.split(/[.!?]/).some((x) => SAYS_NO.test(x) && !/ne[oó]n|néon|yard sign/i.test(x))) bad.push("says no to something, and our facts do not say that");
  const NOT_OURS = /ne[oó]n|néon|yard sign/i; if (NOT_OURS.test(t) && !NOT_OURS.test(text)) bad.push("talks about neon or yard signs, which nobody asked about");
  if (/https?:|www\.|@/i.test(t)) bad.push("has a link or an address");
  if (/^(hi|hello|dear|hola|bonjour)\b/i.test(t) || /regards|pennybrook signs\s*$/i.test(t)) bad.push("has its own greeting or signature");
  const n = (re) => (low.match(re) || []).length, es = n(/\b(el|los|las|para|una|que|por|su|gracias)\b/g), fr = n(/\b(le|les|pour|une|vous|votre|nous|merci|des)\b/g), en = n(/\b(the|for|you|your|and|we|is|to)\b/g);
  if ({ en, es, fr }[lang(r)] < Math.max(en, es, fr)) bad.push("is in another language than the message");
  return [...new Set(bad)];
}
