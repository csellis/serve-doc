#!/usr/bin/env node
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'

const DOC_EXT = ['.md', '.mdx', '.markdown']
const FLAGS_WITH_VALUE = new Set(['--port', '--library'])
const DEFAULT_LIBRARY = path.join(os.homedir(), '.serve-doc', 'library')

const usage = `usage:
  serve-doc <file.md>                                    serve one doc
  serve-doc --library [dir]                              serve the doc library index
  serve-doc <dir>                                        serve that dir as a library
  serve-doc --add <file.md> [more.md ...] [--library d]   link docs into the library

flags: --port N (default 8642) · --open|-o · --library <dir>
env:   PORT · SERVE_DOC_LIBRARY (default ~/.serve-doc/library)

The library holds symlinks; each .md stays in the repo that owns it. Removing an
entry, from the index UI, unlinks the symlink only and never touches the file it
points at.`

const argv = process.argv.slice(2)
const has = (...names) => names.some((n) => argv.includes(n))
const valueOf = (name) => {
  const i = argv.indexOf(name)
  if (i < 0) return undefined
  const v = argv[i + 1]
  return v && !v.startsWith('-') ? v : undefined
}
const positionals = []
for (let i = 0; i < argv.length; i++) {
  if (FLAGS_WITH_VALUE.has(argv[i])) { i++; continue }
  if (!argv[i].startsWith('-')) positionals.push(argv[i])
}

if (has('-h', '--help')) { console.log(usage); process.exit(0) }
if (!positionals.length && !has('--library')) { console.error(usage); process.exit(1) }

const expandHome = (p) => (p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p)
const tildify = (p) => (p.startsWith(os.homedir() + path.sep) ? '~' + p.slice(os.homedir().length) : p)
const resolveArg = (p) => path.resolve(expandHome(p))

// --add: symlink docs into the library and exit. Never copies, never moves.
const linkIntoLibrary = (dir, given) => {
  const src = resolveArg(given)
  if (!fs.existsSync(src)) throw new Error(`file not found: ${src}`)
  if (!DOC_EXT.includes(path.extname(src).toLowerCase())) throw new Error(`not a markdown file: ${src}`)
  fs.mkdirSync(dir, { recursive: true })
  const base = path.basename(src)
  let name = base
  for (let n = 2; ; n++) {
    const dest = path.join(dir, name)
    const existing = fs.lstatSync(dest, { throwIfNoEntry: false })
    if (!existing) break
    // Same file already linked under this name: nothing to do.
    try { if (existing.isSymbolicLink() && fs.realpathSync(dest) === fs.realpathSync(src)) return { name, already: true } } catch {}
    name = base.replace(/(\.[^.]+)$/, `-${n}$1`)
  }
  fs.symlinkSync(src, path.join(dir, name))
  return { name, already: false }
}

const libraryFromFlag = valueOf('--library') || process.env.SERVE_DOC_LIBRARY
const positionalDir = positionals[0] && fs.statSync(resolveArg(positionals[0]), { throwIfNoEntry: false })?.isDirectory()
  ? resolveArg(positionals[0])
  : undefined
const libraryRoot = positionalDir || resolveArg(libraryFromFlag || DEFAULT_LIBRARY)
const libraryMode = has('--library') || !!positionalDir

if (has('--add')) {
  if (!positionals.length) { console.error('serve-doc --add: no files given'); process.exit(1) }
  for (const p of positionals) {
    try {
      const { name, already } = linkIntoLibrary(libraryRoot, p)
      console.log(`${already ? 'already linked' : 'linked'} ${name} -> ${tildify(resolveArg(p))}`)
    } catch (e) {
      console.error(`serve-doc: ${e.message}`)
      process.exitCode = 1
    }
  }
  process.exit(process.exitCode || 0)
}

const file = libraryMode ? undefined : resolveArg(positionals[0])
if (!libraryMode) {
  if (!fs.existsSync(file)) {
    console.error(`serve-doc: file not found: ${file}`)
    process.exit(1)
  }
  const ext = path.extname(file).toLowerCase()
  if (!DOC_EXT.includes(ext)) {
    console.error(`serve-doc: expected .md / .mdx / .markdown, got ${ext || '(none)'}`)
    process.exit(1)
  }
} else {
  fs.mkdirSync(libraryRoot, { recursive: true })
}

const requestedPort = valueOf('--port') !== undefined ? Number(valueOf('--port')) : Number(process.env.PORT || 8642)
if (!Number.isInteger(requestedPort) || requestedPort < 1 || requestedPort > 65535) {
  console.error(`serve-doc: invalid port (got ${valueOf('--port') ?? process.env.PORT}); expected an integer 1–65535`)
  process.exit(1)
}
const openFlag = has('--open', '-o')

