import { useState, type FormEvent } from "react";
import { SUPPORT_URL } from "../appInfo.ts";
import { MAX_SUPPORT_MESSAGE, sendSupport } from "../support.ts";

// What was typed stays until the script confirms it was sent.
export default function SupportDialog({ onDone }: { onDone: () => void }) {
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<
    "editing" | "sending" | "sent" | "failed"
  >("editing");

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!message.trim() || state === "sending") return;
    setState("sending");
    try {
      await sendSupport(SUPPORT_URL, {
        message,
        reply: reply.trim(),
        website,
      });
      setState("sent");
    } catch {
      setState("failed");
    }
  };

  return (
    <form className="dialog support" onSubmit={send}>
      <h2 id="modal-title">Contact support</h2>
      {state === "sent" ? (
        <>
          <p className="dialog-lead" role="status">
            Thank you. Your message was sent.
          </p>
          <button type="button" className="btn btn-go btn-block" onClick={onDone}>
            Done
          </button>
        </>
      ) : (
        <>
          <label className="field">
            <span>What happened?</span>
            <textarea
              required
              rows={5}
              maxLength={MAX_SUPPORT_MESSAGE}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Your email, if you want a reply (optional)</span>
            <input
              type="email"
              autoComplete="email"
              maxLength={254}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
            />
          </label>
          <input
            className="support-trap"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
          {state === "failed" && (
            <p className="dialog-lead" role="alert">
              We couldn’t confirm it was sent. Check your internet connection and
              try again.
            </p>
          )}
          <button
            type="submit"
            className="btn btn-go btn-block"
            disabled={state === "sending"}
          >
            {state === "sending" ? "Sending…" : "Send message"}
          </button>
        </>
      )}
    </form>
  );
}
