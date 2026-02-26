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
import { getErrorMessage, useAppStore } from '@/state/useAppStore';

const App = () => {
  const initialized = useAppStore((state) => state.initialized);
  const settings = useAppStore((state) => state.settings);
  const bootstrap = useAppStore((state) => state.bootstrap);

  useEffect(() => {
    void bootstrap().catch((error) => {
      toast.error(getErrorMessage(error));
    });
  }, [bootstrap]);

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
