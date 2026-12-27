# Party wall: spec

Status: **built and tested, waiting for a rehearsal on the real TV** (27 December 2026)
What is left: [PLAN.md](PLAN.md). For the host: [RUNBOOK.md](RUNBOOK.md)

## 1. What it is

A live, anonymous message wall for one New Year's Eve party on 31 December 2026, with about 64 guests. They scan a QR code on the TV, type a message on their phone, and it appears on the TV. The host can remove anything from their own phone.

**It works if:**

- A guest goes from scanning to posted in under 20 seconds, with no sign-up.
- Messages reach the TV within 2 seconds and nobody has to approve them.
- The host can take a message off the TV within a second or so.
- The TV runs from early evening until after midnight without anyone touching the laptop.

**Decided on 26 December:** use the original stack, and do not build protection against guests abusing the wall.

## 2. Stack

| Part | Choice |
| --- | --- |
| Pages | Three plain files with no build step: `index.html`, `tv.html`, `admin.html`. They share a few small scripts in `shared/` |
| Hosting | GitHub Pages |
| Messages and live updates | Firebase Realtime Database, free Spark plan, `europe-west1` |
| Host sign-in | Firebase email and password |
| Libraries | Firebase JS SDK 10.14.1 (TV and host only), and qrcode.js 1.0.0, kept in `shared/` |

**Everything must be free.** The Spark plan needs no payment card. GitHub Pages is free only for a public repository.

### Differences from the brief

| Brief | Now | Why |
| --- | --- | --- |
| Guests sign in silently with Anonymous Auth | Guests do not sign in at all | Firebase allows 100 new sign-ins an hour from one network. All 64 guests share the Wi-Fi, and scanning twice can count twice, so people could be locked out as the party starts |
| Guest page uses the Firebase SDK | Guest page sends one plain web request per message | The free plan allows 100 open connections. This way only the TV and the host use one. The page also loads faster |
| Anyone can read all messages | Only the host's sign-in can | The page is public, so anyone who found it could read every confession. It costs one sign-in on the TV laptop |
| 3-second cooldown for the whole room | Removed | Two guests posting together would see an error |
| 30-second cooldown stored in Firebase | Kept, on the phone only | Nobody is expected to dodge it |
| Every message shows for 7 seconds | 5 to 12 seconds, by length | 220 characters takes around 10 seconds to read |
| Fireworks run all the time | Short bursts, then fully stopped | Keeps the closed laptop cool |
| Delete is permanent | Remove can be undone. Delete all is permanent | Small buttons, at a party |
| Not mentioned | Prompt line, midnight countdown, Hide the wall | Extras. The last one is the panic button |

## 3. The three screens

### Guest (`index.html`)

1. One text box, one button, and a counter of characters left out of 220. One emoji counts as one character.
2. The host's prompt shows above the box if there is one. Phones pick up a new prompt when someone opens or returns to the page, or posts.
3. After posting: "It's in the queue for the TV", and the button counts down 30 seconds.
4. If the signal drops, the text stays in the box and is retried. The phone picks the message's ID, so a retry can never post twice.

Other states to design: posting is closed, offline, something went wrong.

Small print: "No names are attached. The host can remove posts."

### TV (`tv.html`)

- **Signing in:** once, on the laptop, before the party. It stays signed in.
- **Order:** new messages first, oldest first, with a "New" badge. Otherwise it repeats older ones, least-shown first, with three in four from the newest 50.
- **Pacing:**

  | On the wall | What the TV does |
  | --- | --- |
  | Nothing yet | An invitation to scan |
  | Fewer than 5 messages | 20 seconds each, with the invitation between them |
  | Normal | 4 seconds + 0.035 seconds per character, at least 5. The longest gets just under 12 |
  | More than 5 new waiting | 70% of the normal time, never under 4 seconds. About 12 a minute |
  | More than 10 new waiting | Three cards at once for 8 seconds, with a "14 waiting" badge. About 22 a minute |

- **A new message during a repeat:** the repeat gives way after 3 seconds.
- **Removed while showing:** it disappears at once.
- **Text** is measured and sized to fill the space beside the QR code. Long words wrap.
- **Covered by another window:** new messages wait until the page can be seen again.
- **QR code:** always visible, dark on a pale panel, at least a quarter of the screen's height, with the address under it.
- **Count badge:** shown from 15 messages.
- **Prompt line:** up to 60 characters, in a fixed strip.
- **Midnight:** a small countdown from 23:50, full screen from 10, then "Happy New Year" and fireworks for about 30 seconds, then back to messages. It uses Firebase's clock, not the laptop's.
- **Lost connection:** keeps rotating what it has, shows a small dot, and reconnects by itself. It never reloads the page.
- **Screen stays on:** it asks the browser to keep the screen awake, and asks again whenever the page becomes visible.
- **Look:** dark and gold, full screen, 4% margin because TVs crop edges. No fast flashing. There are three to choose from: `?look=slips` (the default), `?look=gilt` and `?look=marquee`. Two will be deleted once one is picked.

### Host (`admin.html`)

Built for a phone held in one hand.

- Sign in with email and password. It stays signed in.
- Live list, newest first, with **Remove** on each, then **Undo**.
- **Hide the wall:** the TV swaps to a holding screen with just the QR code. Tap again to bring messages back.
- **Stop new messages:** guests see "Posting is closed for now". The TV carries on.
- **Prompt:** one text box. The TV changes at once.
- **Delete all:** wipes every message. Asks first.
- **No signal:** says so and changes nothing, so a forgotten tap can't take effect later.

## 4. Data and rules

```text
confessions/{id}   text, createdAt     guests add, never change
hidden/{id}        true                the host removes a message. Undo deletes this
settings           closed, wallHidden, prompt
```

- The page limits messages to 220 characters as people see them. The rules allow 4,000 because one emoji can count as fourteen.
- The rules are in [database.rules.json](../database.rules.json). They pass every check on Google's offline emulator. `HOST_UID` must be replaced with the host's own ID.
- All guest text is put on screen with `textContent`, never `innerHTML`. Line breaks become spaces.
- The Firebase settings in the pages are meant to be public. The host's password never goes in a file.

## 5. Quality bar

- Works on current iPhone Safari and Android Chrome, 320 to 430 pixels wide, with the keyboard open.
- TV: 8 hours running with steady memory, including a quiet hour, on the real laptop with the lid closed.
- TV layout checked at 1920x1080 and 3840x2160 with 1, 60, 130 and 220 characters, 220 with no spaces, 220 wide letters, and all emoji.
- 64 pretend guests posting within two minutes, with nothing lost and nothing doubled.

## 6. Assumptions

- The party is in the UK, and the laptop runs Windows with Chrome or Edge. To be confirmed by the host.
- The laptop has internet all evening. If it drops, the TV repeats what it already has.
