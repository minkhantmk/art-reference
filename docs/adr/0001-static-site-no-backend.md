# Static site with no backend, storage built so sync can be added later

The app is a static site: Vite, React and React Three Fiber, built with relative paths and `#/` URLs, so the same build runs on GitHub Pages under `/art-reference/`, at the root of any other static host, or offline as an installed app (PWA). There's no server, so scenes and local models live in the browser, and moving them between laptop and iPad is done by exporting and importing a file. All saving and loading goes through one storage layer, so a cloud sync option (e.g. Supabase, a Drive folder) can be added later without forcing a backend on every host.

## Consequences

- Nothing syncs between devices on its own; the export file is the backup too.
- Saving to and loading from storage is asynchronous throughout, so swapping in a remote store later doesn't mean rewriting the places that call it.
