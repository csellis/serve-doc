---
name: serve-doc
description: Serve a local markdown or MDX file as a styled HTML preview on localhost with auto-reload. Use when the user asks to preview, view, render, or open a .md or .mdx file in the browser.
---

# Serve Doc

Renders any `.md` / `.mdx` / `.markdown` file as a styled HTML page on `http://localhost:8642` with TOC, mermaid diagrams, callouts, dark mode, and SSE live-reload on file changes. Zero install: a single Node script that pulls `marked` and `mermaid` from `esm.sh` in the browser.

## Quick Start

Launch in the background so the server keeps running after the tool call returns. Pass the absolute path to the file.

```bash
node ~/.claude/skills/serve-doc/serve-doc.mjs <absolute-path-to-file.md>
```

The first free port from 8642–8662 is used. Override with `--port N` or `PORT=N`. Add `--open` to launch the user's default browser automatically (skip this when running in the background; surface the URL instead).

The bundled path above (`~/.claude/skills/serve-doc/serve-doc.mjs`) is the preferred invocation for the skill — it avoids the `npx` cold-start hit on every run. Fall back to `npx serve-doc <file>` only if the skill isn't installed locally.

## Behavior

- `.mdx` is rendered as markdown; leading `import`/`export` lines are stripped before render.
- Browser auto-reloads when the file changes on disk (SSE + `fs.watch`, debounced 50ms).
- Binds to `127.0.0.1` only.
- TOC built from `h2`/`h3`. Headings get anchor links.
- Bold-led short paragraphs become coloured callouts (`Note.`, `Warning.`, `Recommendation.`).
- Bare status words (`DROPPED`, `NEW`, `KEEP`, `UNCHANGED`, `RECOMMENDED`) get styled pills.
- `B1.` / `S2.` / `P3.` / `V4.` / `D1.` / `C5.` list prefixes become phase badges.
- Mermaid fenced blocks render via esm.sh, theme-matched to light/dark.

## Operating notes

- Run via Bash with `run_in_background: true` so the user can keep the page open after the prompt returns.
- The first line of stdout is `serving <name> at http://localhost:<port>` — surface that URL.
- To stop: `lsof -i :<port> -sTCP:LISTEN` to find pid, then `kill <pid>`.
- Don't try to render JSX components in `.mdx` — this skill treats MDX as markdown.
- If installed somewhere other than `~/.claude/skills/serve-doc/`, adjust the path in the command above.

## Reference Files

- [serve-doc.mjs](serve-doc.mjs) - the server (self-contained, no install step)
- [examples/demo.md](examples/demo.md) - feature showcase; run it to see every visual treatment
- [README.md](README.md) - install instructions for humans browsing the repo
