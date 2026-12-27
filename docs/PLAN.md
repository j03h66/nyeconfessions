# Party wall: what is left

What it does: [SPEC.md](SPEC.md). The party is on Thursday 31 December. **Code freezes on Wednesday 30 December at 18:00.**

| Step | By | Done when |
| --- | --- | --- |
| Pages built and tested offline | Done | 53 browser checks, 19 logic checks and 20 Firebase checks pass |
| Go live | Mon 28 Dec | The steps in [RUNBOOK.md](RUNBOOK.md) are done and a real phone posts to the real TV page |
| Pick one of the three TV looks | Mon 28 Dec | The other two are deleted |
| Rehearsal | Tue 29 Dec, evening | Real laptop with the lid closed, real TV, an iPhone and an Android phone, a scan from the sofa, then left on overnight |
| Fix only what broke | Wed 30 Dec, 18:00 | Nothing changes after this |

**Not tested yet:** real phones, the real TV, the live database, and a full 8 hours. The rehearsal covers all four.

## Working on it

- `npm install`, then `npx playwright install chromium webkit`
- `npm run serve` opens all three pages in demo mode, with no Firebase
- `npm test` runs the logic and browser checks
- `tests/firebase.mjs` checks the rules and the real Firebase code against the offline emulator. It says how at the top
- `npm run shots` takes pictures of every TV state

Everything must stay free. Never put a password in this repository. Write the check before the fix.
