import { handle, MAX_TEXT } from "../_lib/leads/core.js";
import { CONTACTS } from "../_lib/leads/contacts.js";
import { overLimit } from "../_lib/leads/limit.js";
const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const PAUSED = "Live reading is paused because the free daily AI allowance is used up or the service is busy. The sample enquiries still work.";

// Reads one message and drafts a reply. It is not connected to HubSpot and stores nothing. Who it is, the points and the route are worked out in the page.
export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return json({ error: "Use the project page to send text." }, 403);
  const raw = await request.text();
  if (raw.length > 12000) return json({ error: "The text is too long." }, 413);
  let text; try { text = String(JSON.parse(raw).text || "").trim(); } catch { return json({ error: "Send JSON with a text." }, 400); }
  if (text.length < 20) return json({ error: "Write a little more, at least 20 characters." }, 400);
  if (text.length > MAX_TEXT) return json({ error: `Keep the text under ${MAX_TEXT} characters.` }, 400);
  if (await overLimit(request, "leads", 4, 20)) return json({ error: "That is a lot of messages. Please wait a minute and try again." }, 429);
  if (!env.AI) return json({ error: PAUSED }, 503);
  try {
    const { read, removed, draft } = await handle(env.AI, text, { contacts: CONTACTS, today: new Date().toISOString().slice(0, 10) });
    return json({ read, removed, draft: draft && { reply: draft.reply, by: draft.by, refused: draft.refused } });
  } catch { return json({ error: PAUSED }, 503); }
}
