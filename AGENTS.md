# Repository Instructions

These instructions apply to the entire repository.

## Styling Rules

- `DESIGN.md` is mandatory for every visual, styling, layout, or user-interface change. Read and follow it before editing client presentation code.
- The logo palette and red-left/blue-right layout rule in `DESIGN.md` are authoritative. Do not revive older cyan, neon, or purple-led styling directions.
- Use **Fight Pix** for the product, **Pix** for the prediction tab, and **pix** for saved choices in player-facing copy. Follow the naming rules in [DESIGN.md](DESIGN.md#naming-and-copy).

## Change Log

- Update `CHANGELOG.md` when preparing a release. Add one entry per release using the format `## x.y.z - YYYY-MM-DD`.
- Compare the release contents with the previous release and summarize the meaningful changes that will ship.
- Omit changes that were tried and fully reverted before release. If a release reverses a change that already shipped, record the reversal.
- Keep entries concise and grouped with standard headings when useful: `Added`, `Changed`, `Fixed`, `Removed`, `Security`.

## Versioning

- Bump the app version once when preparing a release. Routine edits, commits, and pull requests keep the current version and changelog unless they prepare a release.
- The canonical app version is `Client/package.json`'s `version` field. Keep `Client/package-lock.json` in sync when that version changes.
- The footer version displayed at the bottom of the client app must reflect the canonical client version. Keep `Client/src/buildInfo.js` wired to `Client/package.json` and update any future footer/version display source when the app version changes.
- Choose the Semantic Versioning bump based on the changes included in the release:
  - Patch (`x.y.z + 1`) for bug fixes, internal improvements, documentation, maintenance, and non-breaking polish.
  - Minor (`x.y + 1.0`) for new backward-compatible features or notable user-facing enhancements.
  - Major (`x + 1.0.0`) for breaking changes, incompatible data/API changes, or major behavior resets.
- Use the root scripts when practical:
  - `npm run release:patch`
  - `npm run release:minor`
  - `npm run release:major`
- Include the version bump and changelog entry in the same release change. The changelog heading must match `Client/package.json`.

## GitHub Change Messages

- Before creating a commit or pull request, review the complete relevant diff and base the title and description on the changes actually included.
- Write a specific, plain-language title that states the primary outcome or user-visible purpose. Keep implementation details out of the title unless they are essential to understanding the change.
- Do not use generic titles such as `Update files`, `Fix issues`, `Various changes`, `Improvements`, or `Updates`.
- When a commit or pull request contains several related changes, summarize their shared purpose in the title and list the meaningful individual changes in the description.
- Use the description for concise technical detail, verification performed, important limitations, and any migration or deployment notes.
- Example: prefer `Fix architecture diagram rendering` over `Update architecture.md` or `Fix Mermaid parser token error`.

## Before Finishing

- When preparing a release, confirm `CHANGELOG.md`, `Client/package.json`, `Client/package-lock.json`, and the client footer version display all agree on the release version.
- When preparing a release, mention the version bump and changelog entry in the final response.
