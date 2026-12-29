# AGENTS.md

This repository follows **AI Rules**, the engineering standards at
https://github.com/pattygcoding/Pattygcoding-Agent-Standards (local: `/root/Pattygcoding-Agent-Standards/README.md`).

Before making changes, read the relevant folders there:

- Any UI change: `accessibility/README.md`, `design/README.md`, `design/avoiding-ai-ui-slop.md`, `frontend/README.md`
- Copy change: `i18n/README.md`
- New dependency: `security/supply-chain.md`
- Deploy/CI change: `git-and-ci/README.md`
- Images/fonts/video/music/product names (copyright/DMCA): `legal/ip-and-copyright-safety.md`
- Self-review and iterative work: `ai/agent-loops.md`, `ai/pitfalls.md`, `ai/meta-prompting.md`, `ai/proper-practice.md`

## Before claiming done

- Run `npm run lint` and `npm run build` (and any tests once added); verify the live site when deploying.
- Self-review the diff against the relevant AI Rules checklists with `file:line` findings; fix issues before reporting, and note anything that could not be run.

## Non-negotiables in this repo

1. Do not weaken, skip, or delete tests or lint rules to make a run pass.
2. Never commit secrets; never add an unvetted dependency.
3. No emojis in the UI, docs, commit messages, or PR titles.
4. No gradients, no drop shadows, no glassmorphism, no pill controls by default, and no sparkle or Lucide icons. Keep content left-aligned in sentence case with accessible contrast and `:focus-visible` outlines.
5. Do not use banned fonts: Inter, Geist (Sans or Mono), Space Grotesk, IBM Plex Mono, or JetBrains Mono. Use system or self-hosted sans; reserve mono for real code only.
6. Keep changes small and scoped. Never emit raw HTML from untrusted input, and fail loudly instead of silently swallowing errors.
7. Respect the GitHub push window: no pushes or deploys to Patrick's GitHub account from 9:00 AM to 5:00 PM Eastern, Mon-Fri.

## Repo-specific overrides

- **Stack:** Vite + React + TypeScript, frontend only (no backend).
- **Package manager:** `npm` (Node 22).
- **Commands:** `npm run dev`, `npm run lint` (`oxlint`), `npm run build` (`tsc -b && vite build`), `npm run preview`.
- **Deploy target:** Public GitHub Pages project site at `https://hjkmlhjml.github.io/guess-the-country/` (Vite `base: '/guess-the-country/'`), deployed from `dist/` by `.github/workflows/deploy.yml`.
- **Do not touch manually:** `dist/` and `node_modules/` (generated and gitignored).
- **Commit attribution:** author each commit as the person who sent the request message (Patrick or Luca) unless that message states otherwise. Use `Luca Shapiro <125486722+hjkmlhjml@users.noreply.github.com>` for Luca and `Patrick Goodwin <pattygsocials@gmail.com>` for Patrick; do not rely on the droplet's global git config.
