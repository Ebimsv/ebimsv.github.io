# Working on ebimsv.github.io

Read [PROJECT_STATUS.md](PROJECT_STATUS.md) and [HANDOFF.md](HANDOFF.md) before changing the project. [README.md](README.md) lists entry points. Preserve local working changes and review Git status before staging.

- Develop on `feature/astro-redesign`. The legacy GitHub Pages site uses `main`.
- Use the Node version in `.nvmrc`, npm 11 and the committed lockfile. Run lint, formatting, Astro diagnostics, unit tests, preview build and build tests for changes affecting their contracts.
- Keep the site static and use the existing Content Collections, validators and CLI. Studio runs from `scripts/studio/`, on loopback, with the same private workspace outside Git. Keep private files outside `src/content/`, Git and both build artifacts.
- Compare legacy routes, fragments and both CV hashes when touching routing or assets. Release builds and deployment are separate operations.
- Development changes may be committed locally when requested. Public push, merging to `main`, repository visibility or name changes, VPS access, DNS, deployment changes and public article publication require explicit approval from the owner.
