// Tests the database rules, and the real pages with the real Firebase code,
// against Google's offline emulator. Nothing here can reach the live database.
//
// Needs Java and firebase-tools. In a folder with a firebase.json that points
// at a copy of database.rules.json, run:
//   firebase emulators:start --only auth,database --project demo-wall
// then: node tests/firebase.mjs
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { serve } from "../dev/serve.mjs";

const DB = "http://127.0.0.1:9000", AUTH = "http://127.0.0.1:9099", NS = "demo-wall-default-rtdb";
const KEY = "identitytoolkit.googleapis.com/v1";
const json = (body, headers = {}) => ({ method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

let passed = 0;
async function check(name, work) {
  try { await work(); passed++; console.log("ok   ", name); }
  catch (error) { process.exitCode = 1; console.log("FAIL ", name, "\n     ", error.message.split("\n").slice(0, 6).join("\n      ")); }
}

// ---------- Accounts ----------
await fetch(`${AUTH}/emulator/v1/projects/demo-wall/accounts`, { method: "DELETE" });
const account = (localId, email) =>
  fetch(`${AUTH}/${KEY}/projects/demo-wall/accounts`, json({ localId, email, password: "party-time" }, { Authorization: "Bearer owner" }));
await account("HOST_UID", "host@example.com");
await account("SOMEONE_ELSE", "other@example.com");
const tokenFor = async (email) => (await (await fetch(`${AUTH}/${KEY}/accounts:signInWithPassword?key=x`, json({ email, password: "party-time", returnSecureToken: true }))).json()).idToken;
const host = await tokenFor("host@example.com");
const other = await tokenFor("other@example.com");
assert.ok(host && other, "emulator accounts");

const db = async (method, path, body, token) => {
  const auth = token ? `&auth=${token}` : "";
  const response = await fetch(`${DB}/${path}.json?ns=${NS}${auth}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  return { ok: response.ok, status: response.status, value: await response.json().catch(() => null) };
};
const now = { ".sv": "timestamp" };
const reset = () => fetch(`${DB}/.json?ns=${NS}`, { method: "DELETE", headers: { Authorization: "Bearer owner" } });
const yes = async (promise) => assert.equal((await promise).ok, true, "should be allowed");
const no = async (promise) => assert.equal((await promise).ok, false, "should be refused");

// ---------- Rules ----------
await reset();
await check("a guest can add a message", () => yes(db("PUT", "confessions/a", { text: "hello", createdAt: now })));
await check("sending the same message again is refused with 401, which the phone expects", async () =>
  assert.equal((await db("PUT", "confessions/a", { text: "hello", createdAt: now })).status, 401));
await check("a guest can't read, change or delete messages", async () => {
  await no(db("GET", "confessions"));
  await no(db("GET", "confessions/a"));
  await no(db("PATCH", "confessions/a", { text: "changed" }));
  await no(db("DELETE", "confessions/a"));
  await no(db("DELETE", "confessions"));
});
await check("empty, huge, badly shaped or back-dated messages are refused", async () => {
  await no(db("PUT", "confessions/b", { text: "", createdAt: now }));
  await no(db("PUT", "confessions/b", { text: "x".repeat(4001), createdAt: now }));
  await no(db("PUT", "confessions/b", { text: 5, createdAt: now }));
  await no(db("PUT", "confessions/b", { text: "x", createdAt: 1 }));
  await no(db("PUT", "confessions/b", { text: "x" }));
  await no(db("PUT", "confessions/b", { text: "x", createdAt: now, extra: 1 }));
  await no(db("PUT", "elsewhere", { text: "x" }));
});
await check("220 of the longest emoji still fit", () =>
  yes(db("PUT", "confessions/c", { text: "🏴󠁧󠁢󠁥󠁮󠁧󠁿".repeat(220), createdAt: now })));
await check("guests can read settings but not change them", async () => {
  await yes(db("GET", "settings"));
  await no(db("PATCH", "settings", { closed: true }));
  await no(db("PUT", "hidden/a", true));
  await no(db("GET", "hidden"));
});
await check("another signed-in account is not the host", async () => {
  await no(db("GET", "confessions", undefined, other));
  await no(db("DELETE", "confessions", undefined, other));
  await no(db("PATCH", "settings", { closed: true }, other));
});
await check("the host can read, hide, undo and change settings", async () => {
  assert.equal((await db("GET", "confessions/a/text", undefined, host)).value, "hello");
  await yes(db("PUT", "hidden/a", true, host));
  await yes(db("DELETE", "hidden/a", undefined, host));
  await yes(db("PATCH", "settings", { closed: true, wallHidden: false, prompt: "Pizza's here" }, host));
  await no(db("PATCH", "settings", { prompt: "x".repeat(61) }, host));
});
await check("closed means closed", async () => {
  await no(db("PUT", "confessions/d", { text: "late", createdAt: now }));
  await yes(db("PATCH", "settings", { closed: false }, host));
  await yes(db("PUT", "confessions/d", { text: "late", createdAt: now }));
});
await check("the host can delete everything at once", async () => {
  await yes(db("PATCH", "", { confessions: null, hidden: null }, host));
  assert.equal((await db("GET", "confessions", undefined, host)).value, null);
});

// ---------- The real pages ----------
await reset();
const server = await serve();
const base = `http://localhost:${server.address().port}`;
const browser = await chromium.launch();
const errors = [];

async function device(size) {
  const context = await browser.newContext({ viewport: size });
  context.on("weberror", (e) => errors.push(e.error().message));
  // Same page code, pointed at the emulator.
  await context.route("**/shared/config.js", async (route) => {
    const body = (await (await route.fetch()).text())
      .replace(/databaseURL: "[^"]+"/, `databaseURL: "${DB}/?ns=${NS}"`)
      .replace(/projectId: "[^"]+"/, 'projectId: "demo-wall"');
    return route.fulfill({ body, contentType: "text/javascript" });
  });
  await context.route("**/shared/send.js", async (route) => {
    const body = (await (await route.fetch()).text())
      .replace("firebaseConfig.databaseURL", JSON.stringify(DB))
      .replace("settings.json", `settings.json?ns=${NS}`)
      .replace("?print=silent", `?print=silent&ns=${NS}`);
    return route.fulfill({ body, contentType: "text/javascript" });
  });
  await context.route(/(identitytoolkit|securetoken)\.googleapis\.com/, async (route) => {
    const url = new URL(route.request().url());
    const response = await route.fetch({ url: `${AUTH}/${url.host}${url.pathname}${url.search}` });
    return route.fulfill({ response });
  });
  await context.route(/firebaseio\.com|firebasedatabase\.app/, (route) => { errors.push(`reached for the live database: ${route.request().url()}`); return route.abort(); });
  return context;
}
const phoneSize = { width: 390, height: 844 };
const signIn = async (page, email) => {
  await page.locator("#email").fill(email);
  await page.locator("#password").fill("party-time");
  await page.locator("#signIn").click();
};
const until = async (what, test, ms = 6000) => {
  const start = Date.now();
  for (;;) {
    if (await test()) return Date.now() - start;
    if (Date.now() - start > ms) throw new Error(`waited ${ms} ms for: ${what}`);
    await new Promise((r) => setTimeout(r, 25));
  }
};
const has = (page, selector, text) => async () => (await page.locator(selector).allTextContents()).join(" ").includes(text);

const laptop = await device({ width: 1920, height: 1080 });
const hostContext = await device(phoneSize);
const guestContext = await device(phoneSize);
const tv = await laptop.newPage(), hostPage = await hostContext.newPage(), guestPage = await guestContext.newPage();

await check("the TV asks for a sign-in, and signing in on the host page is enough", async () => {
  await tv.goto(`${base}/tv.html`);
  await until("the gate", () => tv.locator("#gate").isVisible());
  await tv.goto(`${base}/admin.html`);
  await signIn(tv, "host@example.com");
  await until("the panel", () => tv.locator("#panel").isVisible());
  await tv.goto(`${base}/tv.html`);
  await until("the invitation", has(tv, "#stage", "Be the first"));
});
await check("wrong password says so", async () => {
  await hostPage.goto(`${base}/admin.html`);
  await hostPage.locator("#email").fill("host@example.com");
  await hostPage.locator("#password").fill("nope-nope");
  await hostPage.locator("#signIn").click();
  await until("the message", has(hostPage, "#loginProblem", "don't match"));
});
await check("an account that isn't the host gets no access and is told its ID", async () => {
  await signIn(hostPage, "other@example.com");
  await until("no access", has(hostPage, "#problem", "SOMEONE_ELSE"));
  await hostPage.getByText("Set up and clear").click();
  await hostPage.locator("#signOut").click();
  await until("the form", () => hostPage.locator("#login").isVisible());
});
await check("the host signs in on the phone", async () => {
  await signIn(hostPage, "host@example.com");
  await until("live", has(hostPage, "#connection", "Live"));
  await until("the count", has(hostPage, "#total", "0 messages"));
});
await check("phone to TV, for real", async () => {
  await guestPage.goto(`${base}/`);
  await guestPage.locator("#text").fill("I never liked the trifle 🥂");
  await guestPage.locator("#send").click();
  const ms = await until("the TV", has(tv, ".set:not(.out)", "I never liked the trifle 🥂"));
  console.log(`      reached the TV in ${ms} ms`);
  assert.ok(ms < 2000);
  await until("sent", has(guestPage, "#status", "in the queue"));
});
await check("remove, undo, hide, close and the line on the TV, for real", async () => {
  await hostPage.waitForTimeout(500);
  await hostPage.getByRole("button", { name: "Remove" }).click();
  const ms = await until("it to go", async () => !(await has(tv, ".set:not(.out)", "trifle")()));
  console.log(`      left the TV in ${ms} ms`);
  assert.ok(ms < 1000);
  await hostPage.getByRole("button", { name: "Undo" }).click();
  await until("it back", has(tv, ".set:not(.out)", "trifle"));
  await hostPage.getByRole("button", { name: "Hide the wall" }).click();
  await until("holding screen", has(tv, ".set:not(.out)", "Back in a moment"));
  await hostPage.getByRole("button", { name: /Wall hidden/ }).click();
  await until("messages again", has(tv, ".set:not(.out)", "trifle"));
  await hostPage.locator("#prompt").fill("Pizza's here");
  await hostPage.locator("#savePrompt").click();
  await until("the line", has(tv, "#prompt", "Pizza's here"));
  await hostPage.getByRole("button", { name: "Stop new messages" }).click();
  await until("closed", has(tv, "#cta", "Posting is closed"));
  await guestPage.reload();
  await until("closed on the phone", has(guestPage, "#send", "Posting is closed"));
  await hostPage.getByRole("button", { name: /Posting stopped/ }).click();
});
await check("with no signal the host is told, and nothing is saved up to fire later", async () => {
  await hostContext.setOffline(true);
  await until("reconnecting", has(hostPage, "#connection", "Reconnecting"), 90_000);
  await hostPage.getByRole("button", { name: "Hide the wall" }).click();
  await until("a clear message", has(hostPage, "#problem", "No signal"));
  assert.equal(await hostPage.locator("#wallHidden").getAttribute("aria-pressed"), "false");
  await hostContext.setOffline(false);
  await until("live again", has(hostPage, "#connection", "Live"), 90_000);
  assert.notEqual((await db("GET", "settings/wallHidden")).value, true);
});
await check("64 guests post in 20 seconds: none lost, none doubled, all shown within 4 minutes", async () => {
  await reset();
  await yes(db("PATCH", "settings", { closed: false }, host));
  // Watch the stage from the start: the first few get their turn while others are still typing.
  await tv.evaluate(() => {
    window.shownNew = [];
    new MutationObserver((changes) => changes.forEach((c) => c.addedNodes.forEach((set) =>
      set.querySelectorAll(".new .text").forEach((t) => window.shownNew.push(t.textContent))))).observe(document.querySelector("#stage"), { childList: true });
  });
  await Promise.all(Array.from({ length: 64 }, async (_, i) => {
    await new Promise((r) => setTimeout(r, Math.random() * 20_000));
    const send = () => db("PUT", `confessions/guest${i}`, { text: `Guest number ${i} says hello`, createdAt: now });
    await send();
    if (i % 3 === 0) await send(); // a phone on bad signal tries again
  }));
  await until("the host's count", has(hostPage, "#total", "64 messages"));
  await until("everyone to get a turn on the TV", async () => (await tv.evaluate(() => new Set(window.shownNew).size)) === 64, 220_000);
  assert.equal(await tv.evaluate(() => window.shownNew.length), 64, "nobody is new twice");
});
await check("the TV keeps going without internet and catches up afterwards", async () => {
  await laptop.setOffline(true);
  const before = await tv.locator(".set:not(.out)").textContent();
  await until("the next message", async () => (await tv.locator(".set:not(.out)").textContent()) !== before, 25_000);
  await yes(db("PUT", "confessions/offline", { text: "sent while the TV was offline", createdAt: now }));
  await laptop.setOffline(false);
  await until("it to catch up", has(tv, ".set:not(.out)", "sent while the TV was offline"), 90_000);
});
await check("no script errors, and nothing tried to reach the live database", () => assert.deepEqual(errors, []));

await browser.close();
server.close();
console.log(`\n${passed} passed`);
