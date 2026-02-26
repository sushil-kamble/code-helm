import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { NoteEditor } from '@/components/NoteEditor';
import { NoteList } from '@/components/NoteList';
import { TopBar } from '@/components/TopBar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useWorkspaceStore } from '@/state/workspaceStore';
import { useNoteStore } from '@/state/noteStore';
import { getErrorMessage } from '@/state/helpers';

const Workspace = () => {
  const { workspaceId } = useParams<{ workspaceId: string }>();

  const workspaces = useWorkspaceStore((state) => state.workspaces);

  const notesByWorkspace = useNoteStore((state) => state.notesByWorkspace);
  const selectedByWorkspace = useNoteStore((state) => state.selectedNoteIdByWorkspace);
  const draftsByWorkspace = useNoteStore((state) => state.draftsByWorkspace);
  const searchByWorkspace = useNoteStore((state) => state.searchByWorkspace);

  const refreshNotes = useNoteStore((state) => state.refreshNotes);
  const setSearchQuery = useNoteStore((state) => state.setSearchQuery);
  const selectNote = useNoteStore((state) => state.selectNote);
  const createNote = useNoteStore((state) => state.createNote);
  const saveSelectedNote = useNoteStore((state) => state.saveSelectedNote);
  const updateDraft = useNoteStore((state) => state.updateDraft);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const workspace = useMemo(
    () => workspaces.find((item) => item.id === workspaceId),
    [workspaceId, workspaces],
  );

  const notes = workspaceId ? notesByWorkspace[workspaceId] ?? [] : [];
  const selectedNoteId = workspaceId ? selectedByWorkspace[workspaceId] ?? null : null;
  const selectedNote = notes.find((note) => note.id === selectedNoteId) ?? null;
  const draft = workspaceId && selectedNoteId
    ? draftsByWorkspace[workspaceId]?.[selectedNoteId] ?? ''
    : '';
  const searchQuery = workspaceId ? searchByWorkspace[workspaceId] ?? '' : '';

  useEffect(() => {
    if (!workspaceId) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setLoading(true);
      void refreshNotes(workspaceId)
        .catch((error) => {
          toast.error(getErrorMessage(error));
        })
        .finally(() => {
          setLoading(false);
        });
    }, 180);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [workspaceId, searchQuery, refreshNotes]);

  if (!workspaceId || !workspace) {
    return (
      <div className="flex h-full flex-col">
        <TopBar title="Workspace not found" subtitle="Pick a workspace from the sidebar." />
        <main className="p-6">
          <Card>
            <CardHeader>
              <CardTitle>Missing workspace</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Add or select a workspace to continue.
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  const handleSelectNote = async (noteId: string): Promise<void> => {
    try {
      await selectNote(workspaceId, noteId);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleCreateNote = async (filename: string): Promise<void> => {
    try {
      await createNote(workspaceId, filename);
      toast.success('Note created');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleSave = async (): Promise<void> => {
    try {
      setSaving(true);
      await saveSelectedNote(workspaceId);
      toast.success('Note saved');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <TopBar
        title={workspace.name}
        subtitle={workspace.path}
        searchValue={searchQuery}
        searchPlaceholder="Search filename or note content"
        onSearchChange={(value) => setSearchQuery(workspaceId, value)}
      />

      <main className="grid flex-1 min-h-0 gap-4 p-4 md:grid-cols-[320px_1fr]">
        <NoteList
          notes={notes}
          selectedNoteId={selectedNoteId}
          onSelect={(noteId) => void handleSelectNote(noteId)}
          onCreate={handleCreateNote}
          isLoading={loading}
        />

        <NoteEditor
          filename={selectedNote?.filename ?? null}
          content={draft}
          onChange={(content) => {
            if (!selectedNoteId) {
              return;
            }
            updateDraft(workspaceId, selectedNoteId, content);
          }}
          onSave={handleSave}
          disabled={saving || !selectedNoteId}
        />
      </main>
    </div>
  );
};

export default Workspace;
