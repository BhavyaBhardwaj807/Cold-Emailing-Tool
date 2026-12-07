# imports

This module parses CSV, XLSX and XLS files, suggests column mappings, validates rows and prepares unique contacts for import. The repository calls Supabase only from the route. The database migration rechecks existing emails and writes the batch and contacts in one transaction.
