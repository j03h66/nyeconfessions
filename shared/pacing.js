// Decides what the TV shows and for how long. No page code in here, so the
// tests can run a whole party in a moment. All times are milliseconds.
import { visibleLength } from "./text.js";

export const PACE = {
  newest: 50,         // most repeats come from this many recent messages
  few: 5,             // below this, messages stay up longer
  fewMs: 20_000,
  inviteMs: 10_000,
  busy: 5,            // more than this waiting: speed up
  rush: 10,           // more than this waiting: three at once
  rushMs: 8_000,
  giveWayMs: 3_000    // a repeat gives way to a new message after this
};

export function readingMs(text) {
  return Math.min(12_000, Math.max(5_000, 4_000 + 35 * visibleLength(text)));
}

export function createWall({ random = Math.random } = {}) {
  const wall = new Map();      // id -> message on the wall
  const timesShown = new Map(); // id -> count, kept even while a message is removed
  const lastShown = new Map(); // id -> when
  let queue = [];              // ids of new messages, oldest first
  let current = null;
  let ready = false;
  let turn = 0;
  let clock = 0;

  const count = (id) => timesShown.get(id) ?? 0;

  // Give it every message that may be on screen. Call it on every change.
  function sync(list) {
    const ordered = [...list].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
    const lowest = wall.size ? Math.min(...[...wall.keys()].map(count)) : 0;
    const present = new Set();
    for (const message of ordered) {
      present.add(message.id);
      if (!wall.has(message.id)) {
        const seenBefore = timesShown.has(message.id);
        // Start level with the rest, or it would be repeated until it caught up.
        timesShown.set(message.id, Math.max(lowest, count(message.id)));
        if (ready && !seenBefore) queue.push(message.id);
      }
      wall.set(message.id, message);
    }
    for (const id of [...wall.keys()]) if (!present.has(id)) wall.delete(id);
    // A new message that was removed before its turn, then put back, is still new.
    for (const id of queue) if (!present.has(id)) timesShown.delete(id);
    queue = queue.filter((id) => present.has(id));
    ready = true;
  }

  // Returns what to show when it changes, or null to leave the screen alone.
  function tick(now) {
    if (!ready) return null;
    clock = now;
    if (!current) return advance();

    if (current.messages.length) {
      const left = current.messages.filter((m) => wall.has(m.id));
      if (!left.length) return advance();
      if (left.length < current.messages.length) {
        current = { ...current, messages: left };
        return { ...current, trimmed: true };
      }
    }
    const elapsed = now - current.startedAt;
    if (current.kind === "empty") return wall.size ? advance() : null;
    if (queue.length && elapsed >= current.leastMs) return advance();
    return elapsed >= current.ms ? advance() : null;
  }

  // Something else took over the screen. A new message that was cut short goes again.
  function interrupt(now) {
    if (current?.isNew && now - current.startedAt < current.leastMs) {
      queue.unshift(...current.messages.map((m) => m.id).filter((id) => wall.has(id)));
    }
    current = null;
  }

  function advance() {
    const previous = current;
    current = { ...pick(previous), startedAt: clock };
    for (const { id } of current.messages) {
      timesShown.set(id, count(id) + 1);
      lastShown.set(id, clock);
    }
    return current;
  }

  function pick(previous) {
    if (queue.length > PACE.rush) {
      const messages = queue.splice(0, 3).map((id) => wall.get(id));
      return { kind: "messages", messages, isNew: true, ms: PACE.rushMs, leastMs: PACE.rushMs };
    }
    if (queue.length) {
      const message = wall.get(queue.shift());
      let ms = readingMs(message.text);
      if (queue.length >= PACE.busy) ms = Math.max(4_000, ms * 0.7);
      const stay = wall.size < PACE.few ? PACE.fewMs : ms;
      return { kind: "messages", messages: [message], isNew: true, ms: stay, leastMs: ms };
    }
    if (!wall.size) {
      return { kind: "empty", messages: [], isNew: false, ms: Infinity, leastMs: 0 };
    }
    const few = wall.size < PACE.few;
    if (few && previous?.kind === "messages") {
      return { kind: "invite", messages: [], isNew: false, ms: PACE.inviteMs, leastMs: 1_000 };
    }
    const message = pickRepeat(previous);
    const ms = few ? PACE.fewMs : readingMs(message.text);
    return { kind: "messages", messages: [message], isNew: false, ms, leastMs: PACE.giveWayMs };
  }

  function pickRepeat(previous) {
    const ordered = [...wall.values()];
    ordered.sort((a, b) => b.createdAt - a.createdAt);
    const recent = ordered.slice(0, PACE.newest);
    const older = ordered.slice(PACE.newest);
    turn += 1;
    let pool = turn % 4 === 0 && older.length ? older : recent;
    if (pool.length > 1 && previous?.messages.length) {
      const justShown = new Set(previous.messages.map((m) => m.id));
      const others = pool.filter((m) => !justShown.has(m.id));
      if (others.length) pool = others;
    }
    const fewest = Math.min(...pool.map((m) => count(m.id)));
    const candidates = pool
      .filter((m) => count(m.id) === fewest)
      .sort((a, b) => (lastShown.get(a.id) ?? 0) - (lastShown.get(b.id) ?? 0))
      .slice(0, 5);
    return candidates[Math.floor(random() * candidates.length)];
  }

  return {
    sync,
    tick,
    interrupt,
    get waiting() { return queue.length; },
    get total() { return wall.size; }
  };
}

// What the midnight countdown should be doing with this long left.
export function midnightPhase(msLeft) {
  if (msLeft > 600_000 || msLeft <= -30_000) return { phase: "none" };
  if (msLeft <= 0) return { phase: "party" };
  const seconds = Math.ceil(msLeft / 1000);
  if (seconds <= 10) return { phase: "count", label: String(seconds) };
  return { phase: "soon", label: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` };
}
