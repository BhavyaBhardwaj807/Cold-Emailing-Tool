"use server";
import { z } from "zod";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { randomUUID, createHash } from "node:crypto";
import nodemailer from "nodemailer";
import { workspace } from "@/modules/outreach/workspace";
import {
  connection,
  saveConnection,
  accessToken,
  gmail,
  GmailError,
  open,
  seal,
} from "@/lib/gmail";
import { requireProfileUser } from "@/lib/supabase/profile-session";

export async function disconnect() {
  const user = await requireProfileUser();
  const account = await connection(user);
  if (account) {
    const res = await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      body: new URLSearchParams({ token: account.refresh }),
      signal: AbortSignal.timeout(10000),
    }).catch(() => null);
    if (!res || (!res.ok && res.status !== 400))
      return "Could not revoke access. Retry disconnecting.";
  }
  (await cookies()).delete("gmail_connection");
  revalidatePath("/dashboard");
  return "Gmail disconnected";
}

const mailSchema = z.object({
  recipient: z
    .email()
    .max(254)
    .transform((s) => s.toLowerCase()),
  subject: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .regex(/^[^\r\n]+$/),
  body: z.string().trim().min(1).max(5000),
});
const ticket = z.object({
  hash: z.string(),
  id: z.uuid(),
  until: z.number(),
  previous: z.string(),
});
type Result = { message: string; confirmation?: string };

// ---------------------------------------------------------------------------
// Reply-check concurrency helpers
// ---------------------------------------------------------------------------

/** Maximum parallel Gmail thread requests when checking replies */
const REPLY_CHECK_CONCURRENCY = 5;

/**
 * Runs up to `limit` async tasks concurrently.
 * Returns results in the same order as `tasks` (Promise.allSettled semantics).
 */
async function withConcurrency<T>(
  tasks: (() => Promise<T>)[],
  limit: number,
): Promise<PromiseSettledResult<T>[]> {
  const results: PromiseSettledResult<T>[] = new Array(tasks.length);
  let next = 0;

  async function worker() {
    while (next < tasks.length) {
      const index = next++;
      try {
        results[index] = { status: "fulfilled", value: await tasks[index]() };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, tasks.length) }, worker),
  );
  return results;
}

/**
 * Fetch a Gmail thread with exponential back-off on 429 (rate limit).
 * Retries up to `maxRetries` times before throwing.
 */
async function fetchThread(
  token: string,
  threadId: string,
  maxRetries = 3,
): Promise<unknown> {
  let delay = 500;
  for (let attempt = 0; ; attempt++) {
    try {
      return await gmail(
        token,
        "threads/" +
          encodeURIComponent(threadId) +
          "?format=metadata&metadataHeaders=From",
      );
    } catch (error) {
      if (
        error instanceof GmailError &&
        error.status === 429 &&
        attempt < maxRetries
      ) {
        await new Promise((r) => setTimeout(r, delay));
        delay = Math.min(delay * 2, 8000);
        continue;
      }
      throw error;
    }
  }
}

// ---------------------------------------------------------------------------
// Main server action
// ---------------------------------------------------------------------------