const openInBrowser = (url) => {
  const [cmd, ...args] = process.platform === 'darwin' ? ['open', url]
    : process.platform === 'win32' ? ['cmd', '/c', 'start', '""', url]
    : ['xdg-open', url]
  execFile(cmd, args, (err) => {
    if (err) console.error(`serve-doc: couldn't open browser (${err.message}). Open ${url} manually.`)
  })
}

const readDoc = (f) => {
  let raw = fs.readFileSync(f, 'utf8')
  if (path.extname(f).toLowerCase() === '.mdx') raw = raw.replace(/^(import|export)\s[^\n]*\n/gm, '')
  let title = path.basename(f)
  const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/)
  if (fm) {
    const t = fm[1].match(/^title:\s*(.+?)\s*$/m)
    if (t) title = t[1].replace(/^["']|["']$/g, '')
    raw = raw.slice(fm[0].length)
  }
  return { md: raw, title }
}

// One library entry per symlink (or plain file) in the library root. `real` is the
// file in its home repo, which is what gets read, watched, and shown as provenance.
const listLibrary = () => {
  let names = []
  try { names = fs.readdirSync(libraryRoot) } catch { return [] }
  const items = []
  for (const name of names) {
    if (name.startsWith('.')) continue
    if (!DOC_EXT.includes(path.extname(name).toLowerCase())) continue
    // The library's own README documents the library; it isn't one of the docs.
    if (name === 'README.md' && !fs.lstatSync(path.join(libraryRoot, name), { throwIfNoEntry: false })?.isSymbolicLink()) continue
    const entryPath = path.join(libraryRoot, name)
    const lstat = fs.lstatSync(entryPath, { throwIfNoEntry: false })
    if (!lstat) continue
    const isLink = lstat.isSymbolicLink()
    const item = { name, isLink, real: null, missing: false, mtime: 0, title: name }
    try {
      item.real = fs.realpathSync(entryPath)
      item.mtime = fs.statSync(item.real).mtimeMs
      item.title = readDoc(item.real).title
    } catch {
      item.missing = true
      // Broken symlink: keep it listed so it can be unlinked from the UI.
      if (isLink) { try { item.real = path.resolve(libraryRoot, fs.readlinkSync(entryPath)) } catch {} }
    }
    items.push(item)
  }
  return items.sort((a, b) => b.mtime - a.mtime)
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

const assetMime = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
}

// Shared stylesheet: used by both the doc page and the library index.
const css = String.raw`
  :root {
    --ink: #1a1d23;
    --ink-soft: #4a5158;
    --ink-mute: #6b7178;
    --paper: #fbfbf9;
    --paper-elev: #fff;
    --line: #e4e4df;
    --line-soft: #efeeea;
    --accent: #1463cc;
    --green: #1f7a3b;
    --green-bg: #e7f5ec;
    --red: #b3261e;
    --red-bg: #fbeaea;
    --amber: #8a5a00;
    --amber-bg: #fcf4e0;
    --blue: #1463cc;
    --blue-bg: #e7f0fb;
    --neutral-bg: #f3f3ee;
    --code-bg: #f1f1ec;
    --code-ink: #b3261e;
    --max-w: none;
  }
  body.dark {
    --ink: #e6e6e0;
    --ink-soft: #b3b7bd;
    --ink-mute: #8a8f96;
    --paper: #15171c;
    --paper-elev: #1d2026;
    --line: #2e323a;
    --line-soft: #25282e;
    --accent: #7ab8ff;
    --green: #5cc97a;
    --green-bg: #1a2a20;
    --red: #ff8680;
    --red-bg: #2c1818;
    --amber: #f0c060;
    --amber-bg: #2e2515;
    --blue: #7ab8ff;
    --blue-bg: #1a2330;
    --neutral-bg: #22252b;
    --code-bg: #1d2026;
    --code-ink: #ff8680;
    color-scheme: dark;
  }
  * { box-sizing: border-box; }
  /* Only body carries the background; html must not. The theme vars are overridden on
     body.dark, so a background on html always resolves to the light :root value and shows
     through as a white band below short pages. With html transparent, the body background
     propagates to the canvas and covers the whole viewport. */
  html { margin: 0; padding: 0; background: transparent; }
  body { margin: 0; padding: 0; min-height: 100vh; background: var(--paper); color: var(--ink); }
  body {
    font: 16px/1.65 -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, "Helvetica Neue", sans-serif;
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
  }

  /* ── Layout ───────────────────────────────────────────────── */
  .layout { display: grid; grid-template-columns: 200px 1fr; gap: 0; min-height: 100vh; }
  #toc {
    position: sticky; top: 0; align-self: start;
    height: 100vh; overflow-y: auto;
    padding: 1.5rem .75rem 2rem 1rem;
    border-right: 1px solid var(--line-soft);
    background: var(--paper);
    font-size: 12.5px; line-height: 1.45;
  }
  #toc-toggle { display: none; position: fixed; top: 6px; left: 8px; z-index: 12; background: var(--paper); border: 1px solid var(--line); border-radius: 4px; padding: 2px 8px; font-size: 12px; cursor: pointer; color: var(--ink-soft); }
  #toc-toggle:hover { background: var(--neutral-bg); }
  #toc .toc-title { font-size: 11px; text-transform: uppercase; letter-spacing: .08em; color: var(--ink-mute); margin-bottom: .75rem; font-weight: 600; }
  #toc ol { list-style: none; padding: 0; margin: 0; }
  #toc li { margin: .15rem 0; }
  #toc li.h3 { padding-left: 1rem; font-size: 12.5px; }
  #toc a { color: var(--ink-soft); text-decoration: none; display: block; padding: .15rem .25rem; border-radius: 3px; border-left: 2px solid transparent; }
  #toc a:hover { background: var(--line-soft); color: var(--ink); }
  #toc a.active { color: var(--accent); border-left-color: var(--accent); background: var(--blue-bg); }

  main { padding: 2.5rem 2.5rem 6rem; min-width: 0; }
  #content { max-width: 1100px; }

  /* ── Typography ───────────────────────────────────────────── */
  h1, h2, h3, h4 { color: var(--ink); line-height: 1.25; font-weight: 700; }
  h1 { font-size: 1.9rem; margin: 0 0 1.5rem; letter-spacing: -.01em; }
  h2 { font-size: 1.4rem; margin: 3rem 0 1rem; padding-bottom: .35rem; border-bottom: 1px solid var(--line); letter-spacing: -.005em; }
  h3 { font-size: 1.1rem; margin: 2rem 0 .75rem; color: var(--ink); }
  h4 { font-size: 1rem; margin: 1.5rem 0 .5rem; }
  p { margin: .85rem 0; }
  a { color: var(--accent); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 2px; }
  a:hover { text-decoration-thickness: 2px; }
  strong { font-weight: 600; color: var(--ink); }
  ul, ol { padding-left: 1.4rem; margin: .75rem 0; }
  li { margin: .25rem 0; }
  li > p { margin: .35rem 0; }
  hr { border: 0; border-top: 1px solid var(--line); margin: 2.5rem 0; }
  blockquote { border-left: 3px solid var(--line); margin: 1rem 0; padding: .25rem 1rem; color: var(--ink-soft); }

  /* Heading anchor on hover */
  h2, h3 { position: relative; }
  .anchor { position: absolute; left: -1.25rem; opacity: 0; color: var(--ink-mute); text-decoration: none; font-weight: 400; }
  h2:hover .anchor, h3:hover .anchor { opacity: 1; }

  /* ── Code ──────────────────────────────────────────────── */
  code { font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-size: 13px; background: var(--code-bg); padding: .1em .35em; border-radius: 3px; color: var(--code-ink); }
  pre { background: var(--paper-elev); border: 1px solid var(--line); padding: .9rem 1rem; border-radius: 6px; overflow-x: auto; font-size: 13px; line-height: 1.55; }
  pre code { background: none; padding: 0; color: var(--ink); font-size: 13px; }

  /* ── Tables ────────────────────────────────────────────── */
  table { border-collapse: collapse; margin: 1.25rem 0; font-size: 14px; line-height: 1.5; width: 100%; }
  thead { background: var(--neutral-bg); }
  th, td { border: 1px solid var(--line); padding: .55rem .75rem; text-align: left; vertical-align: top; }
  th { font-weight: 600; color: var(--ink); font-size: 13px; }
  tbody tr:nth-child(even) { background: var(--paper-elev); }
  td code { font-size: 12.5px; }

  /* ── Callouts ──────────────────────────────────────────── */
  .callout { margin: 1.1rem 0; padding: .65rem .9rem .65rem 1rem; border-radius: 6px; background: var(--neutral-bg); border-left: 3px solid var(--ink-mute); }
  .callout > p:first-child { margin-top: 0; }
  .callout > p:last-child { margin-bottom: 0; }
  .callout-title { display: inline-block; font-weight: 600; color: var(--ink); margin-right: .5em; }
  .callout.blue { background: var(--blue-bg); border-left-color: var(--blue); }
  .callout.blue .callout-title { color: var(--blue); }
  .callout.green { background: var(--green-bg); border-left-color: var(--green); }
  .callout.green .callout-title { color: var(--green); }
  .callout.amber { background: var(--amber-bg); border-left-color: var(--amber); }
  .callout.amber .callout-title { color: var(--amber); }
  .callout.red { background: var(--red-bg); border-left-color: var(--red); }
  .callout.red .callout-title { color: var(--red); }

  /* ── Status pills ──────────────────────────────────────── */
  .pill { display: inline-block; font-size: 11px; font-weight: 700; padding: 1px 7px; border-radius: 999px; text-transform: uppercase; letter-spacing: .04em; vertical-align: .1em; }
  .pill.green { background: var(--green-bg); color: var(--green); }
  .pill.red   { background: var(--red-bg); color: var(--red); }
  .pill.amber { background: var(--amber-bg); color: var(--amber); }
  .pill.blue  { background: var(--blue-bg); color: var(--blue); }
  .pill.gray  { background: var(--neutral-bg); color: var(--ink-soft); }

  /* Phase ID badges (B1, S2, P3, V4 etc.) */
  .phase { display: inline-block; font-family: ui-monospace, monospace; font-size: 11px; font-weight: 700; padding: 2px 6px; border-radius: 4px; background: var(--neutral-bg); color: var(--ink-soft); margin-right: .3em; vertical-align: .05em; }

  /* ── Mermaid ───────────────────────────────────────────── */
  .mermaid { text-align: center; margin: 1.5rem 0; padding: 1rem; background: var(--paper-elev); border: 1px solid var(--line-soft); border-radius: 8px; overflow-x: auto; }
  .mermaid svg { max-width: 100%; height: auto; }

  /* ── Top bar ───────────────────────────────────────────── */
  .topbar { position: fixed; top: 0; left: 200px; right: 0; height: 32px; background: color-mix(in srgb, var(--paper) 92%, transparent); backdrop-filter: blur(6px); border-bottom: 1px solid var(--line-soft); display: flex; align-items: center; padding: 0 2.5rem; z-index: 10; font-size: 11.5px; color: var(--ink-mute); gap: .75rem; }
  #theme-toggle { background: var(--neutral-bg); border: 1px solid var(--line); color: var(--ink-soft); padding: 2px 8px; border-radius: 4px; font-size: 11px; cursor: pointer; }
  #theme-toggle:hover { background: var(--line-soft); }
  .topbar .doc-name { font-weight: 600; color: var(--ink-soft); }
  .topbar .spacer { flex: 1; }
  .topbar kbd { font-family: ui-monospace, monospace; background: var(--neutral-bg); padding: 1px 5px; border-radius: 3px; font-size: 11px; color: var(--ink-soft); }
  #progress { position: fixed; top: 31px; left: 200px; right: 0; height: 2px; background: var(--accent); width: 0; z-index: 11; transition: width .08s linear; }
  main { padding-top: 3.5rem; }

  /* ── Responsive: collapse TOC at split-screen widths ───── */
  body.toc-hidden .layout { grid-template-columns: 1fr; }
  body.toc-hidden #toc { display: none; }
  body.toc-hidden .topbar, body.toc-hidden #progress { left: 0; }
  body.toc-hidden main { padding-left: 1.5rem; padding-right: 1.5rem; }
  body.toc-hidden #toc-toggle { display: block; }

  @media (max-width: 1024px) {
    .layout { grid-template-columns: 1fr; }
    #toc { display: none; }
    .topbar, #progress { left: 0; padding: 0 1rem; }
    main { padding: 3.5rem 1rem 6rem; }
    #toc-toggle { display: block; }
    body.toc-shown #toc { display: block; position: fixed; top: 32px; left: 0; bottom: 0; width: 240px; z-index: 11; box-shadow: 0 2px 12px rgba(0,0,0,.1); }
  }
`

const page = (md, title) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}</style>
</head>
<body>
  <button id="toc-toggle" title="Toggle table of contents">☰ TOC</button>
  <div class="topbar">
    <span class="doc-name">${title}</span>
    <span class="spacer"></span>
    <button id="theme-toggle" title="Toggle dark mode (d)">🌓 theme</button>
    <span><kbd>⌘R</kbd> reload · <kbd>/</kbd> jump · <kbd>t</kbd> toc · <kbd>d</kbd> dark</span>
  </div>
  <div id="progress"></div>
  <div class="layout">
    <aside id="toc">
      <div class="toc-title">Contents</div>
      <ol id="toc-list"></ol>
    </aside>
    <main>
      <article id="content">rendering…</article>
    </main>
  </div>

