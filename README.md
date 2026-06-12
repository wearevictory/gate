# gate.js

Password gate transition engine for Webflow's site-wide password page.
Turns the default hard-cut into: **Verifying** (progress fill) → **Access granted / Try again** → reveal.

- `src/gate.js` — the engine, readable source
- `dist/gate.min.js` — what sites load, built by `npm run build`

All per-site theming lives in `window.__gateConfig`, defined in the site's
**Head Code snippet** (see `gate-head.html` in the snippets repo/docs).
The engine is identical on every site — that's the contract.

---

## Per-site install

**Head Code** — inline, never hosted (it must paint the overlay before first
render; a network fetch there would either block rendering or arrive too late):

```html
<!-- paste gate-head.html, edit window.__gateConfig -->
```

**Footer Code** — one line, version pinned:

```html
<script src="https://cdn.jsdelivr.net/gh/ORG/gate@1.2.0/dist/gate.min.js" defer></script>
```

Replace `ORG` with the GitHub org/user once. `defer` is correct: it executes
after parsing, and the engine's own `readyState` guard handles the rest.

---

## Release workflow

```bash
# 1. Edit src/gate.js
# 2. Bump version in package.json AND in the build banner (package.json scripts.build)
npm install
npm run build
npm run check
git add -A && git commit -m "v1.3.0 — <what changed>"
git tag v1.3.0
git push && git push --tags
```

jsDelivr serves the new tag immediately:
`https://cdn.jsdelivr.net/gh/ORG/gate@1.3.0/dist/gate.min.js`

Upgrading a site = bump the version in its footer snippet, publish.

## Versioning rules

- **Always pin an exact tag.** Never `@latest` (mutable + cached up to 12h —
  unpredictable rollout, no reliable hotfix) and never a branch ref.
- Pinned tags are cached permanently/immutably at the edge — a shipped version
  can never change under a live site. Mistakes get a *new* tag, not a force-push.
- Semver intent: patch = fixes, minor = new config options (backwards
  compatible), major = config shape or behavior changes that require touching
  the head snippet.

## Compatibility contract

The engine must keep degrading gracefully against older head snippets in the
wild: missing `__gateConfig` keys fall back to `DEFAULTS`, and a missing
`#gate-fill` (pre-v1.2 head) falls back to an empty verify hold. Test both
before tagging.
