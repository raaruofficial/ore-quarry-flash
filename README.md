# ORE Quarry — DeepSeek Flash test variation

A test build of ORE Quarry authored end-to-end by DeepSeek Flash (commissioned
2026-12-04), kept whole and exactly as authored for side-by-side comparison.

**This is not the build of record.** The live build of record is
[raaruofficial/ore-quarry](https://github.com/raaruofficial/ore-quarry),
served at https://raaruofficial.github.io/ore-quarry/.

## Deployment status

**Live:** https://raaruofficial.github.io/ore-quarry-flash/

The product as authored loads its fixture data from root-absolute paths
(`/fixtures/…`), which only resolve when the app is served from a domain
root; a project Pages site serves under `/ore-quarry-flash/`, where those
requests 404 and the app cannot load its data. No no-edit route around this
exists (a build `--base` flag rewrites Vite's emitted asset URLs but not
fetch paths written in the source).

The owner authorized a minimal deploy adaptation on 2026-12-04, applied as
commit `5e22418` on top of the as-authored product (`7e4e6b4`): it sets
`base: '/ore-quarry-flash/'` in `vite.config.js` and makes the three fixture
fetches base-relative via `import.meta.env.BASE_URL` (`src/feed.js`,
`src/main.js`). Nothing else changed — no styling, logic, or behavior. The
product as authored stands whole at `7e4e6b4`; the adaptation is deploy
plumbing only, so this test copy can be served from the project subpath.
Deploys run through `.github/workflows/pages.yml`, mirroring
raaruofficial/ore-quarry.

Run locally from the repo root:

```
npm install
npm run build
npm run preview
```
