import type { ThreadSummary, WorkspaceRef } from '../../shared/ipcSchemas';
import { Folder, FolderOpen, MessageSquare, Plus, Upload } from 'lucide-react';

type ThreadBucketLike = {
  data: ThreadSummary[];
  nextCursor: string | null;
  loading: boolean;
  loaded: boolean;
  error: string | null;
};

interface AppSidebarProps {
  workspaces: WorkspaceRef[];
  activeWorkspaceId: string | null;
  activeThreadIdByWorkspace: Record<string, string | null>;
  threadsByWorkspace: Record<string, ThreadBucketLike | undefined>;
  onSelectWorkspace: (workspaceId: string) => void;
  onImportWorkspace: () => void;
  onSelectThread: (workspaceId: string, threadId: string) => void;
  onNewThread: (workspaceId: string) => void;
  onLoadMoreThreads: (workspaceId: string) => void;
}

const EMPTY_BUCKET: ThreadBucketLike = {
  data: [],
  nextCursor: null,
  loading: false,
  loaded: false,
  error: null,
};

const isDraftThreadId = (threadId: string | null | undefined): boolean => {
  return Boolean(threadId && threadId.startsWith('draft:'));
};

const formatRelativeTime = (unixSeconds: number): string => {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const diff = Math.max(0, nowSeconds - unixSeconds);

  if (diff < 60) return 'now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86_400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 604_800) return `${Math.floor(diff / 86_400)}d`;
  return `${Math.floor(diff / 604_800)}w`;
};

export const AppSidebar = ({
  workspaces,
  activeWorkspaceId,
  activeThreadIdByWorkspace,
  threadsByWorkspace,
  onSelectWorkspace,
  onImportWorkspace,
  onSelectThread,
  onNewThread,
  onLoadMoreThreads,
}: AppSidebarProps) => {
  return (
    <aside className="app-sidebar">
      <div className="sidebar-head">
        <div className="brand-block">
          <div className="brand-icon">CH</div>
          <div>
            <p className="brand-title">Code Helm</p>
            <p className="brand-subtitle">Codex app-server</p>
          </div>
        </div>

        <button type="button" className="sidebar-btn sidebar-btn-primary" onClick={onImportWorkspace}>
          <Upload size={14} />
          <span>Import Project</span>
        </button>
      </div>

      <div className="sidebar-section sidebar-projects">
        <div className="sidebar-row">
          <p className="sidebar-kicker">Threads</p>
        </div>

        {workspaces.length === 0 ? (
          <p className="sidebar-empty">No imported projects.</p>
        ) : (
          <div className="sidebar-list">
            {workspaces.map((workspace) => {
              const bucket = threadsByWorkspace[workspace.id] ?? EMPTY_BUCKET;
              const activeThreadId = activeThreadIdByWorkspace[workspace.id] ?? null;
              const hasDraftThread = isDraftThreadId(activeThreadId);
              const isActiveProject = workspace.id === activeWorkspaceId;

              return (
                <div
                  key={workspace.id}
                  className={`workspace-group ${isActiveProject ? 'active' : ''}`}
                >
                  <div className="workspace-row">
                    <button
                      type="button"
                      className={`workspace-toggle ${isActiveProject ? 'active' : ''}`}
                      onClick={() => onSelectWorkspace(workspace.id)}
                    >
                      {isActiveProject ? <FolderOpen size={15} /> : <Folder size={15} />}
                      <span className="workspace-name">{workspace.name}</span>
                    </button>
                    <button
                      type="button"
                      className="sidebar-btn sidebar-btn-icon"
                      onClick={() => onNewThread(workspace.id)}
                      title="New thread"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  <p className="workspace-path">{workspace.path}</p>

                  <div className="thread-list">
                    {hasDraftThread ? (
                      <button
                        type="button"
                        className="thread-row active"
                        onClick={() => onNewThread(workspace.id)}
                      >
                        <span className="thread-main">
                          <MessageSquare size={13} />
                          <span className="thread-title">New thread</span>
                        </span>
                        <span className="thread-time">draft</span>
                      </button>
                    ) : null}

                    {bucket.data.map((thread) => (
                      <button
                        key={thread.id}
                        type="button"
                        className={`thread-row ${thread.id === activeThreadId ? 'active' : ''}`}
                        onClick={() => onSelectThread(workspace.id, thread.id)}
                      >
                        <span className="thread-main">
                          <MessageSquare size={13} />
                          <span className="thread-title">{thread.preview || 'New thread'}</span>
                        </span>
                        <span className="thread-time">{formatRelativeTime(thread.updatedAt)}</span>
                      </button>
                    ))}

                    {bucket.loading ? <p className="sidebar-empty">Loading threads...</p> : null}
                    {!bucket.loading && bucket.loaded && bucket.data.length === 0 && !hasDraftThread ? (
                      <p className="sidebar-empty">No threads yet.</p>
                    ) : null}
                    {bucket.error ? <p className="sidebar-error">{bucket.error}</p> : null}

                    {bucket.nextCursor ? (
                      <button
                        type="button"
                        className="sidebar-btn sidebar-btn-muted sidebar-btn-block"
                        onClick={() => onLoadMoreThreads(workspace.id)}
                      >
                        Load more
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};
