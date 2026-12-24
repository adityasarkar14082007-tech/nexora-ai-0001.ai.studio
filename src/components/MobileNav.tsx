import { Folder, History, LayoutGrid, MessageSquare } from 'lucide-react';

export type PrimaryArea = 'chat' | 'workspace' | 'toolbox' | 'history';

interface MobileNavProps {
  activeArea: PrimaryArea;
  onSelectArea: (area: PrimaryArea) => void;
}

const ITEMS: Array<{
  id: PrimaryArea;
  label: string;
  icon: typeof MessageSquare;
}> = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'workspace', label: 'Workspace', icon: Folder },
  { id: 'toolbox', label: 'Toolbox', icon: LayoutGrid },
  { id: 'history', label: 'History', icon: History },
];

export function MobileNav({ activeArea, onSelectArea }: MobileNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-line bg-elevated/95 backdrop-blur-md md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="grid h-[56px] grid-cols-4 items-center">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeArea === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectArea(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active ? 'text-accent' : 'text-ink-subtle hover:text-ink'
              }`}
            >
              <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.2 : 1.75} />
              <span className="leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
