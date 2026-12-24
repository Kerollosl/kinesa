// Sends one support message to the developer's script, which emails it on.
export interface SupportMessage {
  message: string;
  /** Optional address to answer. */
  reply: string;
  /** Hidden field that only a bot fills in. */
  website?: string;
}

export const MAX_SUPPORT_MESSAGE = 4000;

// Rejects unless the script confirms it. text/plain keeps the browser from sending a preflight.
export async function sendSupport(url: string, data: SupportMessage) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ app: "Coptic Trivia", ...data }),
    signal: AbortSignal.timeout(20000),
  });
  const result = (await response.json()) as { ok?: boolean };
  if (!response.ok || result.ok !== true) throw new Error("not sent");
}
