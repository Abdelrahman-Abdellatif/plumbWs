# Contributing to PlumbWS

Thanks for helping make PlumbWS better! 💜

## Getting started

```bash
git clone https://github.com/Abdelrahman-Abdellatif/plumbWs.git
cd plumbWs
npm install
npm run dev        # http://127.0.0.1:5173 with hot reload
```

Before opening a pull request:

```bash
npm run typecheck
npm run build
```

## Where things live

| Folder | What's inside |
|---|---|
| `src/dsl/` | The diagram language: parser, layout and SVG renderers |
| `src/components/` | Editor pieces (document, canvas, symbols, export, AI…) |
| `src/pages/` | Screens: dashboard, editor, study, courses, projects, boards, graph |
| `src/lib/` | Database, sync, spaced repetition, templates, symbols |
| `electron/` | Desktop app shell |

## Ideas that are easy to start with

- Add symbols to `src/lib/symbols.ts` (each one is a small SVG drawing).
- Add a template to `src/lib/templates.ts`.
- Improve a diagram layout in `src/dsl/`.

## Releasing a new version (maintainers)

Releases are built automatically by GitHub Actions (`.github/workflows/release.yml`) on real
Windows, macOS and Linux machines. You don't need a Mac or a Windows PC.

1. Update the version in `package.json` (and `mcp/package.json`) and add an entry to `CHANGELOG.md`.
2. Commit, tag and push: `git tag v0.4.0 && git push origin main --tags`.
3. The workflow builds `PlumbWS-Setup-x64.exe`, `PlumbWS-mac-universal.dmg` and `PlumbWS-x86_64.AppImage`,
   runs the MCP tests on all three systems, and publishes the GitHub release with the installers attached.
   Keep those asset names: `install-desktop.sh` downloads `PlumbWS-x86_64.AppImage` by name.

To test a build without releasing, open **Actions → Build & release → Run workflow** and download the
installers from the run's *Artifacts*.

Pushing changes to `.github/workflows/` needs a GitHub token with the **workflow** scope.

Please keep PlumbWS **free, offline-first and private**: no tracking, no required accounts.
