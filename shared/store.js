// What the TV and the host page use: a live connection, signed in as the host.
import { DEMO, firebaseConfig } from "./config.js";

const SDK = "https://www.gstatic.com/firebasejs/10.14.1";

export async function openStore() {
  if (DEMO) return (await import("../dev/demo.js")).openStore();

  const [appSdk, authSdk, dbSdk] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-database.js`)
  ]);
  const app = appSdk.initializeApp(firebaseConfig);
  const auth = authSdk.getAuth(app);
  const db = dbSdk.getDatabase(app);
  const at = (path) => dbSdk.ref(db, path);

  let clockOffset = 0;
  dbSdk.onValue(at(".info/serverTimeOffset"), (snap) => { clockOffset = snap.val() || 0; });

  return {
    // The time according to Firebase, not this device.
    now: () => Date.now() + clockOffset,

    // Calls back with the host's user, or null. Guests of the old site may
    // still have an anonymous sign-in saved; that does not count.
    onUser: (callback) =>
      authSdk.onAuthStateChanged(auth, (user) => callback(user && !user.isAnonymous ? user : null)),
    signIn: (email, password) => authSdk.signInWithEmailAndPassword(auth, email, password),
    signOut: () => authSdk.signOut(auth),

    // onData gets { messages, settings } on every change, once all of it has loaded.
    watch({ onData, onConnection, onDenied }) {
      const parts = {};
      const update = () => {
        if (!("confessions" in parts && "hidden" in parts && "settings" in parts)) return;
        const hidden = parts.hidden ?? {};
        const messages = Object.entries(parts.confessions ?? {})
          .filter(([, value]) => typeof value?.text === "string")
          .map(([id, value]) => ({
            id,
            text: value.text,
            createdAt: Number(value.createdAt) || 0,
            hidden: hidden[id] === true
          }));
        onData({ messages, settings: parts.settings ?? {} });
      };
      const stops = ["confessions", "hidden", "settings"].map((name) =>
        dbSdk.onValue(at(name), (snap) => { parts[name] = snap.val(); update(); }, onDenied));
      stops.push(dbSdk.onValue(at(".info/connected"), (snap) => onConnection?.(snap.val() === true)));
      return () => stops.forEach((stop) => stop());
    },

    hide: (id) => dbSdk.set(at(`hidden/${id}`), true),
    unhide: (id) => dbSdk.remove(at(`hidden/${id}`)),
    setSettings: (changes) => dbSdk.update(at("settings"), changes),
    deleteAll: () => dbSdk.update(at("/"), { confessions: null, hidden: null })
  };
}
