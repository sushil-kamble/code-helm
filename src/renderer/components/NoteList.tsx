import { useMemo, useState } from 'react';
import { z } from 'zod';
import { FileIcon, FilePlus2Icon } from 'lucide-react';
import type { NoteSummary } from '../../../shared/ipcSchemas';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

const filenameSchema = z
  .string()
  .trim()
  .min(1, 'Filename is required')
  .max(120, 'Filename is too long')
  .regex(/^[a-zA-Z0-9 _.-]+$/, 'Only letters, numbers, spaces, _, -, and . are allowed');

interface NoteListProps {
  notes: NoteSummary[];
  selectedNoteId: string | null;
  isLoading: boolean;
  onSelect: (noteId: string) => void;
  onCreate: (filename: string) => Promise<void>;
}

const formatUpdatedAt = (value: string): string => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'Unknown';
  }

  return date.toLocaleString();
};

export const NoteList = ({
  notes,
  selectedNoteId,
  isLoading,
  onSelect,
  onCreate,
}: NoteListProps) => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [filename, setFilename] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const noteCountText = useMemo(() => `${notes.length} note${notes.length === 1 ? '' : 's'}`, [notes]);

  const handleCreate = async (): Promise<void> => {
    const parsed = filenameSchema.safeParse(filename);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid filename');
      return;
    }

    setCreating(true);
    setError(null);

    try {
      await onCreate(parsed.data);
      setFilename('');
      setDialogOpen(false);
    } finally {
      setCreating(false);
    }
  };

  return (
    <Card className="h-full min-h-0">
      <CardHeader className="border-b pb-4">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm">Notes</CardTitle>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline">
                <FilePlus2Icon className="size-4" />
                New
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create note</DialogTitle>
                <DialogDescription>
                  Choose a file name. `.md` will be added automatically if missing.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2">
                <Input
                  value={filename}
                  onChange={(event) => {
                    setFilename(event.target.value);
                    setError(null);
                  }}
                  placeholder="meeting-notes"
                />
                {error ? <p className="text-xs text-destructive">{error}</p> : null}
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={() => void handleCreate()} disabled={creating}>
                  {creating ? 'Creating...' : 'Create'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
        <p className="text-xs text-muted-foreground">{noteCountText}</p>
      </CardHeader>

      <CardContent className="min-h-0 overflow-y-auto p-2">
        {isLoading ? <p className="px-2 py-4 text-xs text-muted-foreground">Loading notes...</p> : null}

        {!isLoading && notes.length === 0 ? (
          <p className="px-2 py-4 text-xs text-muted-foreground">No markdown notes found.</p>
        ) : null}

        <div className="space-y-1">
          {notes.map((note) => (
            <button
              key={note.id}
              type="button"
              onClick={() => onSelect(note.id)}
              className={`w-full rounded-md border p-2 text-left transition hover:bg-muted ${
                note.id === selectedNoteId
                  ? 'border-primary/40 bg-primary/5'
                  : 'border-transparent'
              }`}
            >
              <p className="flex items-center gap-2 text-sm font-medium">
                <FileIcon className="size-4" />
                <span className="truncate">{note.filename}</span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{formatUpdatedAt(note.updatedAt)}</p>
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};
