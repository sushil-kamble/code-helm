import { SaveIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';

interface NoteEditorProps {
  filename: string | null;
  content: string;
  disabled?: boolean;
  onChange: (content: string) => void;
  onSave: () => Promise<void>;
}

export const NoteEditor = ({
  filename,
  content,
  disabled,
  onChange,
  onSave,
}: NoteEditorProps) => {
  if (!filename) {
    return (
      <Card className="h-full">
        <CardHeader>
          <CardTitle>No note selected</CardTitle>
          <CardDescription>Select a note from the left, or create a new one.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card className="h-full min-h-0">
      <CardHeader className="border-b pb-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">{filename}</CardTitle>
            <CardDescription>Markdown editor</CardDescription>
          </div>
          <Button onClick={() => void onSave()} disabled={disabled}>
            <SaveIcon className="size-4" />
            Save
          </Button>
        </div>
      </CardHeader>
      <CardContent className="h-full min-h-0 p-4">
        <Textarea
          value={content}
          onChange={(event) => onChange(event.target.value)}
          className="h-full min-h-[420px] resize-none font-mono text-sm"
          placeholder="Write markdown here..."
        />
      </CardContent>
    </Card>
  );
};
