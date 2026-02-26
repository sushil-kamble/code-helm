import { FolderPlusIcon, NotebookPenIcon, SettingsIcon } from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Sidebar as UISidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { useWorkspaceStore } from '@/state/workspaceStore';
import { getErrorMessage } from '@/state/helpers';
import { cn } from '@/lib/utils';

export const AppSidebar = () => {
  const navigate = useNavigate();
  const workspaces = useWorkspaceStore((state) => state.workspaces);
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
    <UISidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <div className="rounded-lg bg-sidebar-primary/10 p-2 text-sidebar-foreground">
          <div className="flex items-center gap-2">
            <NotebookPenIcon className="size-5" />
            <div>
              <p className="text-sm font-semibold">Workspace Scratchpad</p>
              <p className="text-xs text-muted-foreground">Electron demo</p>
            </div>
          </div>
        </div>
        <Button size="sm" className="w-full justify-start" onClick={() => void handleAddWorkspace()}>
          <FolderPlusIcon className="size-4" />
          Add Workspace
        </Button>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspaces</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {workspaces.map((workspace) => (
                <SidebarMenuItem key={workspace.id}>
                  <SidebarMenuButton asChild tooltip={workspace.name}>
                    <NavLink
                      to={`/workspace/${workspace.id}`}
                      className={({ isActive }) =>
                        cn(
                          'w-full',
                          isActive ? 'bg-sidebar-accent text-sidebar-accent-foreground' : '',
                        )
                      }
                    >
                      <NotebookPenIcon className="size-4" />
                      <span>{workspace.name}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}

              {workspaces.length === 0 ? (
                <p className="px-2 py-1 text-xs text-muted-foreground">No workspace selected</p>
              ) : null}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Settings">
              <NavLink to="/settings">
                <SettingsIcon className="size-4" />
                <span>Settings</span>
              </NavLink>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </UISidebar>
  );
};
