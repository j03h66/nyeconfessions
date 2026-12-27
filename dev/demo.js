// A pretend Firebase that lives in this browser, used when the address has
// ?demo. Open the guest, TV and host pages in one browser and they talk to
// each other. Guests on the real address never load this file.
const KEY = "party-wall-demo";
const listeners = new Set();
const tellAll = () => listeners.forEach((listener) => listener());
addEventListener("storage", (event) => { if (event.key === KEY) tellAll(); });

const SAMPLES = [
  "I told everyone I made the trifle. It's from Tesco.",
  "I've been calling my neighbour Steve for three years. His name is Martin.",
  "Whoever brought the sausage rolls: marry me",
  "I still have my ex's Netflix and I've been rating everything one star",
  "I don't know the words to Auld Lang Syne. I have never known them. I just move my mouth.",
  "My New Year's resolution last year was to go to the gym. I drove past it twice.",
  "I'm the one who broke the garden chair. I put it back so somebody else would sit on it.",
  "🥳🥳🥳",
  "I accidentally liked a photo from 2014 at 3am and then, to make it look normal, I went through and liked every single photo from 2014. It took an hour. She has since blocked me. We work together. We sit next to each other.",
  "I hid in the bathroom for twenty minutes tonight because the dog was in there and he gets me",
  "2027 is the year I finally reply to that text"
];

const blank = () => ({ confessions: {}, hidden: {}, settings: {} });
function read() {
  const saved = localStorage.getItem(KEY);
  if (saved) return JSON.parse(saved);
  const data = blank();
  if (new URLSearchParams(location.search).get("demo") !== "empty") {
    SAMPLES.forEach((text, i) => {
      data.confessions[`sample${i}`] = { text, createdAt: Date.now() - (SAMPLES.length - i) * 240_000 };
    });
  }
  localStorage.setItem(KEY, JSON.stringify(data));
  return data;
}
function change(edit) {
  const data = read();
  edit(data);
  localStorage.setItem(KEY, JSON.stringify(data));
  tellAll();
}

export const guest = {
  getSettings: async () => read().settings,
  async send(id, text) {
    const data = read();
    if (data.settings.closed || data.confessions[id]) return false;
    change((d) => { d.confessions[id] = { text, createdAt: Date.now() }; });
    return true;
  }
};

export function openStore() {
  return {
    now: () => Date.now(),
    onUser: (callback) => { callback({ uid: "demo-host" }); },
    signIn: async () => {},
    signOut: async () => {},
    watch({ onData, onConnection }) {
      const update = () => {
        const { confessions, hidden, settings } = read();
        onData({
          messages: Object.entries(confessions).map(([id, m]) => ({ id, ...m, hidden: hidden[id] === true })),
          settings
        });
      };
      listeners.add(update);
      onConnection?.(true);
      update();
      return () => listeners.delete(update);
    },
    hide: async (id) => change((d) => { d.hidden[id] = true; }),
    unhide: async (id) => change((d) => { delete d.hidden[id]; }),
    setSettings: async (changes) => change((d) => { Object.assign(d.settings, changes); }),
    deleteAll: async () => change((d) => { d.confessions = {}; d.hidden = {}; })
  };
}
