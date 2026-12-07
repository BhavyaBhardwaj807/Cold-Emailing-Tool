"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "./dashboard/icons";
import "./home.css";
const signup = "/account?mode=signup";
const steps = [
  [
    "Build your profile",
    "Upload your PDF and review your experience, skills and projects. Replace your resume whenever it changes.",
    "/dashboard/profile",
  ],
  [
    "Bring your contacts",
    "Import names and email addresses from CSV or Excel. Review duplicates and add new lists anytime.",
    "/dashboard/import",
  ],
  [
    "Find the right founders",
    "Search by company, industry or stage. See which parts of your profile match a founder’s work.",
    "/dashboard?view=People",
  ],
  [
    "Track your outreach",
    "Edit a draft, mark it reviewed and come back to the full activity history for each contact.",
    "/dashboard?view=Tracker",
  ],
];
function Brand() {
  return (
    <Link href="/" className="wordmark">
      <span className="logo">
        <Icon i={7} />
      </span>
      Startup Outreach
    </Link>
  );
}
export default function Home() {
  const [tab, setTab] = useState(0);
  return (
    <main className="site">
      <header>
        <div className="wrap">
          <Brand />
          <div className="jump">
            <a href="#product">Product tour</a>
            <a href="#workflow">How it works</a>
          </div>
          <div className="entry">
            <Link href="/account">Log in</Link>
            <Link className="btn" href={signup}>
              Sign up <Icon i={8} />
            </Link>
          </div>
        </div>
      </header>
      <div className="wrap hero">
        <div className="pitch">
          <span className="kicker">
            <Icon i={7} /> Outreach for startup careers
          </span>
          <h1>
            Find founders.
            <br />
            Write emails
            <br />
            <em>that fit.</em>
          </h1>
          <p>
            Turn your resume into a shortlist of relevant founders. Write a
            personal introduction and keep track of every draft in one
            workspace.
          </p>
          <div className="entry">
            <Link className="btn" href={signup}>
              Create an account <Icon i={8} />
            </Link>
            <a href="#workflow">How it works ↓</a>
          </div>
        </div>
        <section id="product" className="stage">
          <div className="demo">
            <div className="demoBar">
              <i />
              <i />
              <i />
              <span>Workspace preview</span>
            </div>
            <div className="views">
              {["Founders", "Draft", "Tracker"].map((v, i) => (
                <button
                  key={v}
                  aria-pressed={tab === i}
                  onClick={() => setTab(i)}
                >
                  <Icon i={[3, 5, 6][i]} />
                  {v}
                </button>
              ))}
            </div>
            <div className="screen" aria-live="polite">
              <span className="eyebrow">
                {
                  ["Founder discovery", "Email preview", "Activity timeline"][
                    tab
                  ]
                }
              </span>
              <div className="person">
                <b>AM</b>
                <div>
                  <h2>Arjun Maheswaran</h2>
                  <p>Founder · Rowboat Labs</p>
                </div>
              </div>
              {tab === 0 ? (
                <>
                  <div className="tags">
                    <span>AI</span>
                    <span>YC S24</span>
                  </div>
                  <div className="insight">
                    <strong>Why this could be a fit</strong>
                    <p>
                      Rowboat builds AI agents with memory. A project on
                      conversational memory would be a useful way to introduce
                      yourself.
                    </p>
                  </div>
                </>
              ) : tab === 1 ? (
                <div className="example">
                  <strong>Subject · Memory in AI agents</strong>
                  <p>Hi Arjun,</p>
                  <p>
                    How does your team decide which details an agent should
                    remember across conversations? I’d love to learn how you
                    approach that at Rowboat.
                  </p>
                </div>
              ) : (
                <div className="trail">
                  {[
                    "Founder matched",
                    "Introduction drafted",
                    "Draft reviewed",
                  ].map((v, i) => (
                    <div key={v}>
                      <Icon i={[3, 5, 6][i]} />
                      {v}
                    </div>
                  ))}
                </div>
              )}
              <button
                className="link flex items-center gap-2"
                onClick={() => setTab((tab + 1) % 3)}
              >
                {
                  ["See an example draft", "View activity", "Back to founders"][
                    tab
                  ]
                }{" "}
                <Icon i={8} />
              </button>
            </div>
          </div>
        </section>
      </div>
      <section id="workflow">
        <div className="wrap">
          <span className="eyebrow">How it works</span>
          <h2>From resume to outreach</h2>
          <p>Discover founders, build your profile and manage contacts.</p>
          <div className="steps">
            {steps.map(([name, copy, path], i) => (
              <article key={name}>
                <div>
                  <span className="tile">
                    <Icon i={[1, 2, 3, 6][i]} />
                  </span>
                  0{i + 1}
                </div>
                <h3>
                  <Link href={path}>
                    {name} <Icon i={8} />
                  </Link>
                </h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <footer className="wrap">
        <Brand />
        <Link className="link" href="/dashboard">
          Open outreach dashboard →
        </Link>
      </footer>
    </main>
  );
}
