# Security Policy

## Reporting a vulnerability

**Don't open a public issue.** Email the maintainer at the address listed on the GitHub profile, or open a [private security advisory](https://github.com/csellis/serve-doc/security/advisories/new) on GitHub.

Include:
- A description of the issue.
- Steps to reproduce, or a proof-of-concept.
- The version (or commit hash) you tested against.
- Your suggested fix, if you have one.

I aim to acknowledge reports within a week and ship a fix within two. This is a side project; please be patient.

## Threat model

`serve-doc` is a developer tool that runs on your local machine. It binds to `127.0.0.1` only and serves the markdown file you pass it (plus sibling files in that directory).

**In scope:**
- Path traversal in the static file handler.
- XSS in rendered markdown that could compromise other localhost services in your browser.
- Crashes or DoS from crafted input.
- Unintended exposure of files outside the doc directory.
- Symlinks inside the doc directory that point outside it currently resolve and are served (the guard is path-based, not realpath-based). This is acceptable per the threat model below but flagged for awareness; report any case where this causes harm in practice.

**Out of scope:**
- Risks from binding to a non-loopback interface (you would have to modify the code; the default binds to `127.0.0.1`).
- Compromised `esm.sh` (the browser pulls `marked` and `mermaid` from there; if you don't trust that, fork and vendor them).
- Running the tool against markdown from untrusted sources. You are previewing files you presumably wrote or pulled deliberately.
- Anything that requires existing access to your machine.

## Supported versions

The latest commit on `main` is the supported version. There are no LTS branches.
