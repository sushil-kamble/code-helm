import { z } from 'zod';

export const ipcChannels = {
  importWorkspace: 'code-helm:workspace:import',
  listWorkspaces: 'code-helm:workspace:list',
  listThreads: 'code-helm:thread:list',
  readThread: 'code-helm:thread:read',
  startTurn: 'code-helm:turn:start',
  interruptTurn: 'code-helm:turn:interrupt',
} as const;

export const ipcEvents = {
  streamEvent: 'code-helm:stream:event',
} as const;

export const roleSchema = z.enum(['user', 'assistant']);

export const workspaceRefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  path: z.string().min(1),
});

export const threadSummarySchema = z.object({
  id: z.string().min(1),
  preview: z.string(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

export const chatMessageSchema = z.object({
  id: z.string().min(1),
  role: roleSchema,
  text: z.string(),
});

export const listThreadsInputSchema = z.object({
  workspaceId: z.string().min(1),
  cursor: z.string().nullable().optional(),
});

export const threadListResponseSchema = z.object({
  data: threadSummarySchema.array(),
  nextCursor: z.string().nullable(),
});

export const readThreadInputSchema = z.object({
  workspaceId: z.string().min(1),
  threadId: z.string().min(1),
});

export const readThreadResponseSchema = z.object({
  threadId: z.string().min(1),
  messages: chatMessageSchema.array(),
});

export const startTurnInputSchema = z.object({
  workspaceId: z.string().min(1),
  threadId: z.string().nullable(),
  prompt: z.string().min(1),
});

export const startTurnAckSchema = z.object({
  streamId: z.string().min(1),
  threadId: z.string().min(1),
});

export const interruptTurnInputSchema = z.object({
  streamId: z.string().min(1),
});

export const interruptTurnResponseSchema = z.object({
  interrupted: z.boolean(),
});

export const streamEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('thread_started'),
    threadId: z.string().min(1),
  }),
  z.object({
    type: z.literal('turn_started'),
    turnId: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal('assistant_delta'),
    itemId: z.string().min(1),
    delta: z.string(),
  }),
  z.object({
    type: z.literal('assistant_final'),
    itemId: z.string().min(1),
    text: z.string(),
  }),
  z.object({
    type: z.literal('item_started'),
    itemId: z.string().min(1),
    itemType: z.string().min(1),
    summary: z.string(),
  }),
  z.object({
    type: z.literal('item_completed'),
    itemId: z.string().min(1),
    itemType: z.string().min(1),
    summary: z.string(),
  }),
  z.object({
    type: z.literal('plan_delta'),
    itemId: z.string().min(1),
    delta: z.string(),
  }),
  z.object({
    type: z.literal('reasoning_summary_delta'),
    itemId: z.string().min(1),
    summaryIndex: z.number().int().nonnegative(),
    delta: z.string(),
  }),
  z.object({
    type: z.literal('command_output_delta'),
    itemId: z.string().min(1),
    delta: z.string(),
  }),
  z.object({
    type: z.literal('activity'),
    method: z.string().min(1),
    message: z.string().min(1),
    itemId: z.string().min(1).optional(),
    itemType: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal('turn_completed'),
    status: z.enum(['completed', 'interrupted']),
  }),
  z.object({
    type: z.literal('turn_failed'),
    message: z.string().min(1),
  }),
  z.object({
    type: z.literal('error'),
    message: z.string().min(1),
  }),
  z.object({
    type: z.literal('stream_closed'),
  }),
]);

export const streamEnvelopeSchema = z.object({
  streamId: z.string().min(1),
  event: streamEventSchema,
});

export const structuredErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  details: z.unknown().optional(),
});

export type Role = z.infer<typeof roleSchema>;
export type WorkspaceRef = z.infer<typeof workspaceRefSchema>;
export type ThreadSummary = z.infer<typeof threadSummarySchema>;
export type ChatMessage = z.infer<typeof chatMessageSchema>;
export type ListThreadsInput = z.infer<typeof listThreadsInputSchema>;
export type ThreadListResponse = z.infer<typeof threadListResponseSchema>;
export type ReadThreadInput = z.infer<typeof readThreadInputSchema>;
export type ReadThreadResponse = z.infer<typeof readThreadResponseSchema>;
export type StartTurnInput = z.infer<typeof startTurnInputSchema>;
export type StartTurnAck = z.infer<typeof startTurnAckSchema>;
export type InterruptTurnInput = z.infer<typeof interruptTurnInputSchema>;
export type InterruptTurnResponse = z.infer<typeof interruptTurnResponseSchema>;
export type StreamEvent = z.infer<typeof streamEventSchema>;
export type StreamEnvelope = z.infer<typeof streamEnvelopeSchema>;
export type StructuredError = z.infer<typeof structuredErrorSchema>;

export interface CodeHelmApi {
  listWorkspaces: () => Promise<WorkspaceRef[]>;
  importWorkspace: () => Promise<WorkspaceRef>;
  listThreads: (workspaceId: string, cursor?: string | null) => Promise<ThreadListResponse>;
  readThread: (workspaceId: string, threadId: string) => Promise<ReadThreadResponse>;
  startTurn: (input: StartTurnInput) => Promise<StartTurnAck>;
  interruptTurn: (streamId: string) => Promise<InterruptTurnResponse>;
  onStreamEvent: (listener: (payload: StreamEnvelope) => void) => () => void;
}
