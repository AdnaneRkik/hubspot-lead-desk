# HubSpot lead desk

[![Tests](https://github.com/AdnaneRkik/hubspot-lead-desk/actions/workflows/tests.yml/badge.svg)](https://github.com/AdnaneRkik/hubspot-lead-desk/actions/workflows/tests.yml)

Reads inquiries with AI, finds out whether the person is already in HubSpot, gives the lead points and drafts a reply. The reply waits in the deal until a person approves it. Uses the HubSpot CRM API, Cloudflare Workers AI and plain Node, no packages to install.

Pennybrook Signs is an example company with sample customers. [Try it in the browser](https://adnaneautomations.com/demos/hubspot-lead-desk/), also with your own text.

![The deal board in HubSpot](public/board.png)

## What happens to an inquiry
1. AI copies the facts out of the message: who, what work, town, budget, date, questions.
2. Fixed rules throw away anything that is not written in the message. A date in words, like "by the end of February", is worked out by rules, and the words are shown next to it.
3. The desk looks for the person in HubSpot. The same email address means the same customer. The same phone number or name only means "maybe", and then a person decides.
4. Rules give up to 100 points and write down why.
5. AI drafts a reply. It does not get the original message, only the checked facts, a one-line summary and the customer's questions as step 1 wrote them. That keeps most hidden instructions out, not all, so rules also refuse a draft with a price, a discount, a promised date or an unknown number in the usual words. They cannot know every wording, so a person reads each reply.
6. HubSpot gets the contact, company, deal, note and task. Complaints and questions about invoices become a task for a person, without a draft. Advertising is set aside.
7. A person edits the reply in the deal and moves the card to "Reply approved". Only then it is sent, word for word.

![One deal with the draft reply, the points and the note](public/deal.png)

## Results
The AI read 40 messages written for this project, on December 28, 2026. The last 10 were written after the AI instructions were finished.

| | First 30 messages | 10 new messages |
|---|---|---|
| Facts read correctly | 206 of 206 | 63 of 65 |
| Sent the right way | 30 of 30 | 10 of 10 |
| Needed a person but did not get one | 0 | 0 |
| Customers matched correctly | 30 of 30 | 10 of 10 |
| High, Medium or Low as expected | 20 of 21 | 7 of 7 |

The misses are in [eval/results.md](eval/results.md), every draft is in [eval/replies.md](eval/replies.md). A real inbox will score differently. The rules got stricter after this run: all stored AI drafts still pass them, but the AI was not asked again.

`npm run try` runs 18 cases in a real HubSpot account and removes its own records again: the same message twice, two runs at the same moment, a run that stops halfway, a mistyped address, a mail service that fails. All 18 gave the right result.

## What HubSpot does that you would not expect
- **Search is about 6 seconds behind.** Two quick messages from one person can become two contacts. The desk reads by email address, which is immediate, and waits until a new record can be found.
- **Two runs at the same moment get a different error.** A second contact with the same address is normally refused with 409. When both arrive together it was 400. A desk that only knows 409 stops there.
- **With the EU privacy setting, a contact needs a legal basis.** Without it HubSpot refuses the contact. Which basis is right is for the company to decide, so it is a setting.
- **HubSpot makes companies by itself** from the domain of an email address. It uses the existing company when the domain is the same, so the desk saves the domain.
- **New fields do not show on the deal page.** They have to be added once by hand, see below.

## Run it
The tests need no account:
```
npm test
```
For the rest you need an empty HubSpot account (the free plan is enough) and a Cloudflare account for the AI.

1. In HubSpot, create a service key under Development > Keys > Service Keys, with read and write rights for contacts, companies and deals, and for the schemas of contacts and deals.
2. Set `HUBSPOT_KEY`, `CF_ACCOUNT` and `CF_TOKEN` (a token with Workers AI rights). Optional: `HUBSPOT_OWNER`, the id of the user who gets the tasks, and `HUBSPOT_LEGAL_BASIS`.
3. Run:
```
node hubspot/setup.mjs         names the stages, adds the fields and five sample customers
node hubspot/file.mjs inbox    files the ten sample inquiries
node hubspot/send.mjs          sends what was approved, here into the folder "outbox"
```
4. In HubSpot, open a deal, choose "Customize properties" in the card "About this deal" and add "Reply", "Lead points", "Why these points" and "Why a person has to look".

`setup.mjs` does not rename stages in an account that already has deals.

## Limits
- A message that AI takes for advertising is set aside without a record in HubSpot. Look through the folder now and then.
- It reads text files. There is no mailbox or web form connected, and approved replies go to a folder. The place for a mail service is one function in `hubspot/send.mjs`.
- The points are simple rules for one example company. For a real one they should come from the deals it won and lost.
- AI can still say something odd, for example greet the assistant when the inquiry is for the boss. The rules catch prices, promises and numbers, not every wrong word, so a person reads each reply.
