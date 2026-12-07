import { ProfileWorkspace } from "@/components/profile/profile-workspace";

export const metadata = { title: "Professional profile | Startup Outreach" };

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const { mode } = await searchParams;
  return (
    <>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 ">
        <h1 className="text-3xl font-semibold tracking-tight ">
          Professional profile
        </h1>
        <p className="mt-2 mb-6 text-sm text-muted-foreground sm:text-base">
          Upload your resume, review the extracted details, and save your
          profile.
        </p>
        <ProfileWorkspace key={mode} register={mode === "signup"} />
      </main>
    </>
  );
}
