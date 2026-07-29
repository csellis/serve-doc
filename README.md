# serve-doc

[![npm version](https://img.shields.io/npm/v/serve-doc.svg)](https://www.npmjs.com/package/serve-doc)
[![node](https://img.shields.io/node/v/serve-doc.svg)](https://nodejs.org)
[![license](https://img.shields.io/npm/l/serve-doc.svg)](LICENSE)

A zero-install styled previewer for `.md` / `.mdx` / `.markdown` files. Runs on `localhost`, live-reloads on save. One file, no npm dependencies. Doubles as a Claude Code skill.

Built for prepping docs you're about to share, reviewing PRDs, or just reading long markdown in a real browser instead of a code editor.

![serve-doc rendering its own demo file in dark mode](assets/screenshot.png)

## Quick start

The fastest way, no install:

```bash
npx serve-doc path/to/file.md
# or: pnpm dlx serve-doc path/to/file.md
# or: bunx serve-doc path/to/file.md
```

Add `--open` and it'll launch the browser for you:

```bash
npx serve-doc path/to/file.md --open
```

## Why this?

If you write engineering docs in markdown (PRDs, RFCs, design docs), most previewers were built for a different job:

- VS Code's built-in preview lives in the editor pane and uses wiki styling.
- `grip` renders through the GitHub API: opinionated, rate-limited, online-only.
- `glow` is terminal-only.
- Generic marked CLIs dump raw HTML with no TOC and no live-reload.

`serve-doc` is built for the doc-review use case: real browser, real typography, instant reload on save, theme-matched mermaid, plus light post-processing that turns bold-led paragraphs into callouts and `B1.` / `S2.` list prefixes into phase badges. One file, zero npm dependencies (the browser pulls `marked` and `mermaid` from `esm.sh`).

## What you get

- **TOC sidebar** auto-built from `h2` / `h3` headings, with scroll-spy.
- **Mermaid diagrams** that match light/dark theme.
- **Coloured callouts**: bold-led paragraphs starting with `Note.`, `Warning.`, `Recommendation.`, etc. get promoted to styled boxes.
- **Status pills**: bare `DROPPED`, `NEW`, `KEEP`, `UNCHANGED`, `RECOMMENDED` get wrapped in pills.
- **Phase badges**: `B1.` / `S2.` / `P3.` / `V4.` / `D1.` / `C5.` list prefixes become compact badges.
- **YAML frontmatter** is stripped from the rendered output; a `title:` key becomes the page title.
- **Local images** (`![](./diagram.png)`) resolve relative to the doc's directory.
- **Dark mode** that respects system preference and persists across reloads.
- **Live reload** via SSE + `fs.watch`. Save in your editor, the browser refreshes.
- **Keyboard shortcuts**: `/` to jump to a section, `t` to toggle TOC, `d` to toggle dark mode.

## Install options

### As a one-shot (no install)

```bash
npx serve-doc <file.md>
```

### Globally

```bash
npm i -g serve-doc
serve-doc <file.md>
```

### As a Claude Code skill

```bash
git clone https://github.com/csellis/serve-doc ~/.claude/skills/serve-doc
```

Claude Code auto-discovers it on next launch. Then ask Claude to "preview this markdown file" or "open foo.md in the browser."

### From source

```bash
git clone https://github.com/csellis/serve-doc
cd serve-doc
node serve-doc.mjs <file.md>
```

## Library mode

Instead of one file at a time, keep an index of the docs you're working on. The docs stay in
the repos that own them; the library holds symlinks.

```bash
serve-doc --add path/to/doc.md      # link it in
serve-doc --library --open          # serve the index
```

The index lists every doc newest-first by the target's modified time, with its title
(frontmatter `title:`, else filename) and the real path it points at. Click through to render
it; images resolve against the doc's own directory in its home repo, and live-reload watches
the target, so editing in the source repo refreshes the page.

`✕` on a row removes the entry: it deletes the symlink and nothing else. The server refuses
(409) to delete anything that isn't a symlink, so a file copied into the library rather than
linked can't be removed this way. Broken links stay listed and tagged so you can clear them.

Library path resolution, in order: `--library <dir>`, `SERVE_DOC_LIBRARY`,
`~/.serve-doc/library`. A directory passed as the positional argument is served as a
library too.

Note. Symlink targets are absolute paths, so a committed library resolves only on the machine
that made it.

## Options

| Flag | Default | Notes |
|------|---------|-------|
| `--port N` | `8642` | First free port from `N`..`N+20` is used if `N` is taken. |
| `PORT=N` (env) | `8642` | Same as `--port`. |
| `--open`, `-o` | off | Open the served URL in your default browser on startup. |
| `--library [dir]` | `~/.serve-doc/library` | Serve the library index instead of one file. |
| `--add <file...>` | — | Symlink docs into the library, then exit. Idempotent. |
| `SERVE_DOC_LIBRARY` (env) | — | Library path; `--library <dir>` wins. |

The server binds to `127.0.0.1` only.

## Demo

The bundled demo exercises every visual treatment:

```bash
npx serve-doc node_modules/serve-doc/examples/demo.md --open
# from a clone: pnpm demo:open
```

## Stop the server

```bash
lsof -i :8642 -sTCP:LISTEN   # find the pid
kill <pid>
```

Or just `Ctrl-C` if it's running in the foreground.

## Requirements

- Node 18+ (uses `fs.watch`, ESM, top-level `await`).
- A browser that can reach `esm.sh` (the renderer is pulled at page load). Bun works as an alternative runtime: `bun serve-doc.mjs file.md`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Open an issue first for anything bigger than a one-line fix. Code of conduct: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Security: [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
