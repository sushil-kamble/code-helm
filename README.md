# Code Helm

Desktop Codex-style chat client built with Electron + React + TypeScript.

## MVP Scope

- Import local projects (workspace paths) from the sidebar.
- View project-scoped threads from Codex App Server (`thread/list` filtered by cwd + source `appServer`).
- Open thread history from Codex App Server (`thread/read` with `includeTurns=true`).
- Stream new turns in real time through Codex App Server.
- Core controls only: send, stop, retry, code-block copy.

Out of scope for this MVP: Smart Edit, usage widgets, theme/settings panels, thread rename/archive/delete.

## Architecture

- Main process owns a singleton `CodexAppServerService` that manages the `codex app-server` process.
- Renderer talks to main through a typed preload bridge: `window.codeHelm`.
- Turn stream events are pushed from main to renderer over `code-helm:stream:event`.
- Imported workspaces are persisted locally via `electron-store`.
- Thread/message history source of truth is Codex App Server.

## Security Boundary

- `nodeIntegration: false`
- `contextIsolation: true`
- Renderer has no direct filesystem/process access.
- Privileged operations happen in main process behind validated IPC.

## Commands

```bash
pnpm dev       # Start Electron app in development
pnpm build     # Type check
pnpm lint      # ESLint
pnpm package   # Package app
pnpm make      # Build platform distributables
```

## Key Paths

- Shared IPC schemas: `src/shared/ipcSchemas.ts`
- Preload bridge: `src/preload/preload.ts`
- App server runtime: `src/main/services/CodexAppServerService.ts`
- IPC handlers: `src/main/ipc/handlers.ts`
- Chat UI route: `src/renderer/routes/Chat.tsx`
- Chat hook: `src/renderer/hooks/useCodexChat.ts`
