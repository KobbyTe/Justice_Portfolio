# Project rules
- Use a dedicated TUS upload helper for vlog videos, keeping ordinary uploads for other media; chunking and retries improve reliability without bypassing Supabase file limits.
- Keep admin section definitions in one navigation component shared by the mobile section picker and desktop tabs; this prevents navigation labels from drifting.
- Share the responsive navigation-height CSS token between the fixed public navigation and homepage top clearance; this prevents content collisions on short screens and notched devices.
- Keep the homepage introduction and page-link directory lightweight; detailed content belongs to its existing public pages, with api/render.js matching those placements for search engines.