import { Mailbox } from "./mailbox";
import { DatabaseTabs, PersonalDatabase } from "./personal-database";
import { Icon } from "./icons";
import { Research } from "./research";
import Link from "next/link";
import { workspace, PEOPLE_PAGE_SIZE } from "@/modules/outreach/workspace";
import { ProfileError } from "@/modules/profile/http";
import { Editor } from "./editor";
function url(value?: string) {
  return value && /^https?:\/\//i.test(value) ? value : undefined;
}

/** Build a URL that preserves all current query params but changes one key. */
function withParam(q: Record<string, string>, key: string, value: string) {
  return "/dashboard?" + new URLSearchParams({ ...q, [key]: value });
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const q = await searchParams;
  if (q.view === "Personal" && !q.id) return <PersonalDatabase query={q} />;
  let data: Awaited<ReturnType<typeof workspace>>;
  try {
    data = await workspace();
  } catch (error) {
    const signedOut = error instanceof ProfileError && error.status === 401;
    if (!signedOut) {
      console.error("Workspace data request failed", error);
    }
    return (
      <main className="mx-auto max-w-xl p-6 mt-10 panel">
        <h1 className="text-2xl font-semibold">
          {signedOut ? "Open your workspace" : "Workspace unavailable"}
        </h1>
        <p className="mt-2">
          {signedOut
            ? "Sign in to find founders and access your contacts and drafts."
            : "We couldn’t load your workspace data. Refresh the page to try again."}
        </p>
        {signedOut && (
          <Link href="/account" className="btn mt-4">
            Sign in or create an account
          </Link>
        )}
      </main>
    );
  }
  const { owner, people, contacts, events, profile } = data;
  const selected = people.find((p) => p.id === q.id);
  const view = ["People", "Startups", "Drafts", "Tracker"].includes(q.view)
    ? q.view
    : "Dashboard";
  type Person = (typeof people)[number];
  const stage = (p: Person) =>
    p.history[0]?.event_type ||
    (p.draft ? "Drafted" : p.company ? "Discovered" : "Imported");
  const status = (p: Person) =>
    p.history.find((e) =>
      [
        "Sent",
        "Replied",
        "Failed",
        "Sending",
        "Check Gmail",
        "Gmail draft",
        "Test sent",
        "Drafted",
        "Generated",
      ].includes(e.event_type),
    )?.event_type || (p.draft ? "Drafted" : "No email");
  const headings: Record<string, string> = {
    Dashboard: "Your outreach at a glance",
    People: "Find founders",
    Startups: "Startup database",
    Drafts: "Email drafts",
    Tracker: "Outreach tracker",
  };
  const list = people.filter(
    (p) =>
      (view !== "Startups" || p.company) &&
      (view !== "Drafts" || p.draft) &&
      (!q.industry || p.company?.industry === q.industry) &&
      (!q.stage || p.company?.stage === q.stage) &&
      (!q.matches || p.score > 0) &&
      (!q.progress || stage(p) === q.progress) &&
      [...Object.values(p.facts), p.draft?.subject]
        .join(" ")
        .toLowerCase()
        .includes(String(q.search || "").toLowerCase()),
  );
  if (q.sort === "Name")
    list.sort((a, b) => String(a.row.name).localeCompare(String(b.row.name)));
  if (q.sort === "Recent")
    list.sort((a, b) =>
      (b.history[0]?.created_at || "").localeCompare(
        a.history[0]?.created_at || "",
      ),
    );
  // Pagination — applies to list views (People, Startups, Drafts, Tracker)
  const pageSize = q.pageSize === "50" ? 50 : PEOPLE_PAGE_SIZE;
  const page = Math.max(1, parseInt(q.page || "1", 10) || 1);
  const pageOffset = (page - 1) * pageSize;
  const pagedList = list.slice(pageOffset, pageOffset + pageSize);
  const totalPages = Math.ceil(list.length / pageSize);
  const metrics = {
    "Imported contacts": contacts.length,
    "Relevant founders": people.filter((p) => p.key === "founder_id" && p.score)
      .length,
    "Emails generated": events.filter((e) => e.event_type === "Generated")
      .length,

    "Test emails sent": events.filter((e) => e.event_type === "Test sent")
      .length,
  };
  function timeline(rows: typeof events) {
    return (
      <section className="rounded-xl border bg-white p-5">
        <h2 className="mb-3 font-semibold">Recent activity</h2>
        {!rows.length &&
          "Your first generated email, draft or stage update will appear here."}
        {rows.map((e) => {
          const id = e.contact_id || e.founder_id;
          return (
            <Link key={e.id} className="row" href={"/dashboard?id=" + id}>
              <span className="tile">
                <Icon i={5} />
              </span>
              {people.find((p) => p.id === id)?.row.name} · {e.event_type}
              {e.recipient && " · " + e.recipient}
              <time>
                {new Date(e.created_at).toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata",
                })}{" "}
                IST
              </time>
            </Link>
          );
        })}
      </section>
    );
  }
  return (
    <main>
      <div className="mx-auto grid max-w-6xl gap-5 px-4 sm:px-8 py-8">
        {selected && (
          <Link
            className="link"
            href={
              q.view === "Personal"
                ? "/dashboard?view=Personal"
                : "/dashboard?view=" + (view === "Dashboard" ? "People" : view)
            }
          >
            ← Back to{" "}
            {q.view === "Personal"
              ? "My Personal Database"
              : view === "Dashboard"
                ? "founders"
                : headings[view]}
          </Link>
        )}
        <h1 className="text-4xl font-semibold tracking-tight">
          {selected?.row.name || headings[view]}
        </h1>
        {(view === "Drafts" || view === "Tracker" || selected) && (
          <Mailbox
            email={data.mailbox}
            configured={data.gmailConfigured}
            status={q.gmail}
          />
        )}
        {!profile && (
          <Link href="/dashboard/profile" className="underline">
            Start here → Build your profile for personalized recommendations.
          </Link>
        )}
        {view === "Startups" && !selected && <DatabaseTabs personal={false} />}
        {owner && view === "Startups" && !selected && <Research />}
        {selected ? (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <div className="grid min-w-0 gap-5">
              <section className="grid gap-3 rounded-xl border bg-white p-6 break-words">
                <span className="eyebrow">Company & role</span>
                <h2>
                  {selected.row.role} · {selected.facts.company}
                </h2>
                <p>
                  {selected.company?.industry} {selected.company?.stage}
                </p>
                <p>{selected.facts.product}</p>
                <span className="eyebrow">Background</span>
                <p>
                  {selected.row.background ||
                    "No additional background documented."}
                </p>
                {Object.entries({
                  Website: selected.company?.website,
                  LinkedIn: selected.row.linkedin_url,
                  "Founder source": selected.row.source_url,
                  "Company source": selected.company?.source_url,
                }).map(
                  ([label, v]) =>
                    url(v) && (
                      <a
                        className="text-teal-800 underline"
                        key={label}
                        href={url(v)}
                      >
                        {label}
                      </a>
                    ),
                )}
                <span className="eyebrow">Email verification</span>
                {selected.emails.map((e) => (
                  <p key={e.id}>
                    {e.email} · {e.verification_status || "Unknown"}{" "}
                    {url(e.source_url) && (
                      <a className="link" href={url(e.source_url)}>
                        Source
                      </a>
                    )}
                  </p>
                ))}
                {!selected.emails.length &&
                  (selected.row.email
                    ? selected.row.email + " · imported, unverified"
                    : "No sourced email")}
                <strong>{selected.score} points</strong>
                {selected.reasons.join(" / ") || "No keyword overlap"}
              </section>
              {owner && selected.company && (
                <>
                  <Research company={selected.company} row={selected.row} />
                  <Research company={selected.company} />
                </>
              )}
              {timeline(selected.history)}
            </div>
            <Editor
              key={selected.id}
              mailbox={data.mailbox}
              address={
                selected.history.find(
                  (e) => e.recipient && e.mailbox === data.mailbox,
                )?.recipient ||
                selected.row.email ||
                selected.emails[0]?.email ||
                ""
              }
              id={selected.id}
              initialSubject={selected.draft?.subject || ""}
              initialBody={selected.draft?.body || ""}
              owner={owner}
              to={owner ? process.env.TEST_EMAIL_RECIPIENT || "" : ""}
            />
          </div>
        ) : (
          <>
            {view === "Dashboard" && (
              <>
                <section className="metrics grid grid-cols-2 gap-3 xl:grid-cols-4">
                  {Object.entries(metrics).map(([k, v], i) => (
                    <div className="panel" key={k}>
                      <span className="tile mb-4">
                        <Icon i={[2, 3, 5, 7][i]} />
                      </span>
                      <p>{k}</p>
                      <div className="mt-2 text-3xl font-semibold text-teal-900">
                        {v}
                      </div>
                    </div>
                  ))}
                </section>
                <div className="grid items-start gap-5 lg:grid-cols-[2fr_1fr]">
                  <div className="grid min-w-0 gap-5">
                    {timeline(events.slice(0, 6))}
                    <section className="panel">
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                        <h2>Contact imports</h2>
                        <Link className="link" href="/dashboard/import">
                          Add contacts →
                        </Link>
                      </div>
                      {!data.batches?.length ? (
                        <p>
                          Upload a CSV or Excel file to start your contact list.
                        </p>
                      ) : (
                        data.batches.map((batch) => (
                          <div className="row" key={batch.id}>
                            <Icon i={2} />
                            <div className="min-w-0">
                              {batch.file_name}
                              <p className="font-normal text-xs">
                                {batch.imported_rows} of {batch.total_rows} rows
                                imported
                              </p>
                            </div>
                            {batch.created_at && (
                              <time>
                                {new Date(batch.created_at).toLocaleDateString(
                                  "en-IN",
                                )}
                              </time>
                            )}
                          </div>
                        ))
                      )}
                    </section>
                  </div>
                  <section className="panel">
                    <h2>Quick actions</h2>
                    {[
                      "My profile",
                      "Import contacts",
                      "Find founders",
                      "Open drafts",
                      "View tracker",
                    ].map((title, i) => (
                      <Link
                        key={title}
                        className="row"
                        href={
                          "/dashboard" +
                          [
                            "/profile",
                            "/import",
                            "?view=People",
                            "?view=Drafts",
                            "?view=Tracker",
                          ][i]
                        }
                      >
                        <Icon i={[1, 2, 3, 5, 6][i]} />
                        {title}
                        <Icon i={8} />
                      </Link>
                    ))}
                  </section>
                </div>
              </>
            )}
            {view !== "Dashboard" && (
              <>
                <form className="panel flex flex-wrap items-center gap-3 text-sm [&_select]:rounded-lg [&_select]:border [&_select]:bg-white [&_select]:p-3">
                  <input type="hidden" name="view" value={view} />
                  <input type="hidden" name="page" value="1" />
                  <input
                    aria-label="Search"
                    className="grow rounded-lg border bg-white p-3"
                    name="search"
                    defaultValue={q.search}
                    placeholder="Company or person"
                  />
                  {["industry", "stage"].map((k) => (
                    <select aria-label={k} key={k} name={k} defaultValue={q[k]}>
                      <option value="">Any {k}</option>
                      {[
                        ...new Set(
                          people.map((p) => p.company?.[k]).filter(Boolean),
                        ),
                      ]
                        .sort()
                        .map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                    </select>
                  ))}
                  <select aria-label="Sort" defaultValue={q.sort} name="sort">
                    <option>Relevance</option>
                    <option>Name</option>
                    <option>Recent</option>
                  </select>
                  <select aria-label="Per page" defaultValue={q.pageSize || "25"} name="pageSize">
                    <option value="25">25 per page</option>
                    <option value="50">50 per page</option>
                  </select>
                  <label>
                    <input
                      type="checkbox"
                      name="matches"
                      defaultChecked={!!q.matches}
                    />{" "}
                    Matches only
                  </label>
                  {view === "Tracker" && (
                    <select
                      aria-label="Outreach stage"
                      name="progress"
                      defaultValue={q.progress}
                    >
                      <option value="">All outreach stages</option>
                      {[...new Set(people.map(stage))].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  )}
                  <Link className="link" href={"/dashboard?view=" + view}>
                    Reset
                  </Link>
                  <button className="btn">Apply</button>
                </form>

                {!list.length ? (
                  <section className="panel">
                    <h2>
                      {view === "Drafts"
                        ? "No matching drafts"
                        : "No matching results"}
                    </h2>
                    <p>
                      Try clearing filters or{" "}
                      {view === "Startups" ? (
                        owner ? (
                          "add a startup above."
                        ) : (
                          "check back for directory updates."
                        )
                      ) : (
                        <Link
                          className="link"
                          href={
                            view === "People"
                              ? "/dashboard/import"
                              : "/dashboard?view=People"
                          }
                        >
                          {view === "People"
                            ? "import contacts"
                            : "browse founders"}{" "}
                          →
                        </Link>
                      )}
                    </p>
                  </section>
                ) : view === "Tracker" ? (
                  <div className="overflow-x-auto rounded-xl border bg-white">
                    <table className="w-full whitespace-nowrap">
                      <thead>
                        <tr>
                          {[
                            "Contact",
                            "Company",
                            "Email status",
                            "Last activity",
                            "Outreach stage",
                          ].map((h) => (
                            <th key={h}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {pagedList.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <Link
                                className="link"
                                href={"/dashboard?view=Tracker&id=" + p.id}
                              >
                                {p.row.name}
                              </Link>
                            </td>
                            <td>{p.facts.company || "—"}</td>
                            <td>{status(p)}</td>
                            <td>
                              {p.history.length
                                ? new Date(
                                    p.history[0].created_at,
                                  ).toLocaleString("en-IN", {
                                    timeZone: "Asia/Kolkata",
                                  }) + " IST"
                                : "—"}
                            </td>
                            <td>
                              <span className="pill">{stage(p)}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="grid gap-4 lg:grid-cols-2">
                    {pagedList.map((p, i) => {
                      const company = p.company;
                      if (view === "Startups" && company) {
                        if (
                          list.findIndex(
                            (x) => x.company?.id === company.id,
                          ) !== pageOffset + i
                        )
                          return null;
                        return (
                          <section
                            className="panel grid content-start gap-3"
                            key={company.id}
                          >
                            <div className="flex items-center gap-3">
                              <span className="tile">
                                <Icon i={4} />
                              </span>
                              <h2>{company.name}</h2>
                            </div>
                            <p>{company.description}</p>
                            <div>
                              {company.industry} · {company.stage}
                            </div>
                            {url(company.website) && (
                              <a className="link" href={url(company.website)}>
                                {company.website}
                              </a>
                            )}
                            <span className="eyebrow">Founders</span>
                            {people
                              .filter((x) => x.company?.id === company.id)
                              .map((x) => (
                                <Link
                                  className="link"
                                  key={x.id}
                                  href={"/dashboard?view=Startups&id=" + x.id}
                                >
                                  {x.row.name} · {x.row.role} →
                                </Link>
                              ))}
                          </section>
                        );
                      }
                      const href = "/dashboard?view=" + view + "&id=" + p.id;
                      return (
                        <section
                          key={p.id}
                          className="panel flex flex-col gap-3"
                        >
                          <div className="flex items-center gap-3">
                            <span className="tile font-semibold">
                              {p.row.name?.slice(0, 1).toUpperCase()}
                            </span>
                            <div className="min-w-0 grow">
                              <h2>{p.row.name}</h2>
                              <p>
                                {[p.row.role, p.facts.company]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </div>
                            <span className="pill">{p.score} pts</span>
                          </div>
                          {view === "Drafts" ? (
                            <>
                              <strong>{p.draft?.subject}</strong>
                              <p className="line-clamp-3">{p.draft?.body}</p>
                            </>
                          ) : (
                            <>
                              <div>
                                {company?.industry || "Industry unavailable"} ·{" "}
                                {company?.stage || "Imported"}
                              </div>
                              <p className="rounded-lg bg-slate-50 p-3">
                                {p.reasons.join(" / ") ||
                                  "No profile keywords in common"}
                              </p>
                            </>
                          )}
                          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                            <Link
                              className="link"
                              href={
                                view === "Drafts"
                                  ? "/dashboard?id=" + p.id
                                  : href
                              }
                            >
                              View profile
                            </Link>
                            <Link
                              className="btn"
                              href={
                                "/dashboard?view=Drafts&id=" + p.id + "#compose"
                              }
                            >
                              <Icon i={5} />
                              {p.draft ? "Edit draft" : "Generate email"}
                            </Link>
                          </div>
                        </section>
                      );
                    })}
                  </div>
                )}
                {/* Pagination nav — shown for all list views */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between gap-4 pt-2 text-sm">
                    <span className="text-slate-500">
                      Page {page} of {totalPages} · {list.length} results
                    </span>
                    <div className="flex gap-3">
                      {page > 1 && (
                        <Link
                          className="link"
                          href={withParam(q, "page", String(page - 1))}
                        >
                          ← Previous
                        </Link>
                      )}
                      {page < totalPages && (
                        <Link
                          className="link"
                          href={withParam(q, "page", String(page + 1))}
                        >
                          Next →
                        </Link>
                      )}
                    </div>
                  </div>
                )}
                {view === "Tracker" && timeline(events)}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