<script>
  // Apply theme BEFORE the rest renders, to avoid light-flash on dark loads.
  (function () {
    const saved = localStorage.getItem('theme')
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    const dark = saved === 'dark' || (saved === null && prefersDark)
    if (dark) document.body.classList.add('dark')
  })()
</script>
<script type="module">
  import { marked } from 'https://esm.sh/marked@12'
  import mermaid from 'https://esm.sh/mermaid@10'

  const isDark = () => document.body.classList.contains('dark')

  // ── Renderer ──────────────────────────────────────────────
  const renderer = new marked.Renderer()
  const origCode = renderer.code.bind(renderer)
  renderer.code = function (code, lang) {
    if (lang === 'mermaid') return '<div class="mermaid">' + code + '</div>'
    return origCode(code, lang)
  }
  // Auto-id headings for TOC links
  const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const origHeading = renderer.heading.bind(renderer)
  renderer.heading = function (text, level, raw) {
    const id = slugify(raw)
    return \`<h\${level} id="\${id}"><a class="anchor" href="#\${id}">#</a>\${text}</h\${level}>\`
  }
  marked.setOptions({ renderer, gfm: true, breaks: false })

  // ── Render markdown ───────────────────────────────────────
  const md = ${JSON.stringify(md)}
  const content = document.getElementById('content')
  content.innerHTML = marked.parse(md)

  // ── Post-process: callouts from bold-led paragraphs ──────
  // Pattern: <p><strong>Title.</strong> body...</p>
  // Promote into a styled callout. Color by first word.
  const calloutKeywords = {
    blue:  ['Today', 'Today\\'s', 'Proposed', 'Verified', 'Net', 'Why', 'Pattern', 'Note'],
    green: ['Recommendation', 'Recommended', 'NEW', 'New', 'Decision', 'Conclusion', 'The container', 'Container'],
    amber: ['Important', 'Tradeoff', 'Caveat', 'Warning', 'Bypass cannot', 'Open', 'Cold-start'],
    red:   ['HIPAA', 'Compliance', 'Risk', 'DROPPED', 'Dropped', 'Removed', 'Failure'],
  }
  const pickColor = (text) => {
    for (const [color, words] of Object.entries(calloutKeywords)) {
      if (words.some(w => text.startsWith(w))) return color
    }
    return ''
  }
  content.querySelectorAll('p').forEach(p => {
    const first = p.firstElementChild
    if (!first || first.tagName !== 'STRONG' || first !== p.firstChild) return
    const title = first.textContent.trim()
    // Must look like a callout title: short, ends with period
    if (!/^[A-Z].{1,80}\\.$/.test(title)) return
    const rest = []
    let n = first.nextSibling
    // Trim leading whitespace text node after the strong
    while (n && n.nodeType === Node.TEXT_NODE && !n.textContent.trim()) n = n.nextSibling
    while (n) { rest.push(n); n = n.nextSibling }
    if (rest.length === 0) return
    const color = pickColor(title.replace(/\\.$/, ''))
    const box = document.createElement('div')
    box.className = 'callout' + (color ? ' ' + color : '')
    const titleEl = document.createElement('span')
    titleEl.className = 'callout-title'
    titleEl.textContent = title.replace(/\\.$/, '')
    const body = document.createElement('p')
    body.appendChild(titleEl)
    body.appendChild(document.createTextNode(' '))
    rest.forEach(node => body.appendChild(node))
    box.appendChild(body)
    p.replaceWith(box)
  })

  // ── Post-process: status pills ───────────────────────────
  // Replace bare status words in text nodes with styled pills.
  const pillMap = [
    [/\\bDROPPED\\b/g, 'red'],
    [/\\bREMOVED\\b/g, 'red'],
    [/\\bNEW\\b/g, 'green'],
    [/\\bKEEP\\b/g, 'gray'],
    [/\\bUNCHANGED\\b/g, 'gray'],
    [/\\bRECOMMENDED\\b/gi, 'green'],
  ]
  const wrapInPills = (root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        // Skip code, pre, callout-title, mermaid
        let p = node.parentElement
        while (p) {
          if (['CODE','PRE','SCRIPT','STYLE'].includes(p.tagName)) return NodeFilter.FILTER_REJECT
          if (p.classList && (p.classList.contains('mermaid') || p.classList.contains('callout-title'))) return NodeFilter.FILTER_REJECT
          p = p.parentElement
        }
        return pillMap.some(([re]) => re.test(node.textContent)) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
      }
    })
    const targets = []
    while (walker.nextNode()) targets.push(walker.currentNode)
    targets.forEach(node => {
      let html = node.textContent.replace(/</g, '&lt;')
      pillMap.forEach(([re, color]) => {
        html = html.replace(re, (m) => \`<span class="pill \${color}">\${m}</span>\`)
      })
      const span = document.createElement('span')
      span.innerHTML = html
      node.replaceWith(...span.childNodes)
    })
  }
  wrapInPills(content)

  // ── Post-process: phase badges (B1, S3, P2, V7, D1, C5) ──
  // Wrap leading "B1.", "S3.", "P2.", "V4.", "D1.", "C7." in <li> in a phase pill.
  content.querySelectorAll('li > strong, li > p > strong').forEach(s => {
    const m = s.textContent.match(/^([BSPVDC])(\\d+)\\.$/)
    if (!m) return
    const pill = document.createElement('span')
    pill.className = 'phase'
    pill.textContent = m[1] + m[2]
    s.replaceWith(pill)
  })

  // ── Build TOC ───────────────────────────────────────────
  const tocList = document.getElementById('toc-list')
  const headings = content.querySelectorAll('h2, h3')
  const tocItems = []
  headings.forEach(h => {
    const li = document.createElement('li')
    li.className = h.tagName.toLowerCase()
    const a = document.createElement('a')
    a.href = '#' + h.id
    a.textContent = h.textContent.replace(/^#/, '').trim()
    li.appendChild(a)
    tocList.appendChild(li)
    tocItems.push({ heading: h, link: a })
  })

  // ── Scroll spy + progress bar ────────────────────────────
  const progress = document.getElementById('progress')
  const updateScroll = () => {
    const scrolled = window.scrollY
    const max = document.documentElement.scrollHeight - window.innerHeight
    progress.style.width = (max > 0 ? (scrolled / max * 100) : 0) + '%'

    let active = tocItems[0]
    for (const item of tocItems) {
      const top = item.heading.getBoundingClientRect().top
      if (top < 80) active = item
      else break
    }
    tocItems.forEach(i => i.link.classList.toggle('active', i === active))
  }
  window.addEventListener('scroll', updateScroll, { passive: true })
  updateScroll()

  // ── Mermaid ─────────────────────────────────────────────
  const mermaidThemeVars = isDark()
    ? {
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif',
        fontSize: '14px',
        primaryColor: '#1d2026',
        primaryTextColor: '#e6e6e0',
        primaryBorderColor: '#5a5f66',
        lineColor: '#b3b7bd',
        secondaryColor: '#22252b',
        tertiaryColor: '#15171c',
        actorBkg: '#1a2330',
        actorBorder: '#7ab8ff',
        actorTextColor: '#7ab8ff',
        actorLineColor: '#8a8f96',
        signalColor: '#e6e6e0',
        signalTextColor: '#e6e6e0',
        labelBoxBkgColor: '#2e2515',
        labelBoxBorderColor: '#f0c060',
        labelTextColor: '#f0c060',
        loopTextColor: '#e6e6e0',
        activationBkgColor: '#1a2a20',
        activationBorderColor: '#5cc97a',
        sequenceNumberColor: '#15171c',
        noteBkgColor: '#2e2515',
        noteBorderColor: '#f0c060',
        noteTextColor: '#e6e6e0',
        edgeLabelBackground: '#1d2026',
      }
    : {
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif',
        fontSize: '14px',
        primaryColor: '#fff',
        primaryTextColor: '#1a1d23',
        primaryBorderColor: '#a0a0a0',
        lineColor: '#4a5158',
        secondaryColor: '#f3f3ee',
        tertiaryColor: '#fbfbf9',
        actorBkg: '#e7f0fb',
        actorBorder: '#1463cc',
        actorTextColor: '#0d4a99',
        actorLineColor: '#6b7178',
        signalColor: '#1a1d23',
        signalTextColor: '#1a1d23',
        labelBoxBkgColor: '#fff4e0',
        labelBoxBorderColor: '#d67d00',
        labelTextColor: '#8a5a00',
        loopTextColor: '#1a1d23',
        activationBkgColor: '#e7f5ec',
        activationBorderColor: '#1f7a3b',
        sequenceNumberColor: '#fff',
        noteBkgColor: '#fcf4e0',
        noteBorderColor: '#8a5a00',
        noteTextColor: '#1a1d23',
        edgeLabelBackground: '#fbfbf9',
      }

  mermaid.initialize({
    startOnLoad: false,
    theme: 'base',
    themeVariables: mermaidThemeVars,
    securityLevel: 'loose',
    flowchart: { curve: 'basis', htmlLabels: true, padding: 10 },
    sequence: { actorMargin: 60, boxMargin: 10, messageFontWeight: '500', noteFontWeight: '400' },
  })
  await mermaid.run({ querySelector: '.mermaid' })

  // ── Keys + toggles ──────────────────────────────────────
  const tocToggle = document.getElementById('toc-toggle')
  const themeToggle = document.getElementById('theme-toggle')
  const toggleToc = () => {
    if (window.innerWidth <= 1024) document.body.classList.toggle('toc-shown')
    else document.body.classList.toggle('toc-hidden')
  }
  const toggleTheme = () => {
    const nextDark = !document.body.classList.contains('dark')
    localStorage.setItem('theme', nextDark ? 'dark' : 'light')
    location.reload()  // re-init mermaid with the right theme vars
  }
  tocToggle.addEventListener('click', toggleToc)
  themeToggle.addEventListener('click', toggleTheme)
  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea')) return
    if (e.key === '/') {
      e.preventDefault()
      const q = prompt('Jump to section:')
      if (!q) return
      const hit = tocItems.find(i => i.link.textContent.toLowerCase().includes(q.toLowerCase()))
      if (hit) hit.heading.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    if (e.key === 't' && !e.metaKey && !e.ctrlKey) {
      e.preventDefault()
      toggleToc()
    }
    if (e.key === 'd' && !e.metaKey && !e.ctrlKey) {
      e.preventDefault()
      toggleTheme()
    }
  })

  // Live reload via SSE.
  try {
    const es = new EventSource('/sse')
    es.addEventListener('reload', () => location.reload())
  } catch {}
</script>
</body>
</html>`

const indexPage = (items) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Doc library</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}
  .lib { list-style: none; padding: 0; margin: 1.5rem 0 4rem; }
  .lib li { display: flex; align-items: baseline; gap: .75rem; padding: .7rem .2rem; border-bottom: 1px solid var(--line-soft); }
  .lib .doc { flex: 1; min-width: 0; }
  .lib .doc a { font-weight: 600; text-decoration: none; }
  .lib .doc a:hover { text-decoration: underline; }
  .lib .src { display: block; color: var(--ink-mute); font-size: .82em; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; overflow-wrap: anywhere; }
  .lib .when { color: var(--ink-mute); font-size: .82em; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .lib .tag { font-size: .7em; text-transform: uppercase; letter-spacing: .04em; padding: .1rem .35rem; border-radius: 4px; background: var(--neutral-bg); color: var(--ink-soft); }
  .lib .tag.broken { background: var(--red-bg); color: var(--red); }
  .unlink { border: 1px solid var(--line); background: var(--paper-elev); color: var(--ink-mute); border-radius: 6px; cursor: pointer; padding: .1rem .45rem; font-size: .9em; }
  .unlink:hover { border-color: var(--red); color: var(--red); background: var(--red-bg); }
  .empty { color: var(--ink-mute); }
  .libhead { color: var(--ink-mute); font-size: .9em; }
  .libhead code { font-size: .95em; }
</style>
</head>
<body>
  <div class="topbar">
    <span class="doc-name">Doc library</span>
    <span class="spacer"></span>
    <button id="theme-toggle" title="Toggle dark mode (d)">🌓 theme</button>
  </div>
  <main>
    <article id="content">
      <h1>Doc library</h1>
      <p class="libhead">${items.length} ${items.length === 1 ? 'doc' : 'docs'} · served from <code>${esc(tildify(libraryRoot))}</code> · each entry is a symlink to the file in its own repo. Removing unlinks here only.</p>
      <ul class="lib">
${items.map((i) => `        <li data-name="${esc(i.name)}">
          <span class="doc">
            <a href="/d/${encodeURIComponent(i.name)}/">${esc(i.title)}</a>
            ${i.missing ? '<span class="tag broken">broken link</span>' : i.isLink ? '' : '<span class="tag">local file</span>'}
            <span class="src">${esc(i.real ? tildify(i.real) : i.name)}</span>
          </span>
          <span class="when">${i.mtime ? new Date(i.mtime).toISOString().slice(0, 10) : ''}</span>
          ${i.isLink ? `<button class="unlink" title="Remove from library (keeps the file)">✕</button>` : ''}
        </li>`).join('\n') || '        <li class="empty">Nothing linked yet. Add one with <code>serve-doc --add path/to/doc.md</code>.</li>'}
      </ul>
    </article>
  </main>
<script>
  (function () {
    const saved = localStorage.getItem('theme')
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    if (saved === 'dark' || (saved === null && prefersDark)) document.body.classList.add('dark')
  })()
  document.getElementById('theme-toggle').addEventListener('click', () => {
    const dark = document.body.classList.toggle('dark')
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'd' && !e.metaKey && !e.ctrlKey) document.getElementById('theme-toggle').click()
  })
  document.querySelectorAll('.unlink').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const li = btn.closest('li')
      const name = li.dataset.name
      if (!confirm('Remove "' + name + '" from the library?\\n\\nThe symlink is deleted. The file in its own repo is untouched.')) return
      btn.disabled = true
      const res = await fetch('/api/links/' + encodeURIComponent(name), { method: 'DELETE' })
      if (res.ok) { li.remove() } else { btn.disabled = false; alert('Could not unlink: ' + (await res.text())) }
    })
  })
  try {
    const es = new EventSource('/sse')
    es.addEventListener('reload', () => location.reload())
  } catch {}
