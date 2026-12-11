"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

type Theme = "light" | "dark";
type Language = "en" | "or";

const ODIA: Record<string, string> = {
  "STUDY SPACE": "ଅଧ୍ୟୟନ ସ୍ଥାନ", Overview: "ସମୀକ୍ଷା", Reasoning: "ଯୁକ୍ତି", English: "ଇଂରାଜୀ", Odia: "ଓଡ଼ିଆ", Math: "ଗଣିତ", Computer: "କମ୍ପ୍ୟୁଟର", GK: "ସାଧାରଣ ଜ୍ଞାନ",
  Support: "ସହାୟତା", "Sign in": "ସାଇନ୍ ଇନ୍", Register: "ପଞ୍ଜୀକରଣ", "Sign out": "ସାଇନ୍ ଆଉଟ୍", Admin: "ପ୍ରଶାସକ",
  "My progress": "ମୋର ଅଗ୍ରଗତି", "Access & help": "ପ୍ରବେଶ ଓ ସହାୟତା", "My study space": "ମୋର ଅଧ୍ୟୟନ ସ୍ଥାନ",
  "Need help?": "ସହାୟତା ଦରକାର?", "LOCAL PREVIEW": "ସ୍ଥାନୀୟ ପୂର୍ବଦୃଶ୍ୟ", "Student preview": "ଛାତ୍ର ପୂର୍ବଦୃଶ୍ୟ",
  "Words become": "ଶବ୍ଦ ହୁଏ", "marks with practice.": "ଅଭ୍ୟାସରେ ନମ୍ବର।", "Choose a chapter": "ଅଧ୍ୟାୟ ବାଛନ୍ତୁ",
  "Browse chapters": "ଅଧ୍ୟାୟ ଦେଖନ୍ତୁ", "Choose a Reasoning chapter": "ଯୁକ୍ତି ଅଧ୍ୟାୟ ବାଛନ୍ତୁ", "Choose an English chapter": "ଇଂରାଜୀ ଅଧ୍ୟାୟ ବାଛନ୍ତୁ",
  "Choose an Odia chapter": "ଓଡ଼ିଆ ଅଧ୍ୟାୟ ବାଛନ୍ତୁ", "Choose a Math chapter": "ଗଣିତ ଅଧ୍ୟାୟ ବାଛନ୍ତୁ", "Choose a Computer chapter": "କମ୍ପ୍ୟୁଟର ଅଧ୍ୟାୟ ବାଛନ୍ତୁ", "Choose a GK chapter": "ସାଧାରଣ ଜ୍ଞାନ ଅଧ୍ୟାୟ ବାଛନ୍ତୁ",
  "CHAPTER-WISE PRACTICE": "ଅଧ୍ୟାୟ ଅନୁସାରେ ଅଭ୍ୟାସ", "YOUR RECENT ATTEMPTS": "ଆପଣଙ୍କ ସାମ୍ପ୍ରତିକ ପରୀକ୍ଷା",
  "Keep your progress in view": "ଆପଣଙ୍କ ଅଗ୍ରଗତି ଦେଖନ୍ତୁ", "Your first English score will appear here.": "ଆପଣଙ୍କ ପ୍ରଥମ ଇଂରାଜୀ ଫଳ ଏଠାରେ ଦେଖାଯିବ।",
  "Tests completed": "ସମାପ୍ତ ପରୀକ୍ଷା", "Average score": "ହାରାହାରି ସ୍କୋର", "Question library": "ପ୍ରଶ୍ନ ଭଣ୍ଡାର",
  "Create student account": "ଛାତ୍ର ଖାତା ଖୋଲନ୍ତୁ",
  "Choose a subject": "ବିଷୟ ବାଛନ୍ତୁ", "Your saved scores": "ଆପଣଙ୍କ ସଂରକ୍ଷିତ ଫଳ",
  "Start test ↗": "ପରୀକ୍ଷା ଆରମ୍ଭ ↗", "Opening…": "ଖୋଲୁଛି…",
  "← Exit test": "← ପରୀକ୍ଷାରୁ ବାହାରନ୍ତୁ", "← Back to English chapters": "← ଇଂରାଜୀ ଅଧ୍ୟାୟକୁ ଫେରନ୍ତୁ",
  "← Previous": "← ପୂର୍ବବର୍ତ୍ତୀ",
  "Next question →": "ପରବର୍ତ୍ତୀ ପ୍ରଶ୍ନ →", "Finish test": "ପରୀକ୍ଷା ସମାପ୍ତ", "Submit test ↗": "ପରୀକ୍ଷା ଦାଖଲ ↗",
  "Browse chapters ↓": "ଅଧ୍ୟାୟ ଦେଖନ୍ତୁ ↓", "Explore chapters ↓": "ଅଧ୍ୟାୟ ଦେଖନ୍ତୁ ↓",
  "Search chapters…": "ଅଧ୍ୟାୟ ଖୋଜନ୍ତୁ…", "Find a chapter…": "ଅଧ୍ୟାୟ ଖୋଜନ୍ତୁ…",
  "Saved ✓": "ସଂରକ୍ଷିତ ✓", "Saving…": "ସଂରକ୍ଷଣ ହେଉଛି…",
  "Question map": "ପ୍ରଶ୍ନ ତାଲିକା", "Choose any question": "ଯେକୌଣସି ପ୍ରଶ୍ନ ବାଛନ୍ତୁ", "Jump to any question": "ଯେକୌଣସି ପ୍ରଶ୍ନକୁ ଯାଆନ୍ତୁ",
  Answered: "ଉତ୍ତର ଦିଆଗଲା", Unanswered: "ଉତ୍ତର ଦିଆଯାଇନି", Correct: "ସଠିକ୍", Wrong: "ଭୁଲ୍", Incorrect: "ଭୁଲ୍",
  "TIME LEFT": "ବାକି ସମୟ", "Submit your answers?": "ଆପଣଙ୍କ ଉତ୍ତର ଦାଖଲ କରିବେ?", "Keep practicing": "ଅଭ୍ୟାସ ଜାରି ରଖନ୍ତୁ",
  "Submit test": "ପରୀକ୍ଷା ଦାଖଲ କରନ୍ତୁ", "Try chapter again ↻": "ଅଧ୍ୟାୟ ପୁଣି ଦିଅନ୍ତୁ ↻", "Try this test again ↻": "ପରୀକ୍ଷା ପୁଣି ଦିଅନ୍ତୁ ↻",
  "TEST COMPLETE": "ପରୀକ୍ଷା ସମାପ୍ତ", "ANSWER REVIEW": "ଉତ୍ତର ସମୀକ୍ଷା", "Question-by-question clues": "ପ୍ରତ୍ୟେକ ପ୍ରଶ୍ନର ସୂଚନା",
  "Learn from this attempt": "ଏହି ପରୀକ୍ଷାରୁ ଶିଖନ୍ତୁ", "CLUE FROM THE PDF": "PDF ରୁ ସୂଚନା", "Return to English chapters": "ଇଂରାଜୀ ଅଧ୍ୟାୟକୁ ଫେରନ୍ତୁ",
  "Return to chapter library": "ଅଧ୍ୟାୟ ତାଲିକାକୁ ଫେରନ୍ତୁ", "All": "ସବୁ", "Correct answer": "ସଠିକ୍ ଉତ୍ତର",
  "PRACTICE PREVIEW": "ଅଭ୍ୟାସ ପୂର୍ବଦୃଶ୍ୟ", "SOURCE BOOK": "ପ୍ରଶ୍ନ ପୁସ୍ତକ", "ORIGINAL PRACTICE": "ନୂତନ ଅଭ୍ୟାସ",
  "Mark for review": "ପୁନଃଦେଖିବାକୁ ଚିହ୍ନଟ", "Marked for review": "ପୁନଃଦେଖିବାକୁ ଚିହ୍ନଟ ହୋଇଛି",
  "You are here": "ଆପଣ ଏଠାରେ ଅଛନ୍ତି", Results: "ଫଳାଫଳ", "English test": "ଇଂରାଜୀ ପରୀକ୍ଷା",
  "Chapter-wise practice": "ଅଧ୍ୟାୟ ଅନୁସାରେ ଅଭ୍ୟାସ", "Choose your next chapter": "ପରବର୍ତ୍ତୀ ଅଧ୍ୟାୟ ବାଛନ୍ତୁ",
  "English, made": "ଇଂରାଜୀ ହେଉ", "clearer with practice.": "ଅଭ୍ୟାସରେ ସହଜ।",
  "Search chapters": "ଅଧ୍ୟାୟ ଖୋଜନ୍ତୁ", "Find a chapter": "ଅଧ୍ୟାୟ ଖୋଜନ୍ତୁ", "English practice": "ଇଂରାଜୀ ଅଭ୍ୟାସ",
  "Remaining": "ବାକି", "Try this test again": "ପରୀକ୍ଷା ପୁଣି ଦିଅନ୍ତୁ",
  "Next question": "ପରବର୍ତ୍ତୀ ପ୍ରଶ୍ନ", Previous: "ପୂର୍ବବର୍ତ୍ତୀ",
  "CHAPTER-WISE MOCKS": "ଅଧ୍ୟାୟ ଅନୁସାରେ ମକ୍ ପରୀକ୍ଷା", "FULL-LENGTH MOCKS": "ପୂର୍ଣ୍ଣ ଦୈର୍ଘ୍ୟର ମକ୍ ପରୀକ୍ଷା",
  "MOST EXPECTED": "ସବୁଠାରୁ ସମ୍ଭାବ୍ୟ", "Your recent attempts": "ଆପଣଙ୍କ ସାମ୍ପ୍ରତିକ ପରୀକ୍ଷା",
  "Recent progress": "ସାମ୍ପ୍ରତିକ ଅଗ୍ରଗତି", "Chapter library": "ଅଧ୍ୟାୟ ତାଲିକା",
  "Select your test": "ପରୀକ୍ଷା ବାଛନ୍ତୁ", "Question-by-question review": "ପ୍ରତ୍ୟେକ ପ୍ରଶ୍ନର ସମୀକ୍ଷା",
  "Practice for Odisha Police, OSSC and OSSSC exams.": "ଓଡ଼ିଶା ପୋଲିସ୍, OSSC ଓ OSSSC ପରୀକ୍ଷା ପାଇଁ ଅଭ୍ୟାସ କରନ୍ତୁ।",
};

