import type { ThreadSummary, WorkspaceRef } from '../../shared/ipcSchemas';

interface AppSidebarProps {
  workspaces: WorkspaceRef[];
  activeWorkspaceId: string | null;
  onSelectWorkspace: (workspaceId: string) => void;
  onImportWorkspace: () => void;
  threads: ThreadSummary[];
  threadsLoading: boolean;
  threadsError: string | null;
  activeThreadId: string | null;
  activeThreadIsDraft: boolean;
  onSelectThread: (threadId: string) => void;
  onNewThread: () => void;
  onLoadMoreThreads: () => void;
  hasMoreThreads: boolean;
}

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
  onSelectWorkspace,
  onImportWorkspace,
  threads,
  threadsLoading,
  threadsError,
  activeThreadId,
  activeThreadIsDraft,
  onSelectThread,
  onNewThread,
  onLoadMoreThreads,
  hasMoreThreads,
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
          Import Project
        </button>
      </div>

      <div className="sidebar-section">
        <p className="sidebar-kicker">Projects</p>

        {workspaces.length === 0 ? (
          <p className="sidebar-empty">No imported projects.</p>
        ) : (
          <div className="sidebar-list">
            {workspaces.map((workspace) => (
              <button
                key={workspace.id}
                type="button"
                className={`sidebar-item ${workspace.id === activeWorkspaceId ? 'active' : ''}`}
                onClick={() => onSelectWorkspace(workspace.id)}
              >
                <span className="sidebar-item-title">{workspace.name}</span>
                <span className="sidebar-item-subtitle">{workspace.path}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="sidebar-section sidebar-threads">
        <div className="sidebar-row">
          <p className="sidebar-kicker">Threads</p>
          <button type="button" className="sidebar-btn sidebar-btn-muted" onClick={onNewThread}>
            New
          </button>
        </div>

        {activeWorkspaceId ? (
          <>
            {activeThreadIsDraft ? (
              <button type="button" className="sidebar-thread active" onClick={onNewThread}>
                <span className="thread-title">New thread</span>
                <span className="thread-time">draft</span>
              </button>
            ) : null}

            {threads.map((thread) => (
              <button
                key={thread.id}
                type="button"
                className={`sidebar-thread ${thread.id === activeThreadId ? 'active' : ''}`}
                onClick={() => onSelectThread(thread.id)}
              >
                <span className="thread-title">{thread.preview || 'New thread'}</span>
                <span className="thread-time">{formatRelativeTime(thread.updatedAt)}</span>
              </button>
            ))}

            {threadsLoading ? <p className="sidebar-empty">Loading threads...</p> : null}
            {!threadsLoading && threads.length === 0 && !activeThreadIsDraft ? (
              <p className="sidebar-empty">No threads yet.</p>
            ) : null}
            {threadsError ? <p className="sidebar-error">{threadsError}</p> : null}

            {hasMoreThreads ? (
              <button type="button" className="sidebar-btn sidebar-btn-muted" onClick={onLoadMoreThreads}>
                Load more
              </button>
            ) : null}
          </>
        ) : (
          <p className="sidebar-empty">Select a project to view threads.</p>
        )}
      </div>
    </aside>
  );
};
