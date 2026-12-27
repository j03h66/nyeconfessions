import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "acorn";
import { createWall, midnightPhase, readingMs } from "../shared/pacing.js";
import { clean, visibleLength } from "../shared/text.js";

const msg = (n, text = `message number ${n}`) => ({ id: `m${n}`, text, createdAt: n });
const many = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => msg(from + i));

// Runs the wall for a while and records everything it put on screen.
function run(wall, from, to, onStep) {
  const shows = [];
  for (let now = from; now <= to; now += 250) {
    onStep?.(now);
    const show = wall.tick(now);
    if (show && !show.trimmed) shows.push(show);
  }
  return shows;
}
const ids = (shows) => shows.flatMap((s) => s.messages.map((m) => m.id));

test("reading time follows the pacing table", () => {
  assert.equal(readingMs("hi"), 5000);
  assert.equal(readingMs("x".repeat(100)), 7500);
  assert.equal(readingMs("x".repeat(220)), 11700);
});

test("a screenful of family emoji does not hold the TV for a minute", () => {
  assert.ok(readingMs("👨‍👩‍👧‍👦".repeat(220)) <= 12_000);
});

test("everything the guest page loads can be read by phones from 2020", () => {
  const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const pageScript = /<script type="module">([\s\S]*?)<\/script>/.exec(read("index.html"))[1];
  for (const source of [pageScript, ...["shared/config.js", "shared/text.js", "shared/send.js"].map(read)]) {
    parse(source, { ecmaVersion: 2020, sourceType: "module" }); // throws on anything newer
  }
});

test("an empty wall invites people, then shows the first message at once", () => {
  const wall = createWall();
  assert.equal(wall.tick(0), null, "nothing until the first load");
  wall.sync([]);
  assert.equal(wall.tick(0).kind, "empty");
  wall.sync([msg(1)]);
  const show = wall.tick(250);
  assert.equal(show.messages[0].id, "m1");
  assert.equal(show.isNew, true);
});

test("messages already there when the TV starts are not called new", () => {
  const wall = createWall();
  wall.sync(many(1, 30));
  assert.equal(wall.waiting, 0);
  assert.equal(wall.tick(0).isNew, false);
});

test("messages that arrive close together each get their full time, in order", () => {
  const wall = createWall();
  wall.sync(many(1, 10));
  wall.tick(0);
  wall.sync(many(1, 13));
  const shows = run(wall, 3000, 20000).filter((s) => s.isNew);
  assert.deepEqual(ids(shows), ["m11", "m12", "m13"]);
  assert.ok(shows[1].startedAt - shows[0].startedAt >= 5000);
  assert.ok(shows[2].startedAt - shows[1].startedAt >= 5000);
});

test("a repeat gives way to a new message after 3 seconds, not before", () => {
  const wall = createWall();
  wall.sync(many(1, 10));
  wall.tick(0);
  wall.sync(many(1, 11));
  assert.equal(wall.tick(2750), null);
  assert.equal(wall.tick(3000).messages[0].id, "m11");
});

test("a quiet wall does not loop the same joke every few seconds", () => {
  const wall = createWall();
  wall.sync([msg(1)]);
  const shows = run(wall, 0, 60 * 60 * 1000);
  const jokes = shows.filter((s) => s.kind === "messages");
  assert.ok(jokes.length <= 121, `shown ${jokes.length} times in an hour`);
  assert.ok(shows.some((s) => s.kind === "invite"));
});

test("when all 64 guests post at midnight it clears in about 3 minutes", () => {
  const wall = createWall();
  wall.sync(many(1, 100));
  wall.tick(0);
  wall.sync(many(1, 164));
  const shows = run(wall, 250, 6 * 60 * 1000).filter((s) => s.isNew);
  assert.equal(new Set(ids(shows)).size, 64, "everyone gets a turn");
  assert.equal(ids(shows).length, 64, "nobody gets two");
  assert.equal(shows[0].messages.length, 3);
  const last = shows.at(-1).startedAt / 1000;
  assert.ok(last < 200, `last one shown after ${last}s`);
});

test("a removed message leaves the screen straight away", () => {
  const wall = createWall();
  wall.sync(many(1, 10));
  const first = wall.tick(0).messages[0].id;
  wall.sync(many(1, 10).filter((m) => m.id !== first));
  const next = wall.tick(250);
  assert.ok(next && next.messages[0].id !== first);
});

