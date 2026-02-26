import { randomUUID } from 'node:crypto';
import { dialog, ipcMain } from 'electron';
import { z } from 'zod';
import {
  interruptTurnInputSchema,
  interruptTurnResponseSchema,
  ipcChannels,
  ipcEvents,
  listThreadsInputSchema,
  readThreadInputSchema,
  readThreadResponseSchema,
  startTurnAckSchema,
  startTurnInputSchema,
  streamEnvelopeSchema,
  threadListResponseSchema,
  workspaceRefSchema,
} from '../../shared/ipcSchemas';
import type { WorkspaceService } from '../services/WorkspaceService';
import type { CodexAppServerService } from '../services/CodexAppServerService';
import { IpcError, withValidation } from './validation';

const unknownPayloadSchema = z.unknown().optional();

export interface HandlerDependencies {
  workspaceService: WorkspaceService;
  codexAppServerService: CodexAppServerService;
}

export const registerIpcHandlers = ({
  workspaceService,
  codexAppServerService,
}: HandlerDependencies): void => {
  const channels = Object.values(ipcChannels);
  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    ipcChannels.importWorkspace,
    withValidation(unknownPayloadSchema, workspaceRefSchema, async () => {
      const result = await dialog.showOpenDialog({
        title: 'Import project folder',
        properties: ['openDirectory'],
      });

      if (result.canceled || result.filePaths.length === 0) {
        throw new IpcError('USER_CANCELED', 'Workspace import canceled by user');
      }

      return workspaceService.add(result.filePaths[0]);
    }),
  );

  ipcMain.handle(
    ipcChannels.listWorkspaces,
    withValidation(unknownPayloadSchema, workspaceRefSchema.array(), async () => {
      return workspaceService.list();
    }),
  );

  ipcMain.handle(
    ipcChannels.listThreads,
    withValidation(listThreadsInputSchema, threadListResponseSchema, async ({ workspaceId, cursor }) => {
      const workspace = workspaceService.findById(workspaceId);
      return await codexAppServerService.listThreadsByCwd(workspace.path, cursor ?? null);
    }),
  );

  ipcMain.handle(
    ipcChannels.readThread,
    withValidation(readThreadInputSchema, readThreadResponseSchema, async ({ workspaceId, threadId }) => {
      workspaceService.findById(workspaceId);
      return await codexAppServerService.readThread(threadId);
    }),
  );

  ipcMain.handle(
    ipcChannels.startTurn,
    withValidation(
      startTurnInputSchema,
      startTurnAckSchema,
      async ({ workspaceId, threadId, prompt }, event) => {
        if (!event) {
          throw new IpcError('INTERNAL_ERROR', 'Missing IPC event context for stream subscription');
        }

        const trimmedPrompt = prompt.trim();
        if (!trimmedPrompt) {
          throw new IpcError('VALIDATION_ERROR', 'Prompt is required');
        }

        const workspace = workspaceService.findById(workspaceId);
        const streamId = randomUUID();

        const emit = (streamEvent: z.infer<typeof streamEnvelopeSchema>['event']) => {
          if (event.sender.isDestroyed()) {
            return;
          }

          const payload = {
            streamId,
            event: streamEvent,
          };

          const validated = streamEnvelopeSchema.parse(payload);
          event.sender.send(ipcEvents.streamEvent, validated);
        };

        const prepared = await codexAppServerService.prepareTurn({
          streamId,
          cwd: workspace.path,
          threadId,
          emit,
        });

        void codexAppServerService.runTurn({
          streamId,
          prompt: trimmedPrompt,
          cwd: workspace.path,
        });

        return {
          streamId,
          threadId: prepared.threadId,
        };
      },
    ),
  );

  ipcMain.handle(
    ipcChannels.interruptTurn,
    withValidation(interruptTurnInputSchema, interruptTurnResponseSchema, async ({ streamId }) => {
      return { interrupted: codexAppServerService.interrupt(streamId) };
    }),
  );
};
