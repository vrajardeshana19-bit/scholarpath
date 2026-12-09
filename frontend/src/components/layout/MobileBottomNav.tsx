import React from 'react';
import { NavLink } from 'react-router-dom';
import { cn } from '../../utils/cn';
import { 
  Home, 
  Compass, 
  Sparkles, 
  Calendar, 
  FileText 
} from 'lucide-react';

export const MobileBottomNav: React.FC = () => {
  const items = [
    { label: 'Dashboard', href: '/home', icon: Home },
    { label: 'Explore', href: '/explore', icon: Compass },
    { label: 'AI Plan', href: '/plan', icon: Calendar },
    { label: 'Passport', href: '/passport', icon: FileText },
    { label: 'Quick Check', href: '/quick-check', icon: Sparkles, isHighlight: true },
  ];

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-paper/95 backdrop-blur-md border-t border-line shadow-lg pb-[env(safe-area-inset-bottom)]"
      aria-label="Mobile Navigation"
    >
      <div className="grid grid-cols-5 h-16 max-w-md mx-auto px-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.href}
              to={item.href}
              className={({ isActive }) =>
                cn(
                  'relative flex flex-col items-center justify-center min-h-[44px] py-1 text-[10px] font-medium transition-colors rounded-md',
                  'focus-visible:outline-2 focus-visible:outline-ink',
                  isActive
                    ? 'text-ink font-bold'
                    : item.isHighlight
                      ? 'text-gold-hover font-semibold'
                      : 'text-muted hover:text-ink'
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 left-3 right-3 h-0.5 rounded-full bg-ink"
                    />
                  )}
                  <div
                    className={cn(
                      'p-1.5 rounded-md transition-colors',
                      isActive && 'bg-paper-muted',
                      item.isHighlight && !isActive && 'bg-gold-surface border border-gold/40'
                    )}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </div>
                  <span className="truncate max-w-full px-0.5">{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};