</script>
</body>
</html>`

const sseClients = new Set()

const sendHtml = (res, html) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
  res.end(html)
}

// Serve an asset sitting next to a doc (e.g. ![](./diagram.png)). Returns false if
// there is nothing there, so the caller can 404.
const sendAsset = (res, dir, relPath) => {
  const assetPath = path.resolve(dir, '.' + relPath)
  if (assetPath !== dir && !assetPath.startsWith(dir + path.sep)) {
    res.writeHead(403, { 'content-type': 'text/plain' }).end('forbidden')
    return true
  }
  const stat = fs.statSync(assetPath, { throwIfNoEntry: false })
  if (!stat || !stat.isFile()) return false
  const mime = assetMime[path.extname(assetPath).toLowerCase()] || 'application/octet-stream'
  res.writeHead(200, { 'content-type': mime, 'cache-control': 'no-store' })
  fs.createReadStream(assetPath).pipe(res)
  return true
}

const server = http.createServer((req, res) => {
  let pathname
  try { pathname = decodeURIComponent((req.url || '/').split('?')[0]) } catch { pathname = '/' }

  if (pathname === '/sse') {
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-store',
      connection: 'keep-alive',
    })
    res.write(': connected\n\n')
    sseClients.add(res)
    req.on('close', () => sseClients.delete(res))
    return
  }

  try {
    if (!libraryMode) {
      if (pathname === '/') {
        const { md, title } = readDoc(file)
        sendHtml(res, page(md, title))
        return
      }
      if (sendAsset(res, path.dirname(file), pathname)) return
      res.writeHead(404, { 'content-type': 'text/plain' }).end('not found')
      return
    }

    if (pathname === '/') {
      sendHtml(res, indexPage(listLibrary()))
      return
    }

    // Unlink: removes the symlink in the library, never the file it points at.
    if (pathname.startsWith('/api/links/')) {
      const name = pathname.slice('/api/links/'.length)
      if (req.method !== 'DELETE') {
        res.writeHead(405, { 'content-type': 'text/plain' }).end('method not allowed')
        return
      }
      if (!name || name.includes('/') || name.includes('\\') || name.includes('..')) {
        res.writeHead(400, { 'content-type': 'text/plain' }).end('bad name')
        return
      }
      const entryPath = path.join(libraryRoot, name)
      const lstat = fs.lstatSync(entryPath, { throwIfNoEntry: false })
      if (!lstat) {
        res.writeHead(404, { 'content-type': 'text/plain' }).end('no such entry')
        return
      }
      if (!lstat.isSymbolicLink()) {
        res.writeHead(409, { 'content-type': 'text/plain' }).end('not a symlink; refusing to delete a real file')
        return
      }
      fs.unlinkSync(entryPath)
      console.log(`unlinked ${name}`)
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, name }))
      return
    }

    // /d/<name>/            -> the doc
    // /d/<name>/asset.png   -> an asset next to the doc, in its home repo
    if (pathname.startsWith('/d/')) {
      const rest = pathname.slice('/d/'.length)
      const slash = rest.indexOf('/')
      const name = slash < 0 ? rest : rest.slice(0, slash)
      if (!name || name.includes('\\') || name.includes('..')) {
        res.writeHead(400, { 'content-type': 'text/plain' }).end('bad name')
        return
      }
      if (slash < 0) {
        res.writeHead(302, { location: `/d/${encodeURIComponent(name)}/` }).end()
        return
      }
      const real = fs.realpathSync(path.join(libraryRoot, name))
      const relPath = rest.slice(slash)
      if (relPath === '/') {
        const { md, title } = readDoc(real)
        sendHtml(res, page(md, title))
        return
      }
      if (sendAsset(res, path.dirname(real), relPath)) return
    }

    res.writeHead(404, { 'content-type': 'text/plain' }).end('not found')
  } catch (e) {
    res.writeHead(e.code === 'ENOENT' ? 404 : 500, { 'content-type': 'text/plain' }).end(String(e.message || e))
  }
})

// Watch for changes and notify clients. Debounce because editors fire multiple events.
// On 'rename' (atomic-save in Vim, VS Code, etc.) the inode changes, so re-establish
// the watchers. In library mode that also covers links being added or removed: we watch
// the library dir plus each linked file at its real path in its home repo.
let pending
let rewatchPending
let watchers = []

const notifyClients = () => {
  clearTimeout(pending)
  pending = setTimeout(() => {
    for (const r of sseClients) r.write('event: reload\ndata: 1\n\n')
  }, 50)
}

const scheduleRewatch = () => {
  clearTimeout(rewatchPending)
  rewatchPending = setTimeout(startWatching, 150)
}

const watchPath = (p, onEvent) => {
  try { watchers.push(fs.watch(p, onEvent)) } catch {}
}

function startWatching() {
  for (const w of watchers) { try { w.close() } catch {} }
  watchers = []
  if (libraryMode) {
    watchPath(libraryRoot, () => { notifyClients(); scheduleRewatch() })
    for (const item of listLibrary()) {
      if (!item.real || item.missing) continue
      watchPath(item.real, (eventType) => {
        notifyClients()
        if (eventType === 'rename') scheduleRewatch()
      })
    }
    if (!watchers.length) console.error('serve-doc: watcher failed; live-reload disabled')
    return
  }
  watchPath(file, (eventType) => {
    notifyClients()
    if (eventType === 'rename') scheduleRewatch()
  })
  if (!watchers.length) console.error('serve-doc: watcher failed; live-reload disabled')
}
startWatching()

const listen = (p) => {
  server.once('error', (e) => {
    if (e.code === 'EADDRINUSE' && p < requestedPort + 20) listen(p + 1)
    else { console.error(e.message); process.exit(1) }
  })
  server.listen(p, '127.0.0.1', () => {
    const url = `http://localhost:${p}`
    if (libraryMode) {
      const n = listLibrary().length
      console.log(`serving library ${tildify(libraryRoot)} (${n} ${n === 1 ? 'doc' : 'docs'}) at ${url}`)
    } else {
      console.log(`serving ${path.basename(file)} at ${url}`)
    }
    if (openFlag) openInBrowser(url)
  })
}
listen(requestedPort)
