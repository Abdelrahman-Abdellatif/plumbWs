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

1. Update the version in `package.json` and add an entry to `CHANGELOG.md`.
2. `npm run dist` → `release/PlumbWS-x86_64.AppImage`.
3. Commit, tag (`git tag v0.3.0`) and push with tags.
4. Create a GitHub release for the tag and upload `PlumbWS-x86_64.AppImage`
   (the installer always downloads the asset with exactly this name from the latest release).

Please keep PlumbWS **free, offline-first and private**: no tracking, no required accounts.
