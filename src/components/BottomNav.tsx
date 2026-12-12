import { Atom, Bookmark, ClipboardList, SlidersHorizontal } from 'lucide-react';

export type AppTab = 'solve' | 'tests' | 'saved' | 'library';

export interface BottomNavProps {
  activeTab: AppTab;
  savedBadgeCount: number;
  onSelectTab: (tab: AppTab) => void;
}

export function BottomNav({
  activeTab,
  savedBadgeCount,
  onSelectTab,
}: BottomNavProps) {
  const items: Array<{
    id: AppTab;
    label: string;
    icon: typeof Atom;
    badge?: number;
  }> = [
    { id: 'solve', label: 'Solve', icon: Atom },
    { id: 'tests', label: 'Tests', icon: ClipboardList },
    {
      id: 'saved',
      label: 'Saved',
      icon: Bookmark,
      badge: savedBadgeCount > 0 ? savedBadgeCount : undefined,
    },
    { id: 'library', label: 'Library', icon: SlidersHorizontal },
  ];

  return (
    <nav className="bottom-nav" aria-label="Primary navigation">
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            className={`bottom-nav-item ${isActive ? 'active' : ''}`}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelectTab(item.id)}
          >
            <Icon size={21} strokeWidth={isActive ? 2.1 : 1.75} />
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span className="nav-badge" aria-label={`${item.badge} saved items`}>
                {item.badge > 99 ? '99+' : item.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
