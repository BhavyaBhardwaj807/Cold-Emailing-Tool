"use client";
import { useState, useTransition } from "react";
import { disconnect } from "./gmail-actions";
export function Mailbox({
  email,
  configured,
  status,
}: {
  email: string;
  configured: boolean;
  status?: string;
}) {
  const [notice, setNotice] = useState("");
  const [busy, start] = useTransition();
  return (
    <section className="panel flex flex-wrap gap-3 items-center justify-between">
      <div>
        <h2>Gmail</h2>
        <p>
          {email ||
            (configured
              ? "Connect to save drafts, send individual emails and check replies."
              : "Gmail setup requires Google OAuth credentials.")}
        </p>
        {notice && <p role="status">{notice}</p>}
        {!notice && status && status !== "connected" && (
          <p role="alert">
            Connection incomplete. Allow both Gmail permissions and try again.
          </p>
        )}
      </div>
      {email ? (
        <button
          className="link"
          disabled={busy}
          onClick={() =>
            start(async () => {
              if (
                window.confirm(
                  "Disconnect Gmail and revoke Google access for this app?",
                )
              )
                setNotice(await disconnect());
            })
          }
        >
          Disconnect Gmail
        </button>
      ) : (
        configured && (
          <a href="/api/gmail/connect" className="btn">
            Connect Gmail
          </a>
        )
      )}
    </section>
  );
}
