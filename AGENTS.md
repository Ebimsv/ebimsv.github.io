# Working on ebimsv.github.io

Read [PROJECT_STATUS.md](PROJECT_STATUS.md) and [HANDOFF.md](HANDOFF.md) before changing the project. [README.md](README.md) lists entry points. Preserve local working changes and review Git status before staging.

- Base new development on `main`. It is the source of truth and the GitHub Pages production branch. Retain `feature/astro-redesign` as the redesign backup.
- Use the Node version in `.nvmrc`, npm 11 and the committed lockfile. Run lint, formatting, Astro diagnostics, unit tests, preview build and build tests for changes affecting their contracts.
- Keep the site static and use the existing Content Collections, validators and CLI. Studio runs from `scripts/studio/`, on loopback, with the same private workspace outside Git. Keep private files outside `src/content/`, Git and both build artifacts.
- Compare legacy routes, fragments and both CV hashes when touching routing or assets. GitHub Actions runs the full quality gate on pushes to `main` and publishes only `dist-release/` after success. Keep the VPS workflow disabled until its separate cutover.
- Development changes may be committed locally when requested. Public push, merging to `main`, repository visibility or name changes, VPS access, DNS, deployment changes and public article publication require explicit approval from the owner.
