import type { ReactNode } from 'react';
import { SearchIcon } from 'lucide-react';
import { Input } from '@/components/ui/input';

interface TopBarProps {
  title: string;
  subtitle?: string;
  searchValue?: string;
  searchPlaceholder?: string;
  onSearchChange?: (value: string) => void;
  actions?: ReactNode;
}

export const TopBar = ({
  title,
  subtitle,
  searchValue,
  searchPlaceholder = 'Search',
  onSearchChange,
  actions,
}: TopBarProps) => {
  return (
    <header className="border-b bg-background/80 px-6 py-4 backdrop-blur">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
        </div>

        <div className="flex w-full items-center gap-3 md:w-auto">
          {onSearchChange ? (
            <div className="relative w-full md:w-80">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchValue ?? ''}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder={searchPlaceholder}
                className="pl-8"
              />
            </div>
          ) : null}

          {actions}
        </div>
      </div>
    </header>
  );
};
