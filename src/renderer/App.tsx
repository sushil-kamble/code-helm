import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { toast, Toaster } from 'sonner';
import { AppSidebar } from '@/components/Sidebar';
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useWorkspaceStore } from '@/state/workspaceStore';
import { useSettingsStore } from '@/state/settingsStore';
import { getErrorMessage } from '@/state/helpers';

const App = () => {
  const initialized = useWorkspaceStore((state) => state.initialized);
  const bootstrap = useWorkspaceStore((state) => state.bootstrap);
  const settings = useSettingsStore((state) => state.settings);
  const loadSettings = useSettingsStore((state) => state.loadSettings);

  useEffect(() => {
    void Promise.all([bootstrap(), loadSettings()]).catch((error) => {
      toast.error(getErrorMessage(error));
    });
  }, [bootstrap, loadSettings]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  return (
    <TooltipProvider>
      <SidebarProvider defaultOpen>
        <AppSidebar />
        <SidebarInset>
          <div className="absolute top-3 left-3 z-30">
            <SidebarTrigger />
          </div>
          {!initialized ? (
            <main className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">
              Loading workspace data...
            </main>
          ) : (
            <Outlet />
          )}
        </SidebarInset>
      </SidebarProvider>
      <Toaster richColors closeButton position="bottom-right" />
    </TooltipProvider>
  );
};

export default App;
