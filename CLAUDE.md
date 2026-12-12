# Art Reference

Personal project: a static 3D reference viewer for drawing and painting practice.

## Notes live here, not in claude-notes

This is a personal project. The claude-notes workflow in the global `~/.claude/CLAUDE.md` (claude-notes folders, plan-to-notes copies, commits there) does **not** apply. Never create anything for this project under `~/Documents/Github/claude-notes/`.

- `PLAN.md`: Status (overwrite it when it changes), stages, and dated Decisions (append only).
- `GLOSSARY.md`: domain terms. Use these names in code and chat.
- `docs/adr/`: decisions that are hard to reverse.

## Resuming

When asked to continue: read `PLAN.md` (Status first), then check `git status` before trusting it. After a meaningful step (a finished feature, a change of direction), update Status and add any new decisions. There is no separate handoff step.

## Working rules

- The everyday rules in the global CLAUDE.md still apply: push back, ask grilling questions with `AskUserQuestion`.
- **Claude commits here** (this is a personal project, the exception to the global "never commit" rule). Commit after each meaningful step, once build and lint pass, with PLAN.md updated in the same commit. Commit messages: one unwrapped line per paragraph. Never push without asking.
- Keep the build static: relative `base`, `#/` URLs, no server. See `docs/adr/0001-static-site-no-backend.md`.
- Before pushing: `npm run build` and `npm run lint`.
