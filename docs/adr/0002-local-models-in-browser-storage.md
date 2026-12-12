# Local models are kept in browser storage, never in the repo

The repo is public (free GitHub Pages needs that), and most bought or downloaded models (including Mixamo exports) can't be redistributed, while GitHub also refuses files over 100 MB. So local models are imported from disk and copied into the browser's IndexedDB, and only CC0 or self-made built-in models are committed. Copying them in, rather than asking you to re-pick the file each time or linking a folder with the File System Access API (Chromium only, not on iPad), means saved scenes still open after a reload on every browser.

## Consequences

- Storage belongs to one browser on one device; clearing site data deletes your local models.
- Safari can clear storage for a site that isn't used for about 7 days; installing the app to the home screen mostly prevents this. The export file is the backup.
