## Approach

Start with evidence the applicant can review. A saved profile describes their experience, while imports and a curated directory supply prospective recipients. Ranking helps decide whom to research. The applicant then writes a reason, inspects the generated message, edits it and previews a test. The only delivery path targets a designated mailbox.

## Data sourcing

The [YC India directory](https://www.ycombinator.com/companies/location/india) supplied the initial shortlist. Individual company listings supported the 30 founder and company pairs. Selection prioritised technical products and identifiable founders. Cohorts are recorded as historical stage markers. The [source register](database-and-email-approach.md) lists each reference. This is a convenience sample with an accelerator bias. It does not represent all Indian startups.

## Email-finding method

Review permitted professional pages manually for a directly attributed address. Keep the citation alongside the address and classify it as unverified. Omit guessed addresses. The sample has no founder addresses. The application neither probes mailboxes nor sends verification messages. Manual review is needed to assess source credibility.

## Matching and personalisation

The server compares distinct lowercased terms from each profile field against the person's role, name, organisation, sector, product and background. It excludes the applicant name and common words. Each field contributes up to three terms. Skills, interests and goals contribute five points per term, education two, and other fields three. For example, AI in skills and banking in education contribute seven points when both appear. Any positive score counts as relevant. A score is a sorting aid, not a probability.

AICredits receives the structured profile, selected professional facts, overlaps and reason. The prompt requests concise evidence-based text. Zod checks the output shape and lengths. The reviewer must check factual accuracy because structural validation cannot detect invented claims. Regeneration replaces unsaved text. The original explanation is shown during editing.

## Tools and AI used

Codex assisted with implementation and public directory review. The existing OpenAI SDK client handles AICredits requests on the server. Test doubles exercise generation and SMTP without contacting prospects. No live spend was measured for the new workflow.

## Tech stack and architecture

Next.js Server Components read data, Server Actions validate writes, and a React editor handles preview state. The existing profile and import handlers remain in place. Supabase Auth identifies the owner. PostgreSQL stores the directory, one current draft per target and timestamped events. RLS and revoked browser grants reserve shared tables for the server. Nodemailer uses a fixed SMTP envelope.

## Costs

At an assumed five minutes per founder, 1,000 reviews take about 83.3 hours. Multiply by the researcher rate. For 1,000 generations, multiply total input and output tokens separately by their model rates per million and divide by one million. Include retries and add hosting and SMTP plan costs. No invoice or measured token baseline is available.

## Limitations and trade-offs

Shared imports require a single trusted owner. Exact words miss synonyms and can reward coincidental overlap. Imported rows may lack product details. Profiles can go stale. Dashboard reads are paged but aggregated in memory. SMTP acceptance does not guarantee inbox delivery. Logging and delivery are separate operations.

## Beyond the product (brownie points)

Future work could add source review dates, corrections and deletion workflows, per-tenant import ownership and database-side ranking. Evaluate recommendations with human-labelled top-ten results, record cost per reviewed draft, and audit unsupported claims before introducing semantic matching.
