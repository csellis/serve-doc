---
title: serve-doc — feature tour
---

# serve-doc demo

This file exercises every visual treatment serve-doc applies. Open it with:

```bash
node ~/.claude/skills/serve-doc/serve-doc.mjs ~/.claude/skills/serve-doc/examples/demo.md
```

Then try the keys: `/` to jump, `t` to toggle TOC, `d` to toggle dark mode.

## Callouts

Bold-led short paragraphs (text starts with `**Word.**`) get promoted into coloured boxes. Colour is picked by the first word.

**Note.** Blue is the default informational tone. Used for context, definitions, "Today" or "Proposed" framings.

**Recommendation.** Green means a positive decision or new direction.

**Warning.** Amber means a tradeoff or caveat worth flagging.

**Compliance.** Red means risk, removed scope, or a hard failure.

**Pattern.** Anything that isn't keyword-matched falls back to a neutral grey box.

## Status pills

Bare uppercase status words get wrapped in coloured pills inline: NEW endpoint shipped, the old one was DROPPED, the schema is UNCHANGED, the keys are KEEP-as-is, and the rollout strategy is RECOMMENDED for next quarter.

## Phase badges

List items starting with a phase prefix (`B1.`, `S2.`, etc.) get a compact monospace badge:

- **B1.** Bootstrap the database connection.
- **S2.** Set up the schema migration.
- **P3.** Provision the worker queue.
- **V4.** Verify metrics flow end-to-end.
- **D1.** Document the deploy runbook.
- **C5.** Cut a release candidate.

## Tables

| Column | What it means | Example |
|--------|---------------|---------|
| `--port N` | Override the default port | `--port 9000` |
| `PORT=N` | Same, via env | `PORT=9000` |
| `<file>` | The markdown to render | `~/notes/draft.md` |

## Code

Inline `code` looks like `this`. Fenced code keeps syntax characters:

```ts
const greet = (name: string): string => `hello, ${name}`
greet('world')
```

```bash
lsof -i :8642 -sTCP:LISTEN
kill 12345
```

## Mermaid

A sequence diagram:

```mermaid
sequenceDiagram
    participant Editor
    participant Server as serve-doc
    participant Browser
    Editor->>Server: file save (fs.watch)
    Server-->>Browser: SSE: reload
    Browser->>Server: GET /
    Server-->>Browser: rendered HTML
```

A flowchart:

```mermaid
flowchart LR
    A[markdown file] --> B[Node server]
    B --> C{browser}
    C -->|esm.sh| D[marked]
    C -->|esm.sh| E[mermaid]
    D --> F[styled HTML]
    E --> F
```

## Headings and anchors

Hover an `h2` or `h3` to reveal the `#` anchor. Click it to copy a stable URL fragment.

### Subsection one

Lorem ipsum, but make it engineering. Bullet points work as you'd expect:

- one
- two
- three with a [link](https://github.com)

### Subsection two

Block quotes:

> The best documentation is the kind you'll actually open.

Horizontal rules separate sections:

---

That's the tour. If something on this page looks off, that's a bug in the renderer, not your file.
