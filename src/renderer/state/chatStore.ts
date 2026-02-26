import { create } from 'zustand';
import type { ChatMessage, ThreadSummary } from '../../shared/ipcSchemas';

type ThreadBucket = {
  data: ThreadSummary[];
  nextCursor: string | null;
  loading: boolean;
  loaded: boolean;
  error: string | null;
};

const EMPTY_BUCKET: ThreadBucket = {
  data: [],
  nextCursor: null,
  loading: false,
  loaded: false,
  error: null,
};

const isDraftThreadId = (threadId: string | null | undefined): boolean => {
  return Boolean(threadId && threadId.startsWith('draft:'));
};

const sortThreadsByUpdatedAt = (threads: ThreadSummary[]): ThreadSummary[] => {
  return [...threads].sort((a, b) => b.updatedAt - a.updatedAt);
};

const mergeThreads = (current: ThreadSummary[], incoming: ThreadSummary[]): ThreadSummary[] => {
  const byId = new Map<string, ThreadSummary>();

  for (const thread of current) {
    byId.set(thread.id, thread);
  }

  for (const thread of incoming) {
    byId.set(thread.id, thread);
  }

  return sortThreadsByUpdatedAt(Array.from(byId.values()));
};

const getThreadPreviewFromMessages = (messages: ChatMessage[]): string => {
  const firstUserMessage = messages.find((message) => message.role === 'user');
  if (!firstUserMessage) {
    return 'New thread';
  }

  const trimmed = firstUserMessage.text.replace(/\s+/g, ' ').trim();
  if (!trimmed) {
    return 'New thread';
  }

  return trimmed.length > 60 ? `${trimmed.slice(0, 60)}...` : trimmed;
};

interface ChatState {
  threadsByWorkspace: Record<string, ThreadBucket>;
  activeThreadIdByWorkspace: Record<string, string | null>;
  messagesByThread: Record<string, ChatMessage[]>;
  loadedMessagesByThread: Record<string, boolean>;
  loadingMessagesByThread: Record<string, boolean>;
  threadErrorsByThread: Record<string, string | null>;

  setActiveThread: (workspaceId: string, threadId: string | null) => void;
  setThreadMessages: (threadId: string, messages: ChatMessage[]) => void;
  moveThreadMessages: (fromThreadId: string, toThreadId: string) => void;
  appendMessage: (threadId: string, message: ChatMessage) => void;
  updateMessageText: (threadId: string, messageId: string, updater: (text: string) => string) => void;
  removeMessage: (threadId: string, messageId: string) => void;
  setThreadError: (threadId: string, error: string | null) => void;

  loadThreads: (workspaceId: string) => Promise<void>;
  loadMoreThreads: (workspaceId: string) => Promise<void>;
  ensureThreadMessages: (workspaceId: string, threadId: string) => Promise<void>;
  loadThreadMessages: (workspaceId: string, threadId: string) => Promise<void>;
}

