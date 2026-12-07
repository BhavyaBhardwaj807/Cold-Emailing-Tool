"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Icon } from "./icons";
const links = [
  "",
  "/profile",
  "/import",
  "?view=People",
  "?view=Startups",
  "?view=Drafts",
  "?view=Tracker",
];
const titles = [
  "Overview",
  "My Profile",
  "Import Contacts",
  "Find Founders",
  "Startup Database",
  "Email Drafts",
  "Outreach Tracker",
];
export function Navigation() {
  const path = usePathname(),
    q = useSearchParams(),
    [open, toggle] = useState(false);
  const detail = path === "/dashboard" && q.has("id");
  const active =
    path === "/dashboard"
      ? Math.max(
          0,
          q.get("view") === "Personal"
            ? 4
            : links.indexOf(
                "?view=" + (q.get("view") || (detail ? "People" : "")),
              ),
        )
      : links.indexOf(path.slice(10));
  const action = [2, 3, 3, 4, 3, 3, 5][active];
  return (
    <>
      <aside>
        <div className="brand">
          <Link href="/" onClick={() => toggle(false)}>
            <span className="logo">
              <Icon i={7} />
            </span>
            Startup Outreach
          </Link>
          <button
            aria-expanded={open}
            aria-label="Toggle navigation"
            onClick={() => toggle(!open)}
          >
            <Icon i={9} />
          </button>
        </div>
        <nav data-open={open}>
          {titles.map((title, i) => (
            <div key={title}>
              {[0, 2, 5].includes(i) && (
                <small>
                  {i === 0 ? "Workspace" : i === 2 ? "Discovery" : "Outreach"}
                </small>
              )}
              <Link
                aria-current={active === i ? "page" : undefined}
                href={"/dashboard" + links[i]}
                onClick={() => toggle(false)}
              >
                <Icon i={i} />
                {title}
              </Link>
            </div>
          ))}
        </nav>
      </aside>
      <header className="bar">
        <strong>
          {detail && active !== 5 ? "Founder Profile" : titles[active]}
        </strong>
        <Link className="pill" href="/dashboard?view=Drafts">
          Gmail
        </Link>
        <Link className="btn" href={"/dashboard" + links[action]}>
          <Icon i={action} />
          {titles[action]}
        </Link>
      </header>
    </>
  );
}
