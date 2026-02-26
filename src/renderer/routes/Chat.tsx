import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AppSidebar } from '@/components/Sidebar';
import { MarkdownMessage } from '@/components/MarkdownMessage';
import { useCodexChat } from '@/hooks/useCodexChat';
import { useChatStore } from '@/state/chatStore';
import { getErrorMessage } from '@/state/helpers';
import { useWorkspaceStore } from '@/state/workspaceStore';

const NEAR_BOTTOM_THRESHOLD = 140;
const SHOW_SCROLL_TO_BOTTOM_THRESHOLD = 220;
const EMPTY_THREADS: Array<never> = [];
const EMPTY_THREAD_BUCKET = Object.freeze({
  data: EMPTY_THREADS,
  nextCursor: null,
  loading: false,
  loaded: false,
  error: null as string | null,
});

const isDraftThreadId = (threadId: string | null | undefined): boolean => {
  return Boolean(threadId && threadId.startsWith('draft:'));
};

const Chat = () => {
  const initialized = useWorkspaceStore((state) => state.initialized);
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const loadWorkspaces = useWorkspaceStore((state) => state.loadWorkspaces);
  const importWorkspace = useWorkspaceStore((state) => state.importWorkspace);
  const setActiveWorkspace = useWorkspaceStore((state) => state.setActiveWorkspace);

  const loadThreads = useChatStore((state) => state.loadThreads);
  const loadMoreThreads = useChatStore((state) => state.loadMoreThreads);

  const threadBucket = useChatStore((state) => {
    if (!activeWorkspaceId) {
      return EMPTY_THREAD_BUCKET;
    }

    return state.threadsByWorkspace[activeWorkspaceId] ?? EMPTY_THREAD_BUCKET;
  });

  const activeThreadId = useChatStore((state) => {
    if (!activeWorkspaceId) return null;
    return state.activeThreadIdByWorkspace[activeWorkspaceId] ?? null;
  });

  const {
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
  } = useCodexChat();

  const [input, setInput] = useState('');
  const [bootError, setBootError] = useState<string | null>(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const previousThreadKeyRef = useRef<string | null>(null);

  const activeWorkspace = useMemo(
    () => workspaces.find((workspace) => workspace.id === activeWorkspaceId) ?? null,
    [activeWorkspaceId, workspaces],
  );

  useEffect(() => {
    void loadWorkspaces().catch((error) => {
      setBootError(getErrorMessage(error));
    });
  }, [loadWorkspaces]);

  useEffect(() => {
    if (!activeWorkspaceId) return;
    void loadThreads(activeWorkspaceId);
  }, [activeWorkspaceId, loadThreads]);

  const updateScrollIndicators = useCallback((container: HTMLDivElement) => {
    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    nearBottomRef.current = distanceFromBottom <= NEAR_BOTTOM_THRESHOLD;
    setShowScrollToBottom(distanceFromBottom > SHOW_SCROLL_TO_BOTTOM_THRESHOLD);
  }, []);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;

    const updateNearBottom = () => updateScrollIndicators(container);

    updateNearBottom();
    container.addEventListener('scroll', updateNearBottom);
    return () => container.removeEventListener('scroll', updateNearBottom);
  }, [updateScrollIndicators]);

  useLayoutEffect(() => {
    const target = bottomRef.current?.parentElement;
    if (!target) return;

    const observer = new ResizeObserver(() => {
      const container = scrollRef.current;
      if (container) {
        updateScrollIndicators(container);
      }
      if (nearBottomRef.current) {
        bottomRef.current?.scrollIntoView({ block: 'end', behavior: 'auto' });
      }
    });

    observer.observe(target);
    return () => observer.disconnect();
  }, [updateScrollIndicators]);

  useEffect(() => {
    const threadKey =
      activeWorkspaceId && activeThreadId ? `${activeWorkspaceId}:${activeThreadId}` : null;

    if (threadKey !== previousThreadKeyRef.current) {
      nearBottomRef.current = true;
      setShowScrollToBottom(false);
      previousThreadKeyRef.current = threadKey;
      requestAnimationFrame(() => {
        bottomRef.current?.scrollIntoView({ block: 'end', behavior: 'auto' });
      });
    }
  }, [activeWorkspaceId, activeThreadId]);

  useEffect(() => {
    if (!isStreaming) return;
    if (!nearBottomRef.current) return;
    requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ block: 'end', behavior: 'auto' });
    });
  }, [messages, isStreaming]);

  const resizeComposer = useCallback((textarea: HTMLTextAreaElement | null) => {
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 220)}px`;
    textarea.style.overflowY = textarea.scrollHeight > 220 ? 'auto' : 'hidden';
  }, []);

  const handleSend = useCallback(async () => {
    const prompt = input.trim();
    if (!prompt || !activeWorkspaceId || isStreaming) return;

    setInput('');
    resizeComposer(textareaRef.current);
    nearBottomRef.current = true;
    bottomRef.current?.scrollIntoView({ block: 'end', behavior: 'auto' });

    await sendMessage(prompt);
    textareaRef.current?.focus();
  }, [activeWorkspaceId, input, isStreaming, resizeComposer, sendMessage]);

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void handleSend();
    }
  };

  const handleImportWorkspace = useCallback(() => {
    void importWorkspace()
      .then((workspace) => {
        if (!workspace) return;
        void loadThreads(workspace.id);
      })
      .catch((error) => {
        setBootError(getErrorMessage(error));
      });
  }, [importWorkspace, loadThreads]);

  const handleSelectWorkspace = useCallback(
    (workspaceId: string) => {
      setActiveWorkspace(workspaceId);
    },
    [setActiveWorkspace],
  );

  const isEmptyState = messages.length === 0 && !isStreaming;

  return (
    <div className="chat-shell">
      <AppSidebar
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        onSelectWorkspace={handleSelectWorkspace}
        onImportWorkspace={handleImportWorkspace}
        threads={threadBucket.data}
        threadsLoading={threadBucket.loading}
        threadsError={threadBucket.error}
        activeThreadId={activeThreadId}
        activeThreadIsDraft={isDraftThreadId(activeThreadId)}
        onSelectThread={(threadId) => {
          void selectThread(threadId);
        }}
        onNewThread={() => {
          void newThread();
        }}
        onLoadMoreThreads={() => {
          if (!activeWorkspaceId) return;
          void loadMoreThreads(activeWorkspaceId);
        }}
        hasMoreThreads={Boolean(threadBucket.nextCursor)}
      />

      <main className="chat-main">
        <header className="chat-header">
          <div>
            <h1>{activeWorkspace ? activeWorkspace.name : 'Select a project'}</h1>
            <p>{activeWorkspace ? activeWorkspace.path : 'Import a project from the sidebar to begin.'}</p>
          </div>
        </header>

        <div ref={scrollRef} className="chat-scroll">
          {!initialized ? (
            <div className="chat-placeholder">
              <p>Loading projects...</p>
            </div>
          ) : !activeWorkspace ? (
            <div className="chat-placeholder">
              <p>Import your first project to start chatting with Codex.</p>
              <button type="button" className="action-btn" onClick={handleImportWorkspace}>
                Import project
              </button>
            </div>
          ) : isThreadLoading && messages.length === 0 ? (
            <div className="chat-placeholder">
              <p>Loading thread...</p>
            </div>
          ) : isEmptyState ? (
            <div className="chat-placeholder">
              <p>Ask Codex to plan, debug, review, or implement directly in this project.</p>
            </div>
          ) : (
            <div className="message-column">
              {activities.length > 0 ? (
                <div className="activity-feed">
                  <p className="activity-title">Harness activity</p>
                  <div className="activity-list">
                    {activities.slice(-12).map((activity) => (
                      <div key={activity.id} className="activity-item">
                        <span className="activity-method">{activity.method}</span>
                        <span className="activity-message">{activity.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {messages.map((message, index) => {
                const isStreamingAssistant =
                  isStreaming && message.role === 'assistant' && index === messages.length - 1;

                return (
                  <div key={message.id} className={`message-row ${message.role === 'user' ? 'user' : 'assistant'}`}>
                    <div className="message-bubble">
                      {message.role === 'assistant' ? (
                        message.text || isStreamingAssistant ? (
                          <>
                            {message.text ? <MarkdownMessage content={message.text} /> : null}
                            {isStreamingAssistant && !message.text ? <span className="typing-indicator">Thinking...</span> : null}
                          </>
                        ) : null
                      ) : (
                        <p className="message-text">{message.text}</p>
                      )}
                    </div>
                  </div>
                );
              })}

              {threadError ? (
                <div className="chat-error">
                  <p>{threadError}</p>
                  <button
                    type="button"
                    className="action-btn"
                    onClick={() => {
                      void retry();
                    }}
                  >
                    Retry
                  </button>
                </div>
              ) : null}

              <div ref={bottomRef} />
            </div>
          )}

          {showScrollToBottom ? (
            <button
              type="button"
              className="scroll-bottom-btn"
              onClick={() => {
                nearBottomRef.current = true;
                setShowScrollToBottom(false);
                bottomRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
              }}
            >
              Jump to latest
            </button>
          ) : null}
        </div>

        <footer className="composer-shell">
          <div className="composer-card">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(event) => {
                setInput(event.target.value);
                resizeComposer(event.target);
              }}
              onKeyDown={handleInputKeyDown}
              rows={1}
              className="composer-input"
              placeholder={activeWorkspace ? 'Send a message to Codex...' : 'Import a project first'}
              disabled={!activeWorkspace}
            />

            <div className="composer-actions">
              {isStreaming ? (
                <button
                  type="button"
                  className="action-btn action-btn-danger"
                  onClick={() => {
                    void stop();
                  }}
                >
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  className="action-btn"
                  onClick={() => {
                    void handleSend();
                  }}
                  disabled={!activeWorkspace || !input.trim()}
                >
                  Send
                </button>
              )}
            </div>
          </div>

          {bootError ? <p className="boot-error">{bootError}</p> : null}
        </footer>
      </main>
    </div>
  );
};

export default Chat;
