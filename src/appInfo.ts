export const APP_NAME = "Coptic Trivia";
// The /exec address of the support script (see docs/STORE-CHECKLIST.md).
export const SUPPORT_URL = "https://script.google.com/macros/s/AKfycbza4jQ0OlDgbfYLvChFfTidoFPig48GCJAMZFNZNHJhQvw5Rl8wftWFQtnUrphKKtDxPQ/exec";
// Messages only go to a real https address; a placeholder hides Contact support.
export const isLink = (url: string) => /^https:\/\/\S+$/.test(url);
