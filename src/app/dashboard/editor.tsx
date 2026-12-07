"use client";
import { useState, useTransition } from "react";
import { gmailAction } from "./gmail-actions";
import { perform } from "./actions";
export function Editor({
  id,
  address,
  mailbox,
  owner,
  initialSubject,
  initialBody,
  to,
}: {
  id: string;
  address: string;
  mailbox: string;
  owner: boolean;
  initialSubject: string;
  initialBody: string;
  to: string;
}) {
  const [subject, S] = useState(initialSubject),
    [body, B] = useState(initialBody),
    [reason, R] = useState(""),
    [note, N] = useState(""),
    [why, W] = useState(""),
    [preview, P] = useState(false),
    [busy, start] = useTransition();
  const [recipient, setRecipient] = useState(address);
  const [proof, setProof] = useState("");
  function google(action: "draft" | "review" | "send" | "check") {
    start(async () => {
      try {
        const result = await gmailAction({
          action,
          id,
          recipient,
          subject,
          body,
          confirmation: proof,
        });
        setProof(result.confirmation || "");
        N(result.message);
        if (result.confirmation) P(true);
      } catch {
        setProof("");
        N("Connection interrupted. Check Gmail Sent before retrying.");
      }
    });
  }
  function run(action: string) {
    start(async () => {
      N("");
      try {
        const reply = await perform({
          id,
          action,
          subject,
          body,
          reason,
          recipient: to,
        });
        if (reply.result) {
          S(reply.result.subject);
          B(reply.result.body);
          W(reply.result.explanation);
          P(false);
        }
        N(
          reply.error ||
            {
              Generate: "Generated · check claims before saving",
              Save: "Draft saved",
              Test: "Test accepted by SMTP",
            }[action] ||
            action,
        );
      } catch {
        N("Connection interrupted. Check activity before retrying.");
      }
    });
  }
  return (
    <fieldset
      id="compose"
      disabled={busy}
      className="grid min-w-0 gap-4 rounded-2xl border bg-white p-6 [&_button]:cursor-pointer [&_button]:rounded-lg [&_button]:border [&_button]:px-3 [&_button]:py-2 [&_button:disabled]:opacity-40 [&_input]:w-full [&_input]:rounded-lg [&_input]:border [&_input]:p-3"
    >
      <h2 className="text-xl font-semibold">Compose email</h2>
      {mailbox && (
        <>
          <p>From {mailbox}</p>
          <label>
            To
            <input
              type="email"
              readOnly={preview}
              placeholder="One recipient"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
            />
          </label>
        </>
      )}
      <label>
        Why are you reaching out?
        <input
          maxLength={500}
          placeholder="Ask about a backend internship"
          value={reason}
          onChange={(e) => R(e.target.value)}
        />
      </label>
      <button
        disabled={preview || !reason.trim()}
        onClick={() => run("Generate")}
      >
        {body ? "Regenerate and replace text" : "Generate with AICredits"}
      </button>
      {why && (
        <p className="text-sm text-teal-800">Original generation · {why}</p>
      )}
      {preview ? (
        <article className="whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-5">
          <strong>{subject}</strong>
          <p>{body}</p>
        </article>
      ) : (
        <>
          <label>
            Subject
            <input
              maxLength={180}
              value={subject}
              onChange={(e) => S(e.target.value)}
            />
          </label>
          <label>
            Body
            <textarea
              className="w-full rounded-lg border p-3"
              rows={10}
              maxLength={5000}
              value={body}
              onChange={(e) => B(e.target.value)}
            />
          </label>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          className="bg-primary text-white"
          disabled={!!proof || !subject.trim() || !body.trim()}
          onClick={() => run("Save")}
        >
          Save draft
        </button>
        <button
          onClick={() => {
            setProof("");
            P(!preview);
          }}
        >
          {preview ? "Edit" : "Preview"}
        </button>
      </div>
      {mailbox && (
        <div className="grid gap-3 rounded-xl border p-4">
          {proof ? (
            <>
              <strong>
                Send this email to {recipient} from {mailbox}?
              </strong>
              <p role="alert">{note}</p>
              <button
                className="bg-primary text-white"
                onClick={() => google("send")}
              >
                Confirm and send now
              </button>
              <button
                onClick={() => {
                  setProof("");
                  P(false);
                  N("");
                }}
              >
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                disabled={!recipient || !subject.trim() || !body.trim()}
                onClick={() => google("draft")}
              >
                Save to Gmail Drafts
              </button>
              <button
                className="bg-primary text-white"
                disabled={!recipient || !subject.trim() || !body.trim()}
                onClick={() => google("review")}
              >
                Review and send via Gmail
              </button>
              <button onClick={() => google("check")}>Check replies</button>
            </>
          )}
        </div>
      )}
      <span className="eyebrow">Update outreach stage</span>
      <div className="flex flex-wrap gap-2">
        {["Matched", "Reviewed", "Archived"].map((a) => (
          <button disabled={!!proof} key={a} onClick={() => run(a)}>
            {a}
          </button>
        ))}
      </div>
      <button
        className="bg-primary text-white break-all"
        disabled={!!proof || !preview || !to || !subject.trim() || !body.trim()}
        onClick={() => run("Test")}
      >
        {to
          ? "Send test only to " + to
          : owner
            ? "Test mailbox not configured"
            : "Test delivery is restricted to the workspace owner"}
      </button>
      {!preview && to && <p>Preview your message to enable test delivery.</p>}
      <p role="status">{busy ? "Working…" : proof ? "" : note}</p>
    </fieldset>
  );
}