const PREF_EVENT = "odisha-prep-pref-change";

function subscribePrefs(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(PREF_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(PREF_EVENT, callback);
  };
}

function getThemeSnapshot(): Theme {
  try {
    const saved = localStorage.getItem("odisha-prep-theme");
    return saved === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function getLanguageSnapshot(): Language {
  try {
    const saved = localStorage.getItem("odisha-prep-language");
    return saved === "or" ? "or" : "en";
  } catch {
    return "en";
  }
}

function translateText(value: string, language: Language) {
  if (language === "en") return value;
  const leading = value.match(/^\s*/)?.[0] ?? "";
  const trailing = value.match(/\s*$/)?.[0] ?? "";
  const core = value.trim();
  return `${leading}${ODIA[core] ?? core}${trailing}`;
}

function translatePage(
  language: Language,
  originals: WeakMap<Text, string>,
  lastWritten: WeakMap<Text, string>,
) {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const text = node as Text;
    const parent = text.parentElement;
    if (
      !parent ||
      parent.closest(
        "[data-no-translate],.question-card,.review-card,.choice-btn,.review-opt,.clue-box,.support-msg,.odia-text,.app-profile-meta",
      )
    ) {
      continue;
    }
    const current = text.nodeValue ?? "";
    if (lastWritten.has(text) && current !== lastWritten.get(text)) {
      originals.set(text, current);
    } else if (!originals.has(text)) {
      originals.set(text, current);
    }
    const original = originals.get(text) ?? current;
    const translated = translateText(original, language);
    lastWritten.set(text, translated);
    if (current !== translated) text.nodeValue = translated;
  }
}

export default function SitePreferences() {
  const theme = useSyncExternalStore(subscribePrefs, getThemeSnapshot, () => "light" as Theme);
  const language = useSyncExternalStore(subscribePrefs, getLanguageSnapshot, () => "en" as Language);
  const originals = useRef(new WeakMap<Text, string>());
  const lastWritten = useRef(new WeakMap<Text, string>());

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const apply = () => translatePage(language, originals.current, lastWritten.current);
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.body, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, [language]);

  function toggleTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("odisha-prep-theme", next); } catch { /* Ignore storage failures. */ }
    window.dispatchEvent(new Event(PREF_EVENT));
  }

  function toggleLanguage() {
    const next: Language = language === "or" ? "en" : "or";
    try { localStorage.setItem("odisha-prep-language", next); } catch { /* Ignore storage failures. */ }
    window.dispatchEvent(new Event(PREF_EVENT));
  }

  return (
    <div className="site-preferences" aria-label="Site display preferences" data-no-translate>
      <button
        type="button"
        className={`theme-toggle ${theme === "dark" ? "is-dark" : ""}`}
        onClick={toggleTheme}
        aria-pressed={theme === "dark"}
        aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"}
        title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      >
        <span className="theme-toggle-track" aria-hidden="true">
          <span className="theme-toggle-thumb">{theme === "dark" ? "☾" : "☀"}</span>
        </span>
        <span className="theme-toggle-label">{theme === "dark" ? "Dark" : "Light"}</span>
      </button>
      <button
        type="button"
        className={`lang-toggle ${language === "or" ? "is-odia" : ""}`}
        onClick={toggleLanguage}
        aria-pressed={language === "or"}
        aria-label={language === "or" ? "Switch site language to English" : "Switch site language to Odia"}
        title={language === "or" ? "Switch to English" : "ଓଡ଼ିଆରେ ଦେଖନ୍ତୁ"}
      >
        {language === "or" ? "EN" : "ଓଡ଼ିଆ"}
      </button>
    </div>
  );
}
