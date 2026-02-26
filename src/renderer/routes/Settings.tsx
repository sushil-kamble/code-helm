import { useState } from 'react';
import { toast } from 'sonner';
import { MoonIcon, SunIcon } from 'lucide-react';
import { TopBar } from '@/components/TopBar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useSettingsStore } from '@/state/settingsStore';
import { getErrorMessage } from '@/state/helpers';

const Settings = () => {
  const settings = useSettingsStore((state) => state.settings);
  const updateSettings = useSettingsStore((state) => state.updateSettings);
  const [saving, setSaving] = useState(false);

  const handleUpdate = async (payload: { openAtLogin?: boolean; theme?: 'light' | 'dark' }) => {
    try {
      setSaving(true);
      await updateSettings(payload);
      toast.success('Settings updated');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <TopBar title="Settings" subtitle="Local preferences stored with electron-store." />
      <main className="space-y-4 p-4 md:p-6">
        <Card>
          <CardHeader>
            <CardTitle>App</CardTitle>
            <CardDescription>Basic app behavior.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-md border p-3">
              <div>
                <p className="text-sm font-medium">Open at login</p>
                <p className="text-xs text-muted-foreground">
                  In development this can behave as a mock depending on OS support.
                </p>
              </div>
              <Switch
                checked={settings.openAtLogin}
                disabled={saving}
                onCheckedChange={(checked) => void handleUpdate({ openAtLogin: checked })}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Theme</CardTitle>
            <CardDescription>Choose between light and dark mode.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-2">
              <Button
                variant={settings.theme === 'light' ? 'default' : 'outline'}
                onClick={() => void handleUpdate({ theme: 'light' })}
                disabled={saving}
              >
                <SunIcon className="size-4" />
                Light
              </Button>
              <Button
                variant={settings.theme === 'dark' ? 'default' : 'outline'}
                onClick={() => void handleUpdate({ theme: 'dark' })}
                disabled={saving}
              >
                <MoonIcon className="size-4" />
                Dark
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default Settings;
