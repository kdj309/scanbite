/**
 * The app's English text, by screen. Hindi and Kannada (hi.ts, kn.ts) must
 * have every key; they're AI drafts until native speakers check them.
 * Product names and ingredients are never translated (shown as printed).
 */
export const en = {
  common: {
    close: "Close",
  },
  language: {
    choose: "Choose your language",
    fromPhone: "Picked from your phone. Change it any time.",
    continue: "Continue",
    row: "Language",
    asPrinted: "Product names and ingredients stay as printed.",
  },
  welcome: {
    title: "Hi, I’m Bitey!",
    body: "I read food labels so you don’t have to, and I check them for everyone you shop for.",
    setUp: "Let’s set up my family",
    justScan: "I’ll just scan for now",
    signIn: "Used ScanBite before? Sign in",
  },
} as const;
