# Methodology

## Approach

Start with evidence the applicant can review. A saved profile describes their experience, while imports and a curated directory supply prospective recipients. Keyword ranking helps decide whom to research first. The applicant writes a reason, inspects the generated message, edits it, and previews before sending. The only delivery paths are a designated test mailbox (owner only) and the applicant's own Gmail account via OAuth.

## Data sourcing

The [YC India directory](https://www.ycombinator.com/companies/location/india) supplied the initial shortlist. Individual company listings supported the 30 founder and company pairs. Selection prioritised technical products and identifiable founders with public profiles. Cohort labels are recorded as historical stage markers. The [source register](database-and-email-approach.md) lists each reference.

This is a convenience sample with an accelerator bias. It does not represent all Indian startups. Current financing, headcount and hiring status are unknown.

## Email-finding method

Review permitted professional pages manually for a directly attributed address. Keep the citation alongside the address and classify it as unverified. Omit guessed or inferred addresses. The sample has no seeded founder addresses. The application neither probes mailboxes nor sends verification messages. Manual review is needed to assess source credibility before writing.

## Matching and personalisation

The server compares distinct lowercased tokens from each profile field against the target's role, company, product, industry, and background. Common words and the applicant's own name are excluded. Each field contributes up to three matching terms. Skills, interests, and career goals contribute five points per match; education two; all other fields three. Any positive score qualifies as relevant. Scores are a sorting aid, not a probability of reply.

AICredits receives the structured profile, the target's professional facts, matched overlaps, and the applicant's reason. The prompt requests concise evidence-based text under 120 words. Zod validates the output shape and lengths. The reviewer must check factual accuracy because structural validation cannot detect invented claims. Regeneration replaces unsaved text. The original explanation is shown during editing to support review.

## Gmail OAuth integration

The applicant connects their own Gmail account via OAuth 2.0 (PKCE flow, `gmail.compose` and `gmail.metadata` scopes). The connection — including a 30-day encrypted refresh token — is stored in an `httpOnly` cookie sealed with AES-256-GCM. The application never stores credentials in the database or logs.

Actions available after connecting: save a draft directly to Gmail Drafts, send via Gmail (requires a two-step review confirmation), and check whether a sent thread has received a reply. Disconnect revokes Google access immediately.

## Performance design

Four latency problems were identified and resolved.

**Token refresh.** The access token and its expiry are cached inside the existing encrypted cookie alongside the refresh token. On each action, the server checks whether the token has more than 60 seconds of remaining life. Only when it does not is a refresh call made. A module-level single-flight map prevents two concurrent requests for the same user from each triggering a separate exchange call. The OAuth callback stores the initial access token on connect so the first action never needs to refresh.

**Parallel reply checking.** Reply checks previously iterated sent threads one at a time. They now run up to five in parallel using a self-contained concurrency limiter (`withConcurrency`). Each thread fetch uses `Promise.allSettled` semantics so a single failure does not abort the batch. Rate-limit responses (HTTP 429) trigger exponential back-off with up to three retries before the thread is marked as failed and skipped. The result message reports how many threads were checked and how many could not be reached.

**Workspace data fetching.** Public reference tables — startups, founders, and founder emails — are fetched once on the server and cached for five minutes using `unstable_cache` with named tags. All ten original Supabase queries now run in a single `Promise.all`. Private per-user tables (contacts, drafts, events, Gmail items) are always fetched fresh without cross-user caching. Outreach events and Gmail items are limited to the most recent 500 rows instead of unbounded sequential pagination.

**List pagination.** The dashboard people list is sliced server-side before rendering. The default page size is 25 records; 50 is available. All existing search, filter, and sort parameters are preserved across page navigation. A `page=1` reset is injected when filters are applied to prevent stale offsets. Database indexes were added for the columns most frequently used in filters and sorts: `contacts(user_id, name, id)`, `contacts(user_id, email)`, `outreach_events(user_id, created_at desc)`, `gmail_items(user_id, created_at desc)`, `founders(directory_public, id)`, and others.

**Cache invalidation.** When the workspace owner saves or updates a startup or founder record via `saveResearch`, the server calls `revalidateTag` with `{ expire: 0 }` for both the `startups` and `founders` cache tags, ensuring the next dashboard load reflects the change.

## Tools and AI used

Codex assisted with implementation and public directory review. The existing OpenAI SDK client handles AICredits requests on the server. Nodemailer constructs RFC 5322 messages for both SMTP test delivery and Gmail API raw payloads. Test doubles exercise generation, SMTP, and Gmail actions without contacting real recipients.

## Tech stack and architecture

Next.js 16 App Router. Server Components read and render data; Server Actions validate and apply writes; a React client component handles compose, preview, and confirm state. Supabase Auth identifies the user. PostgreSQL stores the directory, one current draft per target, timestamped outreach events, and Gmail item tracking rows. Row-level security and service-role grants reserve shared tables for server-only access. The Supabase server client uses the service role key; the browser client uses the anon key with RLS.

## Costs

At an assumed five minutes per founder, 1,000 manual reviews take about 83.3 hours multiplied by the researcher's rate. For 1,000 AI generations, multiply total input and output tokens separately by their model's rate per million. Include retries, hosting, and SMTP or Gmail plan costs. No invoice or measured token baseline is available.

## Limitations and trade-offs

Shared imports require a single trusted owner. Keyword matching misses synonyms and can reward coincidental overlap. Imported rows may lack product details. Profiles can go stale. The people list is paginated for rendering but filtering and scoring still operate over all records loaded from the database — this works at present scale but would need server-side filtering if the directory grows to tens of thousands of rows. SMTP acceptance does not guarantee inbox delivery. Gmail send logging and delivery confirmation are separate operations; a process crash between them can leave a row in `Check Gmail` status.

## Future work

Add source review dates, correction workflows, and deletion audit trails. Introduce per-tenant import ownership so shared imports do not require a single global owner. Move filtering and ranking to the database to support larger directories. Evaluate recommendations with human-labelled top-ten result sets. Record cost per reviewed draft and audit unsupported claims before introducing semantic or vector-based matching.
