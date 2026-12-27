import { test as base, expect } from "@playwright/test";
import { TEXTS } from "./texts.mjs";

const PHONE = { width: 390, height: 844 };
const TV = { width: 1920, height: 1080 };

// Any script error on any page fails the test.
const test = base.extend({
  errors: [async ({ context }, use) => {
    const errors = [];
    context.on("weberror", (e) => errors.push(e.error().message));
    await use(errors);
    expect(errors).toEqual([]);
  }, { auto: true }]
});

async function open(context, path, size) {
  const page = await context.newPage();
  await page.setViewportSize(size);
  await page.goto(path);
  return page;
}
const post = async (guest, text) => {
  await guest.locator("#text").fill(text);
  await guest.locator("#send").click();
};
const onTv = (tv) => tv.locator(".set:not(.out)");
const hostRow = (host, text) => host.locator("#list li", { hasText: text });

test.describe("all three pages together", () => {
  test("a message goes phone to TV, and the host can remove it and undo", async ({ context }) => {
    const tv = await open(context, "/tv.html?demo=empty", TV);
    const guest = await open(context, "/?demo=empty", PHONE);
    const host = await open(context, "/admin.html?demo=empty", PHONE);
    await expect(onTv(tv)).toContainText("Be the first");

    await post(guest, "I ate the last mince pie");
    await expect(guest.locator("#status")).toHaveText("It's in the queue for the TV.");
    await expect(guest.locator("#text")).toHaveValue("");
    await expect(onTv(tv)).toContainText("I ate the last mince pie", { timeout: 2000 });
    await expect(onTv(tv).locator(".tag")).toBeVisible();

    await hostRow(host, "mince pie").getByRole("button", { name: "Remove" }).click();
    await expect(onTv(tv)).not.toContainText("mince pie", { timeout: 1000 });
    await hostRow(host, "mince pie").getByRole("button", { name: "Undo" }).click();
    await expect(onTv(tv)).toContainText("mince pie", { timeout: 5000 });
    await expect(onTv(tv).locator(".new")).toHaveCount(0);
  });

  test("hide the wall takes everything down and brings it back", async ({ context }) => {
    const tv = await open(context, "/tv.html?demo", TV);
    const host = await open(context, "/admin.html?demo", PHONE);
    await host.getByRole("button", { name: "Hide the wall" }).click();
    await expect(tv.locator("#stage")).toHaveText(/^\s*Back in a moment/, { timeout: 1500 });
    await expect(tv.locator("#stage .card")).toHaveCount(1);
    await host.getByRole("button", { name: /Wall hidden/ }).click();
    await expect(onTv(tv)).not.toContainText("Back in a moment", { timeout: 1500 });
    await expect(onTv(tv).locator(".card")).toHaveCount(1);
  });

  test("stopping new messages closes the phone page and keeps what was typed", async ({ context }) => {
    const host = await open(context, "/admin.html?demo", PHONE);
    const guest = await open(context, "/?demo", PHONE);
    await guest.locator("#text").fill("half a confession");
    await host.getByRole("button", { name: "Stop new messages" }).click();
    await guest.locator("#send").click(); // this phone doesn't know yet
    await expect(guest.locator("#status")).toContainText("Posting is closed for now");
    await expect(guest.locator("#text")).toHaveValue("half a confession");
    await expect(guest.locator("#send")).toBeDisabled();
    await expect(hostRow(host, "half a confession")).toHaveCount(0);
    await guest.reload();
    await expect(guest.locator("#send")).toHaveText("Posting is closed for now");
    await expect(guest.locator("#text")).toHaveValue("half a confession");
  });

  test("the host's line shows on the TV and on phones", async ({ context }) => {
    const tv = await open(context, "/tv.html?demo", TV);
    const host = await open(context, "/admin.html?demo", PHONE);
    await host.locator("#prompt").fill("Pizza's here");
    await host.getByRole("button", { name: "Show" , exact: true }).click();
    await expect(tv.locator("#prompt")).toHaveText("Pizza's here");
    const guest = await open(context, "/?demo", PHONE);
    await expect(guest.locator("h1")).toHaveText("Pizza's here");
    await host.locator("#prompt").fill("");
    await host.getByRole("button", { name: "Show", exact: true }).click();
    await expect(tv.locator("#prompt")).toBeHidden();
  });

  test("a message arriving does not wipe what the host is typing", async ({ context }) => {
    const host = await open(context, "/admin.html?demo", PHONE);
    const guest = await open(context, "/?demo", PHONE);
    await host.locator("#prompt").fill("Half typed");
    await host.locator("#prompt").blur();
    await post(guest, "bad timing");
    await expect(hostRow(host, "bad timing")).toHaveCount(1);
    await expect(host.locator("#prompt")).toHaveValue("Half typed");
  });

  test("a 60 character line is not cut off on the TV", async ({ context }) => {
    const tv = await open(context, "/tv.html?demo", TV);
    const host = await open(context, "/admin.html?demo", PHONE);
    await host.locator("#prompt").fill("What is the one thing you would never tell your own mother??");
    await host.locator("#savePrompt").click();
    await expect(tv.locator("#prompt")).toContainText("mother??");
    expect(await tv.locator("#prompt").evaluate((p) => p.scrollWidth - p.clientWidth)).toBeLessThanOrEqual(0);
  });

  test("the TV still runs if the QR code can't be drawn", async ({ context }) => {
    await context.route(/qrcode/, (route) => route.abort());
    const tv = await open(context, "/tv.html?demo", TV);
    await expect(onTv(tv).locator(".card")).toHaveCount(1);
    await expect(tv.locator("#address")).toBeVisible();
  });

  test("a covered TV window saves new messages until it can be seen again", async ({ context }) => {
    const tv = await open(context, "/tv.html?demo=empty", TV);
    const guest = await open(context, "/?demo=empty", PHONE);
    const cover = (hidden) => tv.evaluate((h) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
    await expect(onTv(tv)).toContainText("Be the first");
    await cover(true);
    await post(guest, "sent while covered");
    await tv.waitForTimeout(1500);
    await expect(onTv(tv)).not.toContainText("sent while covered");
    await cover(false);
    await expect(onTv(tv)).toContainText("sent while covered", { timeout: 1500 });
    await expect(onTv(tv).locator(".new")).toHaveCount(1);
  });

  test("delete all asks first", async ({ context }) => {
    const tv = await open(context, "/tv.html?demo", TV);
    const host = await open(context, "/admin.html?demo", PHONE);
    await host.getByText("Set up and clear").click();
    await host.getByRole("button", { name: "Delete all messages" }).click();
    await host.getByRole("button", { name: "Keep them" }).click();
    await expect(host.locator("#list li")).toHaveCount(11);
    await host.getByRole("button", { name: "Delete all messages" }).click();
    await host.getByRole("button", { name: "Delete all", exact: true }).click();
    await expect(host.locator("#list li")).toHaveCount(0);
    await expect(onTv(tv)).toContainText("Be the first", { timeout: 1500 });
  });

  test("code in a message is shown as text and never runs", async ({ context }) => {
    const tv = await open(context, "/tv.html?demo=empty", TV);
    const host = await open(context, "/admin.html?demo=empty", PHONE);
    const guest = await open(context, "/?demo=empty", PHONE);
    const nasty = `<img src=x onerror="document.title='broken'"><b>hi</b>`;
    await post(guest, nasty);
    await expect(onTv(tv).locator(".text")).toHaveText(nasty);
    await expect(hostRow(host, "onerror")).toHaveCount(1);
    expect(await tv.locator("#stage img, #stage b").count()).toBe(0);
    expect(await tv.title()).not.toBe("broken");
  });

  test("midnight: countdown, party, then a message sent meanwhile gets its turn", async ({ context }) => {
    const tv = await open(context, "/tv.html?demo&midnight=13", TV);
    const guest = await open(context, "/?demo", PHONE);
    await expect(tv.locator("#soon")).toBeVisible();
    await expect(tv.locator("#finale .big")).toHaveText("9", { timeout: 6000 });
    await post(guest, "sent during the countdown");
    await expect(tv.locator("#finale .big")).toHaveText("Happy New Year", { timeout: 12000 });
    await expect(tv.locator("#finale")).toBeHidden({ timeout: 32000 });
    await expect(onTv(tv)).toContainText("sent during the countdown", { timeout: 2000 });
  });
});

test.describe("a guest's phone and the real Firebase address", () => {
  const FIREBASE = /firebasedatabase\.app/;

  // Stands in for Firebase. `replies` are used up in order by each send.
  async function phone(context, replies, settings = {}) {
    const sends = [];
    await context.route(FIREBASE, async (route) => {
      const request = route.request();
      if (request.url().includes("/settings.json")) return route.fulfill({ json: settings });
      if (request.method() !== "PUT") return route.fulfill({ status: 200 });
      sends.push({ url: request.url(), body: request.postDataJSON() });
      const reply = replies.length > 1 ? replies.shift() : replies[0];
      return reply === "drop" ? route.abort() : route.fulfill({ status: reply, body: "" });
    });
    return { page: await open(context, "/", PHONE), sends };
  }

  test("sends one plain request, with no sign-in and no Firebase code loaded", async ({ context }) => {
    const outside = [];
    context.on("request", (r) => { if (!r.url().startsWith("http://localhost")) outside.push(r.url()); });
    const { page, sends } = await phone(context, [204]);
    await post(page, "  hello\n\nthere  ");
    await expect(page.locator("#status")).toHaveText("It's in the queue for the TV.");
    expect(sends).toHaveLength(1);
    expect(sends[0].url).toMatch(/\/confessions\/[0-9a-f-]{32,36}\.json\?print=silent$/);
    expect(sends[0].body).toEqual({ text: "hello there", createdAt: { ".sv": "timestamp" } });
    expect(outside.every((url) => FIREBASE.test(url))).toBe(true);
  });

  test("lost signal: keeps trying with the same ID until it goes", async ({ context }) => {
    const { page, sends } = await phone(context, ["drop", 204]);
    await post(page, "bad signal");
    await expect(page.locator("#status")).toContainText("No signal. Still trying");
    await expect(page.locator("#text")).toHaveValue("bad signal");
    await expect(page.locator("#status")).toHaveText("It's in the queue for the TV.", { timeout: 6000 });
    expect(sends).toHaveLength(2);
    expect(sends[1].url).toBe(sends[0].url);
  });

  test("the answer got lost but the message arrived: counts as sent, not an error", async ({ context }) => {
    const { page } = await phone(context, ["drop", 401]);
    await post(page, "arrived the first time");
    await expect(page.locator("#status")).toHaveText("It's in the queue for the TV.", { timeout: 6000 });
  });

  test("posting closed during a retry: doesn't claim it was sent, and never posts twice", async ({ context }) => {
    const settings = {};
    const { page, sends } = await phone(context, ["drop", 401, 204], settings);
    await post(page, "caught out");
    await expect(page.locator("#status")).toContainText("Still trying");
    settings.closed = true;
    await expect(page.locator("#status")).toContainText("Posting is closed", { timeout: 6000 });
    await expect(page.locator("#text")).toHaveValue("caught out");
    settings.closed = false;
    await page.evaluate(() => dispatchEvent(new Event("online")));
    await expect(page.locator("#send")).toBeEnabled();
    await page.locator("#send").click();
    await expect(page.locator("#status")).toHaveText("It's in the queue for the TV.");
    expect(new Set(sends.map((s) => s.url)).size, "same ID every time").toBe(1);
  });

  test("the page notices by itself when posting opens again", async ({ context }) => {
    const settings = { closed: true };
    await context.addInitScript(() => { const real = setInterval; window.setInterval = (f, ms) => real(f, ms > 5000 ? 1000 : ms); });
    const { page } = await phone(context, [204], settings);
    await page.locator("#text").fill("waiting");
    await expect(page.locator("#send")).toHaveText("Posting is closed for now");
    settings.closed = false;
    await expect(page.locator("#send")).toHaveText("Send to the TV", { timeout: 5000 });
  });

  test("a phone clock that jumps back does not lock anyone out", async ({ context }) => {
    const { page } = await phone(context, [204]);
    await page.evaluate(() => localStorage.setItem("wall.sentAt", String(Date.now() + 600_000)));
    await page.reload();
    await page.locator("#text").fill("hello");
    await expect(page.locator("#send")).toBeEnabled({ timeout: 2000 });
  });

  test("a refresh while waiting for signal carries on with the same message", async ({ context }) => {
    const { page, sends } = await phone(context, ["drop", "drop", 204]);
    await post(page, "refreshed");
    await expect(page.locator("#status")).toContainText("Still trying");
    await page.reload();
    await expect(page.locator("#status")).toHaveText("It's in the queue for the TV.", { timeout: 8000 });
    expect(new Set(sends.map((s) => s.url)).size).toBe(1);
  });

  test("refused outright: says so and keeps the message", async ({ context }) => {
    const { page } = await phone(context, [401]);
    await post(page, "refused");
    await expect(page.locator("#status")).toContainText("didn't go through");
    await expect(page.locator("#text")).toHaveValue("refused");
    await expect(page.locator("#send")).toBeEnabled();
  });

  test("waits 30 seconds between messages, even after a refresh", async ({ context }) => {
    const { page } = await phone(context, [204]);
    await post(page, "first");
    await expect(page.locator("#send")).toHaveText(/Send another in (30|29|28)s/);
    await page.reload();
    await page.locator("#text").fill("second");
    await expect(page.locator("#send")).toHaveText(/Send another in 2\ds/);
    await expect(page.locator("#send")).toBeDisabled();
  });

  test("counts characters the way people see them", async ({ context }) => {
    const { page } = await phone(context, [204]);
    await page.locator("#text").fill("👨‍👩‍👧‍👦".repeat(3));
    await expect(page.locator("#count")).toHaveText("217");
    await page.locator("#text").fill("x".repeat(221));
    await expect(page.locator("#count")).toHaveText("-1");
    await expect(page.locator("#send")).toBeDisabled();
    await page.locator("#text").fill("   \n ");
    await expect(page.locator("#send")).toBeDisabled();
  });

  for (const width of [320, 390, 430]) {
    test(`fits a ${width} pixel phone with the keyboard up`, async ({ context }) => {
      const { page } = await phone(context, [204], { prompt: "W".repeat(60) });
      await page.setViewportSize({ width, height: 420 }); // what is left above a keyboard
      await expect(page.locator("h1")).toHaveText("W".repeat(60));
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });
  }
});

test.describe("TV layout", () => {
  // The TV laptop runs Chrome or Edge. Safari only matters on phones.
  test.skip(({ browserName }) => browserName !== "chromium");

  for (const [width, height] of [[1920, 1080], [3840, 2160], [1366, 768], [1024, 768]]) {
    test(`every kind of message fits at ${width}x${height}`, async ({ context }) => {
      for (const [name, text] of Object.entries(TEXTS)) {
        const tv = await open(context, "/blank", { width, height });
        await tv.evaluate((t) => localStorage.setItem("party-wall-demo", JSON.stringify({ confessions: { a: { text: t, createdAt: 1 } }, hidden: {}, settings: {} })), text);
        await tv.goto("/tv.html?demo");
        await expect(onTv(tv).locator(".text")).toHaveText(text);
        await tv.waitForTimeout(900); // the drop-in has finished
        const spill = await tv.evaluate(() => {
          const stage = document.querySelector("#stage").getBoundingClientRect();
          const card = document.querySelector(".set:not(.out) .card");
          const paper = card.getBoundingClientRect();
          const text = card.querySelector(".text");
          return {
            sides: Math.max(stage.left - paper.left, paper.right - stage.right),
            ends: Math.max(stage.top - paper.top, paper.bottom - stage.bottom),
            words: text.scrollWidth - text.clientWidth,
            size: parseFloat(getComputedStyle(text).fontSize) / Math.min(innerHeight, innerWidth * 9 / 16)
          };
        });
        const allowance = height * 0.02; // the slips are tilted a little
        expect(spill.sides, `${name} sides`).toBeLessThan(allowance);
        expect(spill.ends, `${name} ends`).toBeLessThan(allowance);
        expect(spill.words, `${name} words`).toBeLessThanOrEqual(1);
        expect(spill.size, `${name} is big enough to read`).toBeGreaterThan(0.034);
        await tv.close();
      }
    });
  }

  test("fireworks stop completely after a burst", async ({ context }) => {
    const tv = await open(context, "/tv.html?demo=empty", TV);
    const guest = await open(context, "/?demo=empty", PHONE);
    await post(guest, "bang");
    await tv.bringToFront();
    await expect.poll(() => tv.evaluate(() => window.wallDebug.sky.running)).toBe(true);
    await expect.poll(() => tv.evaluate(() => window.wallDebug.sky.running), { timeout: 8000 }).toBe(false);
  });
});
