import Link from "next/link";
import { ProfileWorkspace } from "@/components/profile/profile-workspace";
import { Icon } from "../dashboard/icons";
export default async function Account({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const signup = (await searchParams).mode === "signup";
  return (
    <main className="account">
      <div className="accountIntro">
        <Link className="wordmark" href="/">
          <span className="logo">
            <Icon i={7} />
          </span>
          Startup Outreach
        </Link>
        <div>
          <h1>
            Pick up where
            <br />
            you left off.
          </h1>
          <p>
            Keep your resume, contacts and draft history together, even as your
            search changes.
          </p>
        </div>
        <Link href="/">← Back to home</Link>
      </div>
      <div className="authForm">
        <ProfileWorkspace authOnly register={signup} />
      </div>
    </main>
  );
}
