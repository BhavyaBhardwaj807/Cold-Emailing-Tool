import Link from "next/link";
import { ImportWizard } from "@/components/imports/import-wizard";

export const metadata = { title: "Import contacts | Startup Outreach" };

export default function ImportPage() {
  return (
    <>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 ">
        <div className="mb-6">
          <h1 className="text-3xl font-semibold tracking-tight ">
            Import contacts
          </h1>
          <p className="mt-2 text-sm text-muted-foreground sm:text-base">
            Add another list anytime. We check email addresses against your
            existing contacts before saving.{" "}
            <Link className="link" href="/dashboard">
              View import history →
            </Link>
          </p>
        </div>
        <ImportWizard />
      </main>
    </>
  );
}
