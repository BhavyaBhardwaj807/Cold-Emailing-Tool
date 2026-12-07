"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  pdfFileError,
  type Profile,
  type ProfileDraft,
} from "@/modules/profile/schema";
import {
  primaryButton,
  ProfileEditor,
  secondaryButton,
} from "./profile-editor";
import { parseResume, ResumeUpload, type Processing } from "./resume-upload";

const jsonHeaders = { "Content-Type": "application/json" };

async function send<T>(path: string, init?: RequestInit) {
  const response = await fetch(path, init);
  const data = (await response.json().catch(() => null)) as
    (T & { error?: string }) | null;
  return { status: response.status, ok: response.ok, data };
}

export function ProfileWorkspace({
  register = false,
  authOnly = false,
}: {
  register?: boolean;
  authOnly?: boolean;
}) {
  const [signup, setSignup] = useState(register);
  const [mode, setMode] = useState<
    "loading" | "unavailable" | "signed-out" | "ready"
  >("loading");
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [processing, setProcessing] = useState<Processing | null>(null);
  const [fileName, setFileName] = useState("");
  const [pending, setPending] = useState(false);
  const [panel, setPanel] = useState<"edit" | "resume" | null>(null);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadProfile = useCallback(
    function loadProfile() {
      return send<{ profile: Profile | null }>("/api/profile")
        .then((result) => {
          if (result.status === 401) {
            setMode("signed-out");
            return;
          }
          if (!result.ok || !result.data) {
            setError(
              result.data?.error ?? "Could not load your profile. Try again.",
            );
            setMode("unavailable");
            return;
          }
          if (authOnly) {
            window.location.replace(
              result.data.profile ? "/dashboard" : "/dashboard/profile",
            );
            return;
          }
          setDraft(
            result.data.profile ? { profile: result.data.profile } : null,
          );
          setDirty(false);
          setPanel(null);
          setMode("ready");
        })
        .catch(() => {
          setError("Could not load your profile. Try again.");
          setMode("unavailable");
        });
    },
    [authOnly],
  );
  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  function endSession() {
    setDraft(null);
    setDirty(false);
    setPanel(null);
    setMode("signed-out");
  }

  async function changeSession(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const form = event ? new FormData(event.currentTarget) : null;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const result = await send<{ signedIn: boolean }>("/api/profile/session", {
        method: form ? "POST" : "DELETE",
        headers: jsonHeaders,
        body: form
          ? JSON.stringify({
              signup,
              email: form.get("email"),
              password: form.get("password"),
            })
          : undefined,
      });
      if (!result.ok) {
        setError(
          result.data?.error ?? "Could not update your session. Try again.",
        );
        return;
      }
      if (form && signup && !result.data?.signedIn) {
        setSignup(false);
        setMessage(
          "Check your inbox to confirm your email, then sign in here.",
        );
        return;
      }
      if (form) await loadProfile();
      else endSession();
    } catch {
      setError("Could not update your session. Try again.");
    } finally {
      setPending(false);
    }
  }

  async function upload(file: File) {
    setMessage("");
    const validationError = pdfFileError(file);
    setError(validationError ?? "");
    if (validationError) return;
    if (
      dirty &&
      !window.confirm(
        "Replace the current draft? Unsaved edits will be lost if parsing succeeds.",
      )
    )
      return;

    setFileName(file.name);
    setProcessing({ stage: "upload", percent: 0 });
    try {
      const { status, data } = await parseResume(file, setProcessing);
      if (status === 401) endSession();
      if (status !== 200 || !data.profile || !data.resumeText) {
        setError(data.error ?? "Could not process this resume. Try again.");
        return;
      }
      setPanel("edit");
      setDraft({ profile: data.profile, resumeText: data.resumeText });
      setDirty(true);
      setMessage("Resume processed. Review the draft before saving.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not process this resume.",
      );
    } finally {
      setProcessing(null);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !dirty) return;
    setPending(true);
    setMessage("");
    setError("");
    try {
      const result = await send<{ profile: Profile }>("/api/profile", {
        method: "PUT",
        headers: jsonHeaders,
        body: JSON.stringify(draft),
      });
      if (result.status === 401) endSession();
      if (!result.ok || !result.data?.profile) {
        setError(
          result.data?.error ?? "Could not save your profile. Try again.",
        );
        return;
      }
      setDraft({ profile: result.data.profile });
      setDirty(false);
      setPanel(null);
      setMessage("Profile saved.");
    } catch {
      setError("Could not save your profile. Try again.");
    } finally {
      setPending(false);
    }
  }

  const busy = pending || processing !== null;

  return (
    <div className="grid gap-4">
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {error}
        </p>
      )}
      {mode === "loading" && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading your profile…
        </p>
      )}
      {mode === "unavailable" && (
        <button
          type="button"
          className={`${secondaryButton} justify-self-start`}
          onClick={() => {
            setError("");
            setMode("loading");
            void loadProfile();
          }}
        >
          Retry
        </button>
      )}
      {mode === "signed-out" && (
        <form
          onSubmit={changeSession}
          className="grid w-full max-w-md gap-4 rounded-2xl border border-border bg-white p-5 sm:p-6"
        >
          <h2 className="text-lg font-semibold">
            {signup ? "Create your account" : "Sign in to your profile"}
          </h2>
          {message && <p role="status">{message}</p>}
          <label className="grid gap-1.5 text-sm font-medium">
            Email
            <input
              className="rounded-lg border border-border px-3 py-2"
              name="email"
              type="email"
              autoComplete="username"
              required
              maxLength={254}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Password
            <input
              className="rounded-lg border border-border px-3 py-2"
              name="password"
              type="password"
              minLength={signup ? 8 : 1}
              autoComplete={signup ? "new-password" : "current-password"}
              placeholder={signup ? "At least 8 characters" : undefined}
              required
              maxLength={1024}
            />
          </label>
          <button type="submit" className={primaryButton} disabled={pending}>
            {pending ? "Please wait…" : signup ? "Sign up" : "Sign in"}
          </button>
          <button
            type="button"
            className="link"
            disabled={pending}
            onClick={() => {
              setSignup(!signup);
              setError("");
              setMessage("");
            }}
          >
            {signup ? "Already registered? Sign in" : "New here? Sign up"}
          </button>
        </form>
      )}
      {mode === "ready" && (
        <>
          <button
            type="button"
            className={`${secondaryButton} justify-self-end`}
            disabled={busy}
            onClick={() => {
              if (
                !dirty ||
                window.confirm("Sign out and discard unsaved changes?")
              )
                void changeSession();
            }}
          >
            Sign out
          </button>
          {draft && (
            <section className="panel flex items-center gap-4">
              <span className="tile font-semibold">
                {draft.profile.fullName.slice(0, 1)}
              </span>
              <div>
                {!dirty && !panel && (
                  <span className="eyebrow">Your saved profile</span>
                )}
                <h2>{draft.profile.fullName || "My profile"}</h2>
                <p>{draft.profile.headline}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {draft.profile.skills.slice(0, 6).map(
                    (skill, i) =>
                      skill && (
                        <span key={i} className="pill">
                          {skill}
                        </span>
                      ),
                  )}
                </div>
              </div>
            </section>
          )}
          {draft && !dirty && (
            <div className="flex flex-wrap items-center gap-4">
              <button
                className={secondaryButton}
                onClick={() => setPanel(panel === "edit" ? null : "edit")}
              >
                {panel === "edit" ? "Close editor" : "Edit profile"}
              </button>
              <button
                className={secondaryButton}
                onClick={() => setPanel(panel === "resume" ? null : "resume")}
              >
                {panel === "resume" ? "Close upload" : "Replace resume"}
              </button>
              <Link className="btn" href="/dashboard/import">
                Continue to import contacts →
              </Link>
              <Link className="link" href="/dashboard">
                Open overview
              </Link>
            </div>
          )}
          {(!draft || panel === "resume" || dirty) && (
            <ResumeUpload
              onFile={upload}
              processing={processing}
              fileName={fileName}
              disabled={busy}
            />
          )}
          {message && (
            <p
              role="status"
              className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-primary"
            >
              {message}
            </p>
          )}
          {draft
            ? panel === "edit" && (
                <form onSubmit={save}>
                  <fieldset disabled={busy} className="min-w-0">
                    <legend className="mb-3 text-xl font-semibold tracking-tight">
                      {draft.resumeText
                        ? "Review your profile"
                        : "Your saved profile"}
                    </legend>
                    <ProfileEditor
                      profile={draft.profile}
                      onChange={(profile) => {
                        setDraft({ ...draft, profile });
                        setDirty(true);
                        setMessage("");
                      }}
                    />
                    <div className="sticky bottom-0 mt-4 flex flex-wrap items-center justify-between gap-2 rounded-t-xl border border-border bg-white px-4 py-3">
                      <p className="text-sm text-muted-foreground">
                        {dirty ? "Unsaved changes" : "All changes saved"}
                      </p>
                      <button
                        className={primaryButton}
                        type="submit"
                        disabled={!dirty || busy}
                      >
                        {pending ? "Saving…" : "Save profile"}
                      </button>
                    </div>
                  </fieldset>
                </form>
              )
            : !processing && (
                <p className="rounded-xl border border-border bg-white px-4 py-5 text-sm text-muted-foreground">
                  Your profile is empty. Upload a resume to get started.
                </p>
              )}
        </>
      )}
    </div>
  );
}
