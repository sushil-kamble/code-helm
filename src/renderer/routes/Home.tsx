import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { FolderPlusIcon } from 'lucide-react';
import { TopBar } from '@/components/TopBar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useWorkspaceStore } from '@/state/workspaceStore';
import { getErrorMessage } from '@/state/helpers';

const Home = () => {
  const navigate = useNavigate();
  const addWorkspace = useWorkspaceStore((state) => state.addWorkspace);

  const handleAddWorkspace = async (): Promise<void> => {
    try {
      const workspace = await addWorkspace();
      if (workspace) {
        navigate(`/workspace/${workspace.id}`);
      }
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return (
    <div className="flex h-full flex-col">
      <TopBar title="Welcome" subtitle="Select a folder to start managing markdown scratchpad notes." />
      <main className="flex flex-1 items-center justify-center p-6">
        <Card className="w-full max-w-xl">
          <CardHeader>
            <CardTitle>Workspace Scratchpad</CardTitle>
            <CardDescription>
              Add a local folder as a workspace. Notes are plain `.md` files stored directly in that folder.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => void handleAddWorkspace()}>
              <FolderPlusIcon className="size-4" />
              Add Workspace
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default Home;