export async function gmailAction(input: unknown): Promise<Result> {
  let fallback = "Could not access Gmail. Reconnect and try again.";
  try {
    const args = z
      .object({
        id: z.uuid(),
        action: z.enum(["draft", "review", "send", "check"]),
        confirmation: z.string().optional(),
      })
      .parse(input);
    const { people, user_id, db } = await workspace();
    const person = people.find((p) => p.id === args.id);
    const account = await connection(user_id);
    if (!account || !person)
      return { message: "Open a valid contact and connect Gmail." };
    const mailbox = account.email;
    const target = { user_id, person_id: person.id, mailbox };
    const items = () => db.from("gmail_items");

    /**
     * Returns a valid access token, refreshing only when necessary.
     * Writes the updated token (with expiry) back to the connection cookie
     * so the next action in the same browser session reuses it.
     */
    const access = () =>
      accessToken(account, user_id, async (updated) => {
        await saveConnection(user_id, updated);
      });

    if (args.action === "check") {
      const { data: sent } = await items()
        .select("*")
        .match(target)
        .eq("status", "Sent")
        .order("created_at", { ascending: false })
        .limit(20)
        .throwOnError();
      if (!sent.length)
        return {
          message: "No sent threads awaiting a reply from this mailbox.",
        };

      const token = await access();

      // Build one task per sent item — no duplicates by construction
      // (sent is already filtered to this mailbox+person combination).
      const tasks = sent.map(
        (item) => () =>
          fetchThread(token, item.thread_id).then((thread) => ({
            item,
            thread,
          })),
      );

      const settled = await withConcurrency(tasks, REPLY_CHECK_CONCURRENCY);

      const messageSchema = z.array(
        z.object({
          id: z.string(),
          labelIds: z.array(z.string()).optional(),
          payload: z
            .object({
              headers: z
                .array(z.object({ name: z.string(), value: z.string() }))
                .optional(),
            })
            .optional(),
        }),
      );

      let replies = 0;
      for (const result of settled) {
        // Skip threads that failed (network error, 404, etc.)
        if (result.status === "rejected") continue;

        const { item, thread } = result.value as {
          item: (typeof sent)[number];
          thread: unknown;
        };

        let messages: z.infer<typeof messageSchema>;
        try {
          messages = messageSchema.parse(
            (thread as Record<string, unknown>).messages,
          );
        } catch {
          continue; // malformed response — skip
        }

        const index = messages.findIndex((m) => m.id === item.message_id);
        if (
          index >= 0 &&
          messages
            .slice(index + 1)
            .some(
              (m) =>
                !m.labelIds?.some((l) => ["DRAFT", "SENT"].includes(l)) &&
                m.payload?.headers?.some(
                  (h) =>
                    h.name.toLowerCase() === "from" &&
                    (h.value.match(/<([^<>]+)>\s*$/)?.[1] || h.value)
                      .trim()
                      .toLowerCase() === item.recipient,
                ),
            )
        ) {
          await items()
            .update({ status: "Replied", created_at: new Date().toISOString() })
            .match({ ...target, id: item.id })
            .throwOnError();
          replies++;
        }
      }

      revalidatePath("/dashboard");
      const checked = settled.filter((r) => r.status === "fulfilled").length;
      const failed = settled.length - checked;
      const summary =
        "Checked " +
        checked +
        " of " +
        sent.length +
        " thread(s). Replies found: " +
        replies +
        (failed ? ". " + failed + " thread(s) could not be reached." : "");
      return { message: summary };
    }

    const mail = mailSchema.parse(input);
    const { recipient, subject, body } = mail;
    const { data: draft } = await items()
      .select("*")
      .match(target)
      .eq("status", "Gmail draft")
      .maybeSingle()
      .throwOnError();
    const { data: last } = await items()
      .select("id,status")
      .eq("user_id", user_id)
      .eq("recipient", recipient)
      .in("status", ["Sending", "Sent", "Replied", "Check Gmail"])
      .order("created_at", { ascending: false })
      .limit(1)
      .throwOnError();
    const previous = last[0]?.id || "";
    const context = "send:" + user_id;
    const hash = createHash("sha256")
      .update(JSON.stringify([target, mail, draft?.draft_id]))
      .digest("hex");
    if (args.action === "review") {
      if (last[0]?.status === "Sending")
        return {
          message:
            "A send is already pending. Check Gmail Sent before retrying.",
        };
      return {
        message: previous
          ? "Warning: you previously contacted this address or delivery is uncertain. Check Gmail Sent before sending again."
          : "Review the recipient and message before sending.",
        confirmation: seal(
          { hash, previous, id: randomUUID(), until: Date.now() + 300000 },
          context,
        ),
      };
    }
    let sendId = "";
    if (args.action === "send") {
      const proof = ticket.parse(open(args.confirmation || "", context));
      if (
        proof.until < Date.now() ||
        proof.hash !== hash ||
        proof.previous !== previous
      )
        return {
          message: "Review the latest message and delivery history again.",
        };
      sendId = proof.id;
    }
    const token = await access();
    const built = await nodemailer
      .createTransport({
        streamTransport: true,
        buffer: true,
        newline: "windows",
      })
      .sendMail({ from: mailbox, to: recipient, subject, text: body });
    const raw = Buffer.from(built.message as Buffer).toString("base64url");
    if (args.action === "draft") {
      fallback = "Draft sync failed. Check Gmail Drafts before retrying.";
      let saved;
      try {
        saved = draft
          ? await gmail(
              token,
              "drafts/" + encodeURIComponent(draft.draft_id),
              { message: { raw } },
              "PUT",
            )
          : await gmail(token, "drafts", { message: { raw } });
      } catch (error) {
        if (!(error instanceof GmailError && error.status === 404 && draft))
          throw error;
        return {
          message:
            "This draft was removed or sent in Gmail. Check Sent before starting a new draft.",
        };
      }
      const values = {
        ...target,
        recipient,
        status: "Gmail draft",
        draft_id: z.string().parse(saved.id),
        created_at: new Date().toISOString(),
      };
      if (draft)
        await items()
          .update(values)
          .match({ ...target, id: draft.id })
          .throwOnError();
      else await items().insert(values).throwOnError();
      await db
        .from("email_drafts")
        .upsert(
          { user_id, [person.key]: args.id, subject, body },
          { onConflict: "user_id," + person.key },
        )
        .throwOnError();
      revalidatePath("/dashboard");
      return { message: "Draft saved in Gmail and Startup Outreach." };
    }
    const claim = { ...target, id: sendId };
    const { error } = await items().insert({
      ...claim,
      recipient,
      status: "Sending",
    });
    if (error)
      return {
        message:
          "Could not reserve this send. Check the tracker for a previous attempt.",
      };
    fallback = "Delivery uncertain. Check Gmail Sent before retrying.";
    try {
      const sent = draft
        ? await gmail(token, "drafts/send", {
            id: draft.draft_id,
            message: { raw },
          })
        : await gmail(token, "messages/send", { raw });
      fallback =
        "Gmail accepted the email. Tracking could not finish. Do not resend.";
      await items()
        .update({
          status: "Sent",
          message_id: z.string().parse(sent.id),
          thread_id: z.string().parse(sent.threadId),
        })
        .match(claim)
        .throwOnError();
      if (draft)
        await items()
          .delete()
          .match({ ...target, id: draft.id })
          .throwOnError();
      revalidatePath("/dashboard");
      return { message: "Sent through " + mailbox };
    } catch (error) {
      const rejected =
        error instanceof GmailError &&
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 408;
      await items()
        .update({ status: rejected ? "Failed" : "Check Gmail" })
        .match({ ...claim, status: "Sending" });
      revalidatePath("/dashboard");
      return {
        message: rejected
          ? "Gmail rejected the send. Check the address, draft and Gmail permissions."
          : fallback,
      };
    }
  } catch (error) {
    return {
      message:
        error instanceof z.ZodError
          ? "Check the recipient, subject and message."
          : fallback,
    };
  }
}
