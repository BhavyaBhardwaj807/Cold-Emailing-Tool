# Startup Outreach

Startup Outreach helps applicants discover Indian startup founders, compare their experience with a company’s work, and review personalised emails in test mode. The dashboard links profiles, imports, a 30-company research directory, ranked people, editable drafts and an activity tracker.

## Workspace setup

Follow Local setup below before starting the server. This project extends an existing Supabase database. The migrations require the original user_profiles, startups, founders, founder_emails, contacts, import_batches, email_drafts and outreach_events tables. They do not bootstrap an empty project. On a development copy, run missing migrations in filename order through the SQL Editor. Inspect duplicate website, founder and email records before applying [the workspace migration](supabase/migrations/20261206000200_workspace.sql). It seeds the sample, enables RLS and removes direct browser access to shared tables. Resolve any uniqueness conflicts before retrying. Never apply it blindly to a shared production project.

Apply [personal workspaces](supabase/migrations/20261207000000_personal_workspaces.sql) after the workspace migration and before deploying this version. Check any pre-existing global unique constraint on contacts.email against the requirement that different accounts can import the same address. The migration retains legacy records and enables account-specific import checks. Only seeded directory entries are marked for shared access. Review those entries for private edits before rollout.

Enable email/password sign-ups in Supabase Auth and set the confirmation Site URL to the deployed site. Open /account?mode=signup to register. Confirm the email if prompted and sign in. Set OUTREACH_OWNER_ID to the verified administrator UUID for access to legacy unassigned contacts, directory editing and restricted test delivery. Leave it unset to disable these privileges. Each signed-in account can manage its own imports, drafts and activity. The selected profile and professional facts are sent to the model for generation.

Set SMTP_HOST, SMTP_PORT (465 for implicit TLS or 587 for STARTTLS), SMTP_USER, SMTP_PASSWORD and SMTP_FROM (bare authorised address). Set TEST_EMAIL_RECIPIENT to one mailbox you control. Never use a prospect address. Restart the server. Nodemailer checks the requested address against this setting and sets the SMTP envelope explicitly. No CC, BCC or campaign delivery is available. Without SMTP use preview and save only.

## Demonstration and checks

1. Run pnpm dev and sign in at /dashboard/profile. Upload a sample resume mentioning voice AI, review and save. Reload to verify persistence.
2. Import a small CSV with name, email, company and role using synthetic example.org addresses. Confirm the imported count after deduplication.
3. Open /dashboard and filter Find people for Bolna AI. Check the AI overlap and source. In Startups, add or edit sourced records. Use HTTPS links. Stage shows YC cohort for seed entries.
4. Enter a reason, generate, inspect the explanation, edit and save. Reopen Drafts and verify the edits. Without model access compose manually. Preview, check the mailbox and send a test only to yourself.
5. Check the mailbox and tracker. Generated counts generation events, saved drafts counts current rows, and tests count accepted SMTP submissions. Manual status changes append history. One individual may appear separately in imports and the directory.
6. Run pnpm typecheck, pnpm lint, pnpm test, pnpm test:e2e and pnpm build. Browser tests cover the landing page and mocked resume review. Outreach integration uses mocked services. Live persistence, dashboard totals and inbox delivery require the manual steps above.

Screenshots pending — capture ranked people, founder details, email preview and activity using synthetic data.

See [methodology](docs/methodology.md) and [research sources](docs/database-and-email-approach.md).

One Next.js App Router application hosts React pages and Route Handlers. See [architecture](docs/architecture.md) and the [SDD workflow](docs/sdd/README.md). The stack uses strict TypeScript, Tailwind CSS, shadcn/ui configuration, Zod, Vitest and Playwright.

## Local setup

Use Node.js 24 and pnpm. From the repository root run

```sh
pnpm install
cp .env.example .env.local
pnpm exec playwright install chromium --only-shell
pnpm dev
```

PowerShell also accepts `Copy-Item .env.example .env.local`. APP_URL defaults to http://localhost:3000. Keep all credentials server-side in ignored local files.

Open [the homepage](http://localhost:3000) and [health](http://localhost:3000/api/health). Stop development with Ctrl+C before building.

## Test resume profiles locally

1. Use a development Supabase project with the existing `public.user_profiles` table. Apply [the profile migration](supabase/migrations/20261206000100_resume_profiles.sql). It adds a unique owner linked to Supabase Auth. Existing rows remain in the table. Assign their `user_id` only when you can verify the owner.
2. Create a confirmed test user under **Authentication → Users** in Supabase. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and either `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`.
3. Add `AICREDITS_API_KEY` and `AICREDITS_MODEL` for a [chat model that supports JSON mode](https://aicredits.in/docs/structured-outputs). `AICREDITS_BASE_URL` defaults to `https://api.aicredits.in/v1`. Start or restart `pnpm dev`.
4. Open [Professional profile](http://localhost:3000/dashboard/profile), sign in, and upload a text-based PDF up to 4 MB and 20 pages. Review and edit the extracted fields. Check that refreshing before saving leaves the existing database row as it was.
5. Select **Save profile**, reload, and confirm the edits are present. In Supabase, verify that `full_name`, `resume_text`, and `extracted_profile` belong to the signed-in user's `user_id`. Sign in as a different test user to check that the first user's profile stays private.
6. Try a scanned PDF and confirm the page asks for a text-based PDF or OCR. The automated tests exercise PDF parsing, AI response validation, and the review workflow with mocked external services.

## Test contact import locally

1. Use a development Supabase project with the existing `public.contacts` and `public.import_batches` tables. Apply [the import migration](supabase/migrations/20261206000000_contact_import.sql) using the Supabase SQL Editor or your migration workflow.
2. Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in `.env.local`. The server also accepts the legacy `SUPABASE_SERVICE_ROLE_KEY`. Start or restart `pnpm dev`.
3. Open [Import contacts](http://localhost:3000/dashboard/import). Upload a CSV or use the same data in the first sheet of an XLSX or XLS file. Use a header row, a new valid email, a second row with the same email in different casing, an existing contact email, and a row with a missing name or malformed email. You can also include an invalid LinkedIn URL and a Website column.
4. Check the preview and total, change an automatically selected column or map a custom header manually, then select **Validate contacts**. Check the row messages and import the ready contacts.
5. Check the result counts and confirm the new contact points to its batch in Supabase. Verify the batch's filename, total rows and imported rows. Re-upload the same file and confirm the previously saved email is now marked as an existing contact.

Files are limited to 4 MB, 10,000 data rows and 100 columns. XLSX files have an additional 32 MB expanded size limit. Blank rows are skipped and the preview shows up to 15 data rows. Website mapping is available for review only because the contacts table has no website field. Keep the import page and API behind private access when deploying.

## Commands

| pnpm command                 | Purpose                                          |
| ---------------------------- | ------------------------------------------------ |
| dev                          | Start development                                |
| lint / typecheck             | Run ESLint or strict TypeScript checks           |
| test                         | Run unit and integration tests                   |
| test unit / test integration | Filter by directory                              |
| test:watch                   | Watch Vitest tests                               |
| test:e2e                     | Start or reuse the local server and run Chromium |
| format / format:check        | Apply or check Prettier                          |
| build / start                | Build production output, then serve it           |
