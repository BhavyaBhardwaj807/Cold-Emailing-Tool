# Modular monolith

One repository builds one Next.js application for a single deployment. App Router pages render the UI. Route Handlers under `src/app/api` own HTTP contracts. GET /api/health reports only whether the app can respond.

Keep business logic in the owning directory under `src/modules`. Each README defines its boundary. Compose capabilities in pages or handlers through explicit interfaces. Avoid importing another module's internals. Keep shared UI, types and utilities in components, types and lib respectively.

Read configuration on demand on the server. Never serialize credentials into page props or responses. Contact import uses the Supabase server client and restricted database functions for duplicate lookup and transactional writes.
