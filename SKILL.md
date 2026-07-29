---
name: serve-doc
description: Serve a local markdown or MDX file, or a whole symlinked doc library, as a styled HTML preview on localhost with auto-reload. Use when the user asks to preview, view, render, or open a .md or .mdx file in the browser, or to add a doc to the library.
---

# Serve Doc

Renders `.md` / `.mdx` / `.markdown` as a styled HTML page on `http://localhost:8642` with TOC, mermaid diagrams, callouts, dark mode, and SSE live-reload. Zero install: a single Node script that pulls `marked` and `mermaid` from `esm.sh` in the browser.

Two modes: one doc, or the **library** — an index of docs that live in other repos, linked in by symlink.

## Quick Start

Launch in the background so the server keeps running after the tool call returns. Pass absolute paths.

```bash
# one doc
node ~/.claude/skills/serve-doc/serve-doc.mjs <absolute-path-to-file.md>

# the library index
node ~/.claude/skills/serve-doc/serve-doc.mjs --library
```

The first free port from 8642–8662 is used. Override with `--port N` or `PORT=N`. Add `--open` to launch the browser (skip when running in the background; surface the URL instead).

## Library mode

The library is one directory of symlinks, default `~/.serve-doc/library`, overridable with `SERVE_DOC_LIBRARY` or `--library <dir>`. **Each `.md` stays in the repo that owns it**; the library only holds links, so the doc is still versioned where it belongs and edits show up live.

```bash
# link docs in (idempotent: re-linking the same file is a no-op)
node ~/.claude/skills/serve-doc/serve-doc.mjs --add ~/code/some-repo/docs/design.md

# serve the index
node ~/.claude/skills/serve-doc/serve-doc.mjs --library
```

The index lists each doc newest-first by the target's mtime, showing its title (frontmatter `title:`, else filename) and its real path. Clicking through renders it at `/d/<name>/`; images resolve against the doc's own directory in its home repo.

**Removing is a UI action.** The `✕` on each row asks for confirmation, then `DELETE /api/links/<name>` unlinks the symlink. The server refuses to delete anything that is not a symlink (409), so a doc copied into the library rather than linked cannot be removed this way. The file at the other end of a link is never touched.

Name collisions get `-2`, `-3` suffixes. Broken links stay listed, tagged `broken link`, so they can be cleared from the UI.

## Behavior

- `.mdx` is rendered as markdown; leading `import`/`export` lines are stripped before render.
- Browser auto-reloads when a file changes (SSE + `fs.watch`, debounced 50ms). Library mode watches the library dir plus every linked file at its real path, and re-establishes watchers when links or inodes change.
- Binds to `127.0.0.1` only. Nothing is published anywhere.
- TOC from `h2`/`h3`, with anchor links.
- Bold-led short paragraphs become coloured callouts (`Note.`, `Warning.`, `Recommendation.`).
- Bare status words (`DROPPED`, `NEW`, `KEEP`, `UNCHANGED`, `RECOMMENDED`) get styled pills.
- `B1.` / `S2.` / `P3.` / `V4.` / `D1.` / `C5.` list prefixes become phase badges.
- Mermaid fenced blocks render via esm.sh, theme-matched.

## Operating notes

- Run via Bash with `run_in_background: true` so the user can keep the page open after the prompt returns.
- The first line of stdout is `serving <name> at http://localhost:<port>` (or `serving library <dir> (N docs) at ...`) — surface that URL.
- To stop: `lsof -i :<port> -sTCP:LISTEN` for the pid, then `kill <pid>`.
- Don't try to render JSX components in `.mdx` — MDX is treated as markdown.
- Requires Node 18+ on PATH.
- If installed somewhere other than `~/.claude/skills/serve-doc/`, adjust the path above.

## Reference Files

- [serve-doc.mjs](serve-doc.mjs) - the server (self-contained, no install step)
- [examples/demo.md](examples/demo.md) - feature showcase; run it to see every visual treatment
- [README.md](README.md) - install instructions for humans browsing the repo
