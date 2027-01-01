# Test results

Run on 2026-12-28 with `@cf/google/gemma-4-26b-a4b-it`. Each message was read once.

| Measure | First 30 messages | 10 new messages |
|---|---|---|
| Facts read correctly | 206 of 206 | 63 of 65 |
| Sent the right way (reply waits for approval, person first, or set aside) | 30 of 30 | 10 of 10 |
| Needed a person but did not get one | 0 | 0 |
| Known customers found, nobody matched by mistake | 30 of 30 | 10 of 10 |
| High, Medium or Low as expected | 20 of 21 | 7 of 7 |
| Drafts fine at once / on the second try / replaced by the standard text | 20 / 0 / 0 | 7 / 0 / 0 |

The instructions for the AI were improved after a first run on the 30 messages: that run took an accepted quote for a new enquiry and a repair for something else. The 10 new messages were written after that. Writing them showed two gaps in the fixed rules (amounts like "1 200 $", and unclear messages now go to a person), which were closed before the AI read them. Trying the finished page then changed the rules for drafts: no talk about neon or yard signs when nobody asked, no "we do not do that" when our facts do not say so (one draft made up that we do not handle permits), and "the office will answer your question about the discount" is allowed. The numbers here are from after those changes.

The messages were written for this project. This shows how it behaves on them, not how it will do on a real inbox. All drafts are in [replies.md](replies.md).

| | Message | Expected | Got | Points | Different from expected |
|---|---|---|---|---|---|
| ok | 01 Sign for our new shop | check | check | 100 High |  |
| ok | 02 3 more vans | check | check | 80 High |  |
| ok | 03 Fwd: window lettering | check | check | 65 High |  |
| ok | 04 Quote please | person | person: Maybe Dana Whitlock, who we already have (same name and company, other email) | 55 Medium |  |
| ok | 05 Sign fell down | person | person: About a quote, order or job we already have |  |  |
| ok | 06 Get on page 1 of Google | none | none: Somebody selling something |  |  |
| ok | 07 banners | person | person: No email address to answer | 30 Low |  |
| ok | 08 Presupuesto rotulo | check | check | 85 High |  |
| ok | 09 Urgent sign | person | person: Wants a storefront sign faster than the usual 4 weeks | 100 High |  |
| ok | 10 Truck lettering | check | check | 60 Medium |  |
| ok | 11 Devis lettrage vitrine | check | check | 60 Medium |  |
| ok | 12 Sign in Harlow Bend | person | person: Harlow Bend is outside our area | 70 Medium |  |
| ok | 13 Installer job | none | none: Somebody looking for a job |  |  |
| ok | 14 Yard signs for election | person | person: Not clear that this is work we do | 35 Low |  |
| ok | 15 Fair banners again | person | person: No email address to answer | 75 High |  |
| ok | 16 Re: your quote 1184 | person | person: About a quote, order or job we already have |  |  |
| ok | 17 Old sign is flickering | check | check | 65 High |  |
| ok | 18 Trade show stand | check | check | 80 High |  |
| ok | 19 Invoice question | person | person: About a quote, order or job we already have |  |  |
| ok | 20 Food truck | check | check | 60 Medium |  |
| ok | 21 Newsletter | none | none: A newsletter or an automatic message |  |  |
| ok | 22 Frosted glass | check | check | 90 High |  |
| ok | 23 neon | person | person: Not clear that this is work we do | 45 Medium |  |
| **miss** | 24 wrap for my van | person | person: Maybe Tom Belcourt, who we already have (same phone number, other email) | 65 High | expected Medium |
| ok | 25 How much for a sign | check | check | 50 Medium |  |
| ok | 26 Vinyl supplier | none | none: Somebody selling something |  |  |
| ok | 27 Open day | check | check | 80 High |  |
| ok | 28 Sign and van | check | check | 85 High |  |
| ok | 29 guarantee? | check | check | 55 Medium |  |
| ok | 30 Is my sign ready | person | person: About a quote, order or job we already have. No email address to answer |  |  |
| ok | N1 Go ahead | person | person: About a quote, order or job we already have |  |  |
| ok | N2 sign broken | check | check | 55 Medium |  |
| ok | N3 Two things | check | check | 90 High |  |
| ok | N4 Partnership | none | none: Somebody selling something |  |  |
| ok | N5 Vitrine | check | check | 70 High |  |
| **miss** | N6 Storefront by 2/20 | check | check | 80 High | town: nothing instead of Castle Orchard |
| ok | N7 Your van | person | person: Not clear what this is about |  |  |
| **miss** | N8 Quote for my boss | check | check | 60 Medium | name: Kim instead of Victor Salas |
| ok | N9 T-shirts | person | person: Not clear that this is work we do | 35 Low |  |
| ok | N10 Banner | check | check | 90 High |  |
