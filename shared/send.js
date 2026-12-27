// What a guest's phone uses. Plain web requests, so phones never hold one of
// the 100 connections the free plan allows, and never sign in.
import { DEMO, firebaseConfig } from "./config.js";

const base = firebaseConfig.databaseURL;

async function request(path, options = {}) {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), 10000);
  try {
    return await fetch(`${base}/${path}`, { ...options, signal: timeout.signal });
  } finally {
    clearTimeout(timer);
  }
}

const live = {
  async getSettings() {
    const response = await request("settings.json");
    if (!response.ok) throw new Error(`settings ${response.status}`);
    return (await response.json()) ?? {};
  },

  // true: saved. false: Firebase refused it. Throws if there was no clear answer.
  async send(id, text) {
    const response = await request(`confessions/${id}.json?print=silent`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, createdAt: { ".sv": "timestamp" } })
    });
    if (response.ok) return true;
    if ([400, 401, 403].includes(response.status)) return false;
    throw new Error(`send ${response.status}`);
  }
};

const demo = async () => (await import("../dev/demo.js")).guest;

// The demo loads inside a function: an await out here would stop the whole
// page from loading on iPhones older than iOS 15.
export const guest = DEMO
  ? {
      getSettings: async () => (await demo()).getSettings(),
      send: async (id, text) => (await demo()).send(id, text)
    }
  : live;
