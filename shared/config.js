// These Firebase settings are meant to be public. The host's password never goes in a file.
export const firebaseConfig = {
  apiKey: "AIzaSyDoDaVAnrd3QyL2LbiUeqx5mjBLNbBjS0g",
  authDomain: "nye-anoyn-confessions.firebaseapp.com",
  databaseURL: "https://nye-anoyn-confessions-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "nye-anoyn-confessions",
  storageBucket: "nye-anoyn-confessions.firebasestorage.app",
  messagingSenderId: "169533534328",
  appId: "1:169533534328:web:a60a84da949c6cc5417d8d"
};

export const MAX_LENGTH = 220;
export const COOLDOWN_MS = 30000;
export const PROMPT_LENGTH = 60;

// Midnight in the UK, which is on UTC in winter.
export const MIDNIGHT = Date.UTC(2027, 0, 1, 0, 0, 0);

// Add ?demo to any page to try it without Firebase. Open all three in one browser.
export const DEMO = new URLSearchParams(location.search).has("demo");
