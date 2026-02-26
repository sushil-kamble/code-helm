import { contextBridge, ipcRenderer } from 'electron';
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
  structuredErrorSchema,
  threadListResponseSchema,
  workspaceRefSchema,
  type CodeHelmApi,
  type StructuredError,
} from '../shared/ipcSchemas';

const toStructuredError = (error: unknown): StructuredError => {
  if (error instanceof Error) {
    try {
      return structuredErrorSchema.parse(JSON.parse(error.message));
    } catch {
      return {
        code: 'IPC_ERROR',
        message: error.message,
      };
    }
  }

  return {
    code: 'IPC_ERROR',
    message: 'Unknown IPC error',
    details: error,
  };
};

const throwStructuredError = (error: unknown): never => {
  const parsed = toStructuredError(error);
  const wrapped = new Error(parsed.message) as Error & StructuredError;
  wrapped.code = parsed.code;
  wrapped.details = parsed.details;
  throw wrapped;
};

const invoke = async <TInput, TOutput>(
  channel: string,
  payload: TInput,
  inputSchema: z.ZodType<TInput>,
  outputSchema: z.ZodType<TOutput>,
): Promise<TOutput> => {
  const validatedPayload = inputSchema.parse(payload);

  try {
    const result = await ipcRenderer.invoke(channel, validatedPayload);
    return outputSchema.parse(result);
  } catch (error) {
    return throwStructuredError(error);
  }
};

const api: CodeHelmApi = {
  listWorkspaces: () =>
    invoke(ipcChannels.listWorkspaces, undefined, z.undefined(), workspaceRefSchema.array()),
  importWorkspace: () =>
    invoke(ipcChannels.importWorkspace, undefined, z.undefined(), workspaceRefSchema),
  listThreads: (workspaceId, cursor) =>
    invoke(
      ipcChannels.listThreads,
      { workspaceId, cursor: cursor ?? null },
      listThreadsInputSchema,
      threadListResponseSchema,
    ),
  readThread: (workspaceId, threadId) =>
    invoke(
      ipcChannels.readThread,
      { workspaceId, threadId },
      readThreadInputSchema,
      readThreadResponseSchema,
    ),
  startTurn: (input) =>
    invoke(ipcChannels.startTurn, input, startTurnInputSchema, startTurnAckSchema),
  interruptTurn: (streamId) =>
    invoke(
      ipcChannels.interruptTurn,
      { streamId },
      interruptTurnInputSchema,
      interruptTurnResponseSchema,
    ),
  onStreamEvent: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, payload: unknown) => {
      try {
        const parsed = streamEnvelopeSchema.parse(payload);
        listener(parsed);
      } catch (error) {
        console.warn('[code-helm][stream] Ignoring invalid stream payload', error);
      }
    };

    ipcRenderer.on(ipcEvents.streamEvent, wrapped);
    return () => {
      ipcRenderer.removeListener(ipcEvents.streamEvent, wrapped);
    };
  },
};

contextBridge.exposeInMainWorld('codeHelm', api);
