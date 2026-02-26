# Workspace Scratchpad

A small Electron + React + TypeScript demo app built on Electron Forge (Vite template) with production-grade security boundaries.

## Features

- Add local folder workspaces via native OS directory picker
- List markdown notes (`*.md`) in each workspace
- Create, open, edit, and save notes
- Search notes by filename and content
- Settings for theme (`light`/`dark`) and `Open at login`
- Secure preload bridge (`window.scratchpad`) with strict typed IPC and zod validation

## Security Model

- Renderer has no Node.js access
- `nodeIntegration: false`
- `contextIsolation: true`
- Filesystem and dialogs only run in Main process
- Preload exposes a minimal, typed API surface
- No generic IPC access in renderer

## Tech Stack

- Electron Forge + Vite + TypeScript
- React + React Router
- Zustand
- zod
- Tailwind CSS v4 + shadcn/ui components
- electron-store for non-secret settings persistence

## Commands

```bash
pnpm dev       # Run app in development (Electron Forge)
pnpm start     # Same as dev
pnpm build     # Type check
pnpm package   # Package app
pnpm make      # Build distributables for target makers
pnpm lint      # ESLint
```

## Notes

- `Open at login` may behave as a mock/fallback in development depending on OS support.
- If secrets/tokens are needed in future, use OS keychain (`keytar`) instead of `electron-store`.
