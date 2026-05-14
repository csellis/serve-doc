# Contributing to serve-doc

Thanks for the interest. This project is small on purpose: one Node script, no dependencies, no build step. Keep contributions in that spirit.

## Quick start

```bash
git clone https://github.com/csellis/serve-doc
cd serve-doc
node serve-doc.mjs examples/demo.md
```

Open the printed URL. Edit `examples/demo.md`, save, watch the browser reload. That's the dev loop.

## Project layout

```
serve-doc/
├── SKILL.md          # Claude Code skill manifest (Claude-facing)
├── README.md         # human-facing intro
├── serve-doc.mjs     # the server (single file, no deps)
├── examples/
│   └── demo.md       # feature showcase, doubles as a smoke test
├── assets/
│   └── screenshot.png
├── .github/
│   ├── ISSUE_TEMPLATE/
│   └── PULL_REQUEST_TEMPLATE.md
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
├── SECURITY.md
└── LICENSE
```

## Ground rules

- **Zero install.** No `package.json` dependencies. The browser pulls `marked` and `mermaid` from `esm.sh`; the server uses only Node built-ins. Don't add npm deps without opening an issue first to discuss tradeoffs.
- **One file.** `serve-doc.mjs` stays a single self-contained script. Splitting it into modules is the kind of refactor that needs a strong reason.
- **Node 18+.** Uses `fs.watch`, ESM, top-level `await`. No transpilation, no TypeScript.
- **Style.** Two-space indent, no semicolons, single quotes, trailing commas. Match what's already there.

## What I welcome

- Bug fixes (especially correctness bugs in the renderer or watcher).
- New visual treatments that are clearly useful in real docs.
- Improvements to `examples/demo.md` that exercise edge cases.
- Documentation polish.

## What I'll likely push back on

- New dependencies.
- Build tooling (webpack, vite, tsc).
- Breaking changes to the CLI surface (`serve-doc <file>`).
- Features that only make sense for one person's workflow.

## Submitting a change

1. Open an issue first for anything bigger than a one-line fix. Saves both of us time if direction needs aligning.
2. Run the demo (`node serve-doc.mjs examples/demo.md`) and verify nothing visibly regresses. There's no test suite; the demo is the test.
3. Open a PR. Reference the issue. Use the PR template checklist.
4. Be patient. This is a side project.

## Reporting bugs

Use the bug report issue template. Include:
- The exact markdown that triggers the bug (or a minimal reproducer).
- Browser and Node version.
- What you expected vs what you got.

## Reporting security issues

See [SECURITY.md](SECURITY.md). Don't open a public issue for vulnerabilities.

## Code of conduct

See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Be decent.