export const useChatStore = create<ChatState>((set, get) => ({
  threadsByWorkspace: {},
  activeThreadIdByWorkspace: {},
  messagesByThread: {},
  loadedMessagesByThread: {},
  loadingMessagesByThread: {},
  threadErrorsByThread: {},

  setActiveThread: (workspaceId, threadId) => {
    set((state) => ({
      activeThreadIdByWorkspace: {
        ...state.activeThreadIdByWorkspace,
        [workspaceId]: threadId,
      },
    }));
  },

  setThreadMessages: (threadId, messages) => {
    set((state) => ({
      messagesByThread: {
        ...state.messagesByThread,
        [threadId]: messages,
      },
      loadedMessagesByThread: {
        ...state.loadedMessagesByThread,
        [threadId]: true,
      },
    }));
  },

  moveThreadMessages: (fromThreadId, toThreadId) => {
    set((state) => {
      const fromMessages = state.messagesByThread[fromThreadId] ?? [];
      const toMessages = state.messagesByThread[toThreadId] ?? [];
      const fromError = state.threadErrorsByThread[fromThreadId] ?? null;
      const nextMessagesByThread = { ...state.messagesByThread };
      const nextThreadErrors = { ...state.threadErrorsByThread };
      const nextLoadedMessages = { ...state.loadedMessagesByThread };

      delete nextMessagesByThread[fromThreadId];
      delete nextThreadErrors[fromThreadId];
      delete nextLoadedMessages[fromThreadId];

      nextMessagesByThread[toThreadId] = [...toMessages, ...fromMessages];
      nextThreadErrors[toThreadId] = fromError;
      nextLoadedMessages[toThreadId] = true;

      return {
        messagesByThread: nextMessagesByThread,
        threadErrorsByThread: nextThreadErrors,
        loadedMessagesByThread: nextLoadedMessages,
      };
    });
  },

  appendMessage: (threadId, message) => {
    set((state) => ({
      messagesByThread: {
        ...state.messagesByThread,
        [threadId]: [...(state.messagesByThread[threadId] ?? []), message],
      },
      loadedMessagesByThread: {
        ...state.loadedMessagesByThread,
        [threadId]: true,
      },
    }));
  },

  updateMessageText: (threadId, messageId, updater) => {
    set((state) => ({
      messagesByThread: {
        ...state.messagesByThread,
        [threadId]: (state.messagesByThread[threadId] ?? []).map((message) => {
          if (message.id !== messageId) {
            return message;
          }

          return {
            ...message,
            text: updater(message.text),
          };
        }),
      },
    }));
  },

  removeMessage: (threadId, messageId) => {
    set((state) => ({
      messagesByThread: {
        ...state.messagesByThread,
        [threadId]: (state.messagesByThread[threadId] ?? []).filter((message) => message.id !== messageId),
      },
    }));
  },

  setThreadError: (threadId, error) => {
    set((state) => ({
      threadErrorsByThread: {
        ...state.threadErrorsByThread,
        [threadId]: error,
      },
    }));
  },

  loadThreads: async (workspaceId) => {
    set((state) => ({
      threadsByWorkspace: {
        ...state.threadsByWorkspace,
        [workspaceId]: {
          ...(state.threadsByWorkspace[workspaceId] ?? EMPTY_BUCKET),
          loading: true,
          error: null,
        },
      },
    }));

    try {
      const response = await window.codeHelm.listThreads(workspaceId, null);

      set((state) => {
        const activeThreadId = state.activeThreadIdByWorkspace[workspaceId] ?? null;
        const activeThreadMessages = activeThreadId
          ? (state.messagesByThread[activeThreadId] ?? [])
          : [];
        const activeThreadIsLoading = activeThreadId
          ? (state.loadingMessagesByThread[activeThreadId] ?? false)
          : false;
        const activeThreadInResponse = activeThreadId
          ? response.data.some((thread) => thread.id === activeThreadId)
          : false;

        const hasActiveThread =
          activeThreadId !== null &&
          (isDraftThreadId(activeThreadId) ||
            activeThreadInResponse ||
            activeThreadMessages.length > 0 ||
            activeThreadIsLoading);

        const normalizedThreads =
          activeThreadId &&
          !isDraftThreadId(activeThreadId) &&
          !activeThreadInResponse &&
          activeThreadMessages.length > 0
            ? mergeThreads(response.data, [
                {
                  id: activeThreadId,
                  preview: getThreadPreviewFromMessages(activeThreadMessages),
                  createdAt: Math.floor(Date.now() / 1000),
                  updatedAt: Math.floor(Date.now() / 1000),
                },
              ])
            : sortThreadsByUpdatedAt(response.data);

        return {
          threadsByWorkspace: {
            ...state.threadsByWorkspace,
            [workspaceId]: {
              data: normalizedThreads,
              nextCursor: response.nextCursor,
              loading: false,
              loaded: true,
              error: null,
            },
          },
          activeThreadIdByWorkspace: {
            ...state.activeThreadIdByWorkspace,
            [workspaceId]: hasActiveThread ? activeThreadId : (response.data[0]?.id ?? null),
          },
        };
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load threads';
      set((state) => ({
        threadsByWorkspace: {
          ...state.threadsByWorkspace,
          [workspaceId]: {
            ...(state.threadsByWorkspace[workspaceId] ?? EMPTY_BUCKET),
            loading: false,
            loaded: true,
            error: message,
          },
        },
      }));
    }
  },

  loadMoreThreads: async (workspaceId) => {
    const bucket = get().threadsByWorkspace[workspaceId] ?? EMPTY_BUCKET;
    if (!bucket.nextCursor || bucket.loading) {
      return;
    }

    set((state) => ({
      threadsByWorkspace: {
        ...state.threadsByWorkspace,
        [workspaceId]: {
          ...bucket,
          loading: true,
          error: null,
        },
      },
    }));

    try {
      const response = await window.codeHelm.listThreads(workspaceId, bucket.nextCursor);

      set((state) => {
        const current = state.threadsByWorkspace[workspaceId] ?? EMPTY_BUCKET;
        return {
          threadsByWorkspace: {
            ...state.threadsByWorkspace,
            [workspaceId]: {
              ...current,
              data: mergeThreads(current.data, response.data),
              nextCursor: response.nextCursor,
              loading: false,
              loaded: true,
              error: null,
            },
          },
        };
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load more threads';
      set((state) => ({
        threadsByWorkspace: {
          ...state.threadsByWorkspace,
          [workspaceId]: {
            ...(state.threadsByWorkspace[workspaceId] ?? EMPTY_BUCKET),
            loading: false,
            loaded: true,
            error: message,
          },
        },
      }));
    }
  },

  ensureThreadMessages: async (workspaceId, threadId) => {
    if (isDraftThreadId(threadId)) {
      return;
    }

    const alreadyLoaded = get().loadedMessagesByThread[threadId] ?? false;
    const isLoading = get().loadingMessagesByThread[threadId] ?? false;

    if (alreadyLoaded || isLoading) {
      return;
    }

    await get().loadThreadMessages(workspaceId, threadId);
  },

  loadThreadMessages: async (workspaceId, threadId) => {
    if (isDraftThreadId(threadId)) {
      return;
    }

    set((state) => ({
      loadingMessagesByThread: {
        ...state.loadingMessagesByThread,
        [threadId]: true,
      },
      threadErrorsByThread: {
        ...state.threadErrorsByThread,
        [threadId]: null,
      },
    }));

    try {
      const response = await window.codeHelm.readThread(workspaceId, threadId);

      set((state) => ({
        messagesByThread: {
          ...state.messagesByThread,
          [threadId]: response.messages,
        },
        loadedMessagesByThread: {
          ...state.loadedMessagesByThread,
          [threadId]: true,
        },
        loadingMessagesByThread: {
          ...state.loadingMessagesByThread,
          [threadId]: false,
        },
        threadErrorsByThread: {
          ...state.threadErrorsByThread,
          [threadId]: null,
        },
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load thread';
      set((state) => ({
        loadingMessagesByThread: {
          ...state.loadingMessagesByThread,
          [threadId]: false,
        },
        threadErrorsByThread: {
          ...state.threadErrorsByThread,
          [threadId]: message,
        },
      }));
    }
  },
}));
