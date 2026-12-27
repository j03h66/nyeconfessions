// Takes pictures of every TV state into shots/. Usage: node tests/shots.mjs [look] [width]
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { serve } from "../dev/serve.mjs";
import { TEXTS } from "./texts.mjs";

const looks = process.argv[2] ? [process.argv[2]] : ["slips", "gilt", "marquee"];
const width = Number(process.argv[3]) || 1920;
const only = process.argv[4]?.split(",");
mkdirSync("shots", { recursive: true });
const server = await serve();
const base = `http://localhost:${server.address().port}`;
const browser = await chromium.launch();


for (const look of looks) {
  const context = await browser.newContext({ viewport: { width, height: Math.round(width * 9 / 16) } });
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log(`[${look}] PAGE ERROR`, e.message));
  page.on("console", (m) => m.type() === "error" && console.log(`[${look}] console:`, m.text()));
  const snap = async (name) => { await page.waitForTimeout(1100); await page.screenshot({ path: `shots/${look}-${name}-${width}.png` }); };
  const wants = (name) => !only || only.includes(name);
  const load = async (confessions, settings = {}, query = "") => {
    await page.goto(`${base}/blank`);
    await page.evaluate(([c, s]) => localStorage.setItem("party-wall-demo", JSON.stringify({ confessions: c, hidden: {}, settings: s })), [confessions, settings]);
    await page.goto(`${base}/tv.html?demo&look=${look}${query}`);
    await page.waitForFunction(() => window.wallDebug);
  };
  const add = (texts) => page.evaluate((list) => {
    const data = JSON.parse(localStorage.getItem("party-wall-demo"));
    list.forEach((text, i) => { data.confessions[`n${Date.now()}${i}`] = { text, createdAt: Date.now() + i }; });
    localStorage.setItem("party-wall-demo", JSON.stringify(data));
    dispatchEvent(new StorageEvent("storage", { key: "party-wall-demo" }));
  }, texts);

  if (wants("empty")) { await load({}); await snap("empty"); }
  for (const [name, text] of Object.entries(TEXTS)) {
    if (!wants(name)) continue;
    await load({}, name === "medium" ? { prompt: "Worst decision of 2026?" } : {});
    await add([text]);
    await snap(name);
  }
  if (wants("trio")) {
    const old = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`o${i}`, { text: `Old message ${i}`, createdAt: i + 1 }]));
    await load(old, { prompt: "What are you leaving behind in 2026?" });
    await add([TEXTS.medium, TEXTS.short, TEXTS.long, ...Array.from({ length: 12 }, (_, i) => `Another one ${i}`)]);
    await page.waitForTimeout(3300);
    await snap("trio");
  }
  if (wants("repeat")) { await load({ a: { text: TEXTS.medium, createdAt: 1 } }, {}, "&midnight=272"); await snap("repeat"); }
  if (wants("hidden")) { await load({ a: { text: "x", createdAt: 1 } }, { wallHidden: true }); await snap("hidden"); }
  if (wants("count")) { await load({ a: { text: "x", createdAt: 1 } }, {}, "&midnight=9"); await snap("count"); }
  if (wants("party")) { await load({ a: { text: "x", createdAt: 1 } }, {}, "&midnight=1"); await page.waitForTimeout(2500); await snap("party"); }
  await context.close();
}
await browser.close();
server.close();
