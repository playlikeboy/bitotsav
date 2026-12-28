# Research

Collected in December 2026. Facts about future editions are left out because none were published.

## Bitotsav today

- The 2026 edition was the 35th. It ran from 20 to 22 March 2026, with an inauguration on 19 March in the G.P. Birla Auditorium.
- It had 39 events in three groups. Points went to teams: 300, 200 and 100 for Formal events, and 100, 80 and 50 for Informal ones. Flagship events gave prizes.
- Rules that shape the software: one person, one squad; up to 8 people, all from one institution; night passes only for students in main-campus hostels; day events open to everyone.
- The 2025 site claimed more than 10,000 visitors and 1,600 registrations.
- The official site (`bitotsav.bitmesra.ac.in`) answered every page with Vercel's `402 DEPLOYMENT_DISABLED` when checked. A site that goes dark on a hosting quota is the first problem to solve.

## What earlier Bitotsav code teaches

| Seen in earlier versions                                                                   | What this version does                            |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| The QR code was the email address in base64, so anyone could make one                      | Signed by the server and by the phone             |
| "Has this pass been used?" was a read followed by a write, so two gates could both say yes | One database transaction decides and records      |
| Scanner rewritten four times, offline support added at the end                             | Offline checking is part of the pass format       |
| Student lists shipped inside the website                                                   | Only keyed hashes of emails, uploaded by an admin |
| Access tokens in the source                                                                | Worker secrets, and nothing secret in the repo    |
| A password column                                                                          | No passwords                                      |

## Other fests

- **Mood Indigo (IIT Bombay), December 2025.** Pre-registered entry was cancelled after crowds overwhelmed the gates, and people reported waiting for up to 10 hours. The lesson: cap visitors, show a waitlist honestly, tell people not to travel without a pass, and keep gates moving when the network dies.
- **Apogee and BOSM (BITS Pilani).** One app for entry codes, event sign-ups, a campus map, emergency contacts, and a wallet for stalls.
- **Techniche (IIT Guwahati).** Live schedule, map, leaderboard and a campus-ambassador area.
- **pretix**, the open-source ticketing system. Its signed tickets can be checked offline, and it documents the limit that applies here too: two offline gates cannot know about each other until one gets a signal.

## Look, and the 2027 theme

Most fest sites use neon on black. This one borrows from home: Khovar and Sohrai wall painting from Hazaribagh, which has a GI tag. Artists lay pale clay over dark, then comb through it with fingers or a broken comb. The site's animals and the opening animation come from that.

The 2027 theme is **Jungle ki Aag** (जंगल की आग), "the forest on fire". It is another name for palash, the state flower of Jharkhand, which opens on bare branches in spring. In Hindi it is also how people describe news that spreads fast.

- **Logo.** बिटोत्सव, with the two vowel signs above the line drawn as palash petals. The petals carry Khovar comb lines.
- **Days.** One stage of the flower each: Kali (bud), Phool (flower), Aag (blaze).
- **Colours.** Palash orange for painted walls, a pale March sky for the day page, and bark for the night page.

Rules and downloads are on the site at `/brand`. The theme and the logo are proposals until the fest committee adopts them. No earlier edition's theme was found in public sources, so check with the committee that this one has not been used.

## Sources

- [Mood Indigo pre-registration cancelled, Careers360](https://news.careers360.com/iit-bombay-cancels-mood-indigo-pre-registrations-stops-entry-outsiders-crowd-chaos-seedhe-maut-concert-sonu-nigam-vicky-kaushal)
- [Mood Indigo gate crowding, Free Press Journal](https://www.freepressjournal.in/lifestyle/worst-decision-netizens-troll-mood-indigo-iit-bombay-fest-after-paying-4200-standing-for-10-hours-with-no-accommodation)
- [Apogee app](https://apps.apple.com/mu/app/apogee-2024/id1615396355), [BOSM app](https://apps.apple.com/la/app/bosm-2024/id6670799881), [Techniche app](https://apps.apple.com/ph/app/techniche/id6751044164)
- [pretix: ticket secrets and offline scanning](https://docs.pretix.eu/en/latest/user/events/ticket_secrets.html)
- [Sohrai and Khovar painting](https://en.wikipedia.org/wiki/Sohrai_and_Khovar_painting), [the comb-cut paintings of Jharkhand](https://memeraki.com/blogs/news/the-comb-cut-paintings-of-jharkhand-sohrai-and-khovar)
- [Palash, _Butea monosperma_](https://en.wikipedia.org/wiki/Butea_monosperma), [state flower of Jharkhand](https://www.gktoday.in/question/what-is-the-state-flower-of-jharkhand-992084)
- Earlier code: [Bitotsav '19](https://github.com/aksh1618/Bitotsav-19), [Oasis 2019](https://github.com/dvm-bitspilani/oasis-2019-main)