test("removing one of three leaves the other two up", () => {
  const wall = createWall();
  wall.sync(many(1, 10));
  wall.tick(0);
  wall.sync(many(1, 30));
  const trio = wall.tick(3000);
  assert.equal(trio.messages.length, 3);
  const gone = trio.messages[1].id;
  wall.sync(many(1, 30).filter((m) => m.id !== gone));
  const show = wall.tick(3250);
  assert.equal(show.trimmed, true);
  assert.equal(show.messages.length, 2);
});

test("undo puts a shown message back without calling it new", () => {
  const wall = createWall();
  wall.sync(many(1, 6));
  const first = wall.tick(0).messages[0].id;
  wall.sync(many(1, 6).filter((m) => m.id !== first));
  wall.tick(250);
  wall.sync(many(1, 6));
  assert.equal(wall.waiting, 0);
});

test("undo on a message that never got its turn still counts as new", () => {
  const wall = createWall();
  wall.sync(many(1, 6));
  wall.tick(0);
  wall.sync(many(1, 7));
  wall.sync(many(1, 6));
  assert.equal(wall.waiting, 0);
  wall.sync(many(1, 7));
  assert.equal(wall.waiting, 1);
});

test("a latecomer is not repeated over and over to catch up", () => {
  const wall = createWall();
  wall.sync(many(1, 20));
  run(wall, 0, 30 * 60 * 1000);
  wall.sync(many(1, 21));
  const shows = run(wall, 30 * 60 * 1000 + 250, 40 * 60 * 1000);
  const times = ids(shows).filter((id) => id === "m21").length;
  assert.ok(times <= 7, `shown ${times} times in ten minutes`);
});

test("late in the night three in four repeats are recent, and old ones still appear", () => {
  const wall = createWall();
  wall.sync(many(1, 300));
  const shown = ids(run(wall, 0, 60 * 60 * 1000));
  const recent = shown.filter((id) => Number(id.slice(1)) > 250).length / shown.length;
  assert.ok(recent > 0.7 && recent < 0.8, `${recent}`);
});

test("never shows the same message twice in a row", () => {
  const wall = createWall();
  wall.sync(many(1, 6));
  const shown = ids(run(wall, 0, 20 * 60 * 1000));
  shown.forEach((id, i) => assert.notEqual(id, shown[i + 1]));
});

test("a new message cut off by the countdown gets another go", () => {
  const wall = createWall();
  wall.sync(many(1, 6));
  wall.tick(0);
  wall.sync(many(1, 7));
  assert.equal(wall.tick(3000).messages[0].id, "m7");
  wall.interrupt(4000);
  assert.equal(wall.tick(45000).messages[0].id, "m7");
});

test("midnight phases", () => {
  assert.equal(midnightPhase(601_000).phase, "none");
  assert.deepEqual(midnightPhase(600_000), { phase: "soon", label: "10:00" });
  assert.deepEqual(midnightPhase(65_000), { phase: "soon", label: "1:05" });
  assert.deepEqual(midnightPhase(10_000), { phase: "count", label: "10" });
  assert.deepEqual(midnightPhase(1), { phase: "count", label: "1" });
  assert.equal(midnightPhase(0).phase, "party");
  assert.equal(midnightPhase(-29_999).phase, "party");
  assert.equal(midnightPhase(-30_000).phase, "none");
});

test("text is tidied without breaking emoji", () => {
  assert.equal(clean("  one\n\ntwo\tthree "), "one two three");
  assert.equal(clean("abc\u202Edef"), "abcdef");
  assert.equal(clean("👨‍👩‍👧‍👦 👍🏽 1️⃣ 🏴󠁧󠁢󠁷󠁬󠁳󠁿"), "👨‍👩‍👧‍👦 👍🏽 1️⃣ 🏴󠁧󠁢󠁷󠁬󠁳󠁿");
  assert.equal(visibleLength("👨‍👩‍👧‍👦👍🏽"), 2);
  assert.ok([...clean("Z" + "\u0335".repeat(60))].length <= 6);
  assert.equal(clean("\n \n"), "");
});
