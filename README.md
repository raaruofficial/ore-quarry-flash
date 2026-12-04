# ORE Quarry — DeepSeek Flash test variation

A test build of ORE Quarry authored end-to-end by DeepSeek Flash (commissioned
2026-12-04), kept whole and exactly as authored for side-by-side comparison.

**This is not the build of record.** The live build of record is
[raaruofficial/ore-quarry](https://github.com/raaruofficial/ore-quarry),
served at https://raaruofficial.github.io/ore-quarry/.

## Deployment status

Not deployed to GitHub Pages. The product as authored loads its fixture data
from root-absolute paths (`/fixtures/…`), which only resolve when the app is
served from a domain root; a project Pages site serves under
`/ore-quarry-flash/`, where those requests 404 and the app cannot load its
data. No no-edit route around this exists (a build `--base` flag rewrites
Vite's emitted asset URLs but not fetch paths written in the source), and the
product is not edited to force a deploy. Deployment waits on an owner
decision.

Run locally from the repo root:

```
npm install
npm run build
npm run preview
```
