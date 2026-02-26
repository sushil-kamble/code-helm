import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StreamEnvelope } from '../../shared/ipcSchemas';
import { getErrorMessage } from '@/state/helpers';
import { useChatStore } from '@/state/chatStore';
import { useWorkspaceStore } from '@/state/workspaceStore';

type ActiveStreamContext = {
  streamId: string;
  workspaceId: string;
  threadId: string;
  assistantMessageIdByItemId: Map<string, string>;
  pendingDeltaByItemId: Map<string, string>;
  hasAssistantContent: boolean;
  rafId: number | null;
};

export type CodexActivity = {
  id: string;
  method: string;
  message: string;
  itemId?: string;
  itemType?: string;
  timestamp: number;
};

const lastPromptByThread = new Map<string, string>();
const EMPTY_MESSAGES: Array<never> = [];
const EMPTY_ACTIVITIES: Array<never> = [];

const toDraftThreadId = (workspaceId: string): string => `draft:${workspaceId}`;
const isDraftThreadId = (threadId: string | null | undefined): boolean =>
  Boolean(threadId && threadId.startsWith('draft:'));

export function useCodexChat() {
  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const activeThreadId = useChatStore((state) => {
    if (!activeWorkspaceId) return null;
    return state.activeThreadIdByWorkspace[activeWorkspaceId] ?? null;
  });

  const messages = useChatStore((state) => {
    if (!activeThreadId) return EMPTY_MESSAGES;
    return state.messagesByThread[activeThreadId] ?? EMPTY_MESSAGES;
  });

  const threadError = useChatStore((state) => {
    if (!activeThreadId) return null;
    return state.threadErrorsByThread[activeThreadId] ?? null;
  });

  const isThreadLoading = useChatStore((state) => {
    if (!activeThreadId) return false;
    return state.loadingMessagesByThread[activeThreadId] ?? false;
  });

  const [isStreaming, setIsStreaming] = useState(false);
  const [activitiesByThread, setActivitiesByThread] = useState<
    Record<string, CodexActivity[]>
  >({});
  const activeStreamRef = useRef<ActiveStreamContext | null>(null);

  const ensureAssistantMessage = useCallback((context: ActiveStreamContext, itemId: string): string => {
    const existing = context.assistantMessageIdByItemId.get(itemId);
    if (existing) {
      return existing;
    }

    const messageId = `assistant-${itemId}-${Date.now()}`;
    context.assistantMessageIdByItemId.set(itemId, messageId);
    useChatStore.getState().appendMessage(context.threadId, { id: messageId, role: 'assistant', text: '' });
    return messageId;
  }, []);

  const flushPendingDelta = useCallback((context: ActiveStreamContext) => {
    if (context.pendingDeltaByItemId.size === 0) {
      context.rafId = null;
      return;
    }

    const store = useChatStore.getState();
    for (const [itemId, delta] of context.pendingDeltaByItemId.entries()) {
      if (!delta) continue;
      const assistantMessageId = ensureAssistantMessage(context, itemId);
      store.updateMessageText(context.threadId, assistantMessageId, (text) => `${text}${delta}`);
    }

    context.pendingDeltaByItemId.clear();
    context.rafId = null;
  }, [ensureAssistantMessage]);

  const removeEmptyAssistantMessages = useCallback((context: ActiveStreamContext) => {
    const store = useChatStore.getState();
    const messages = store.messagesByThread[context.threadId] ?? [];
    const idsToRemove = new Set(
      Array.from(context.assistantMessageIdByItemId.values()).filter((messageId) => {
        const message = messages.find((entry) => entry.id === messageId);
        return Boolean(message && message.role === 'assistant' && !message.text.trim());
      }),
    );

    for (const messageId of idsToRemove) {
      store.removeMessage(context.threadId, messageId);
    }
  }, []);

  const pushActivity = useCallback((threadId: string, activity: Omit<CodexActivity, 'id' | 'timestamp'>) => {
    setActivitiesByThread((current) => ({
      ...current,
      [threadId]: [
        ...(current[threadId] ?? []),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          timestamp: Date.now(),
          ...activity,
        },
      ].slice(-100),
    }));
  }, []);

  const closeStream = useCallback(() => {
    const context = activeStreamRef.current;
    if (context && context.rafId !== null) {
      window.cancelAnimationFrame(context.rafId);
      context.rafId = null;
    }

    activeStreamRef.current = null;
    setIsStreaming(false);
  }, []);

  const handleStreamEvent = useCallback(
    (payload: StreamEnvelope) => {
      const context = activeStreamRef.current;
      if (!context || payload.streamId !== context.streamId) {
        return;
      }

      const store = useChatStore.getState();
      const { event } = payload;

      switch (event.type) {
        case 'item_started': {
          if (event.itemType === 'agentMessage') {
            ensureAssistantMessage(context, event.itemId);
          }
          break;
        }

        case 'assistant_delta': {
          ensureAssistantMessage(context, event.itemId);
          context.pendingDeltaByItemId.set(
            event.itemId,
            `${context.pendingDeltaByItemId.get(event.itemId) ?? ''}${event.delta}`,
          );
          context.hasAssistantContent = true;
          if (context.rafId === null) {
            context.rafId = window.requestAnimationFrame(() => {
              const currentContext = activeStreamRef.current;
              if (!currentContext || currentContext.streamId !== payload.streamId) {
                return;
              }
              flushPendingDelta(currentContext);
            });
          }
          break;
        }

        case 'assistant_final': {
          const assistantMessageId = ensureAssistantMessage(context, event.itemId);
          context.pendingDeltaByItemId.delete(event.itemId);
          context.hasAssistantContent = true;
          store.updateMessageText(context.threadId, assistantMessageId, () => event.text);
          break;
        }

        case 'activity': {
          pushActivity(context.threadId, {
            method: event.method,
            message: event.message,
            itemId: event.itemId,
            itemType: event.itemType,
          });
          break;
        }

        case 'turn_completed': {
          if (context.rafId !== null) {
            window.cancelAnimationFrame(context.rafId);
            context.rafId = null;
          }
          context.pendingDeltaByItemId.clear();
          store.setThreadError(context.threadId, null);
          setIsStreaming(false);
          break;
        }

        case 'turn_failed':
        case 'error': {
          flushPendingDelta(context);
          if (!context.hasAssistantContent) {
            removeEmptyAssistantMessages(context);
          }
          store.setThreadError(context.threadId, event.message);
          setIsStreaming(false);
          break;
        }

        case 'stream_closed': {
          flushPendingDelta(context);
          removeEmptyAssistantMessages(context);
          closeStream();
          break;
        }

        default:
          break;
      }
    },
    [closeStream, ensureAssistantMessage, flushPendingDelta, pushActivity, removeEmptyAssistantMessages],
  );

  useEffect(() => {
    return window.codeHelm.onStreamEvent(handleStreamEvent);
  }, [handleStreamEvent]);

  const stop = useCallback(async () => {
    const context = activeStreamRef.current;
    if (!context) return;

    try {
      await window.codeHelm.interruptTurn(context.streamId);
    } catch {
      // Best effort only.
    }
  }, []);

  useEffect(() => {
    const context = activeStreamRef.current;
    if (!context) return;

    if (context.workspaceId !== activeWorkspaceId || context.threadId !== activeThreadId) {
      void window.codeHelm.interruptTurn(context.streamId);
    }
  }, [activeWorkspaceId, activeThreadId]);

  useEffect(() => {
    if (!activeWorkspaceId || !activeThreadId || isDraftThreadId(activeThreadId)) {
      return;
    }

    void useChatStore.getState().ensureThreadMessages(activeWorkspaceId, activeThreadId);
  }, [activeWorkspaceId, activeThreadId]);

  const sendMessage = useCallback(
    async (rawPrompt: string) => {
      const workspaceId = activeWorkspaceId;
      const prompt = rawPrompt.trim();
      if (!workspaceId || !prompt) return;

      if (activeStreamRef.current) {
        await stop();
      }

      const store = useChatStore.getState();
      let threadId = store.activeThreadIdByWorkspace[workspaceId] ?? null;

      if (!threadId) {
        threadId = toDraftThreadId(workspaceId);
        store.setActiveThread(workspaceId, threadId);
        store.setThreadMessages(threadId, []);
      }

      const userMessageId = `user-${Date.now()}`;

      store.setThreadError(threadId, null);
      store.appendMessage(threadId, { id: userMessageId, role: 'user', text: prompt });

      try {
        const ack = await window.codeHelm.startTurn({
          workspaceId,
          threadId: isDraftThreadId(threadId) ? null : threadId,
          prompt,
        });

        if (threadId !== ack.threadId) {
          store.moveThreadMessages(threadId, ack.threadId);
          threadId = ack.threadId;
          store.setActiveThread(workspaceId, threadId);
        }

        activeStreamRef.current = {
          streamId: ack.streamId,
          workspaceId,
          threadId,
          assistantMessageIdByItemId: new Map<string, string>(),
          pendingDeltaByItemId: new Map<string, string>(),
          hasAssistantContent: false,
          rafId: null,
        };

        lastPromptByThread.set(threadId, prompt);
        setIsStreaming(true);

        void store.loadThreads(workspaceId);
      } catch (error) {
        store.setThreadError(threadId, getErrorMessage(error));
        closeStream();
      }
    },
    [activeWorkspaceId, closeStream, stop],
  );

  const retry = useCallback(async () => {
    if (isStreaming || !activeThreadId) {
      return;
    }

    const prompt = lastPromptByThread.get(activeThreadId);
    if (!prompt) {
      return;
    }

    const store = useChatStore.getState();
    const currentMessages = [...(store.messagesByThread[activeThreadId] ?? [])];

    if (currentMessages.length > 0 && currentMessages[currentMessages.length - 1]?.role === 'assistant') {
      currentMessages.pop();
    }

    if (currentMessages.length > 0 && currentMessages[currentMessages.length - 1]?.role === 'user') {
      currentMessages.pop();
    }

    store.setThreadMessages(activeThreadId, currentMessages);
    store.setThreadError(activeThreadId, null);

    await sendMessage(prompt);
  }, [activeThreadId, isStreaming, sendMessage]);

  const newThread = useCallback(async () => {
    const workspaceId = activeWorkspaceId;
    if (!workspaceId) return;

    if (activeStreamRef.current) {
      await stop();
    }

    const draftThreadId = toDraftThreadId(workspaceId);
    const store = useChatStore.getState();
    store.setActiveThread(workspaceId, draftThreadId);
    store.setThreadMessages(draftThreadId, []);
    store.setThreadError(draftThreadId, null);
  }, [activeWorkspaceId, stop]);

  const selectThread = useCallback(
    async (threadId: string) => {
      const workspaceId = activeWorkspaceId;
      if (!workspaceId) {
        return;
      }

      if (activeStreamRef.current) {
        await stop();
      }

      const store = useChatStore.getState();
      store.setActiveThread(workspaceId, threadId);
      store.setThreadError(threadId, null);

      if (!isDraftThreadId(threadId)) {
        void store.ensureThreadMessages(workspaceId, threadId);
      }
    },
    [activeWorkspaceId, stop],
  );

  const activities = useMemo(() => {
    if (!activeThreadId) return EMPTY_ACTIVITIES;
    return activitiesByThread[activeThreadId] ?? EMPTY_ACTIVITIES;
  }, [activeThreadId, activitiesByThread]);

  return useMemo(
    () => ({
      activeThreadId,
      messages,
      activities,
      threadError,
      isThreadLoading,
      isStreaming,
      sendMessage,
      stop,
      retry,
      newThread,
      selectThread,
    }),
    [
      activeThreadId,
      messages,
      activities,
      threadError,
      isThreadLoading,
      isStreaming,
      sendMessage,
      stop,
      retry,
      newThread,
      selectThread,
    ],
  );
}
