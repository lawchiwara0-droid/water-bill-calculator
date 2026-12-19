import { Calculator, ClipboardList, Droplets, Settings } from 'lucide-react';
import { AppView } from '../types';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onOpenReference: () => void;
  testLogCount: number;
}

const NAV_ITEMS: { id: AppView; label: string; mobileLabel: string }[] = [
  { id: 'calculator', label: 'Calculator', mobileLabel: 'Estimate' },
  { id: 'raw-water', label: 'Raw Water', mobileLabel: 'Raw Water' },
  { id: 'test-log', label: 'Test Log', mobileLabel: 'Test Log' },
  { id: 'admin', label: 'Admin', mobileLabel: 'Admin' },
];

export function Header({ activeView, onNavigate, onOpenReference, testLogCount }: HeaderProps) {
  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-line">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-13 md:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('calculator')}
            className="text-base sm:text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0 cursor-pointer"
          >
            ZINWA Water Bill Assistant
          </button>

          {/* Zone 2: Clean single-line text navigation links (desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                    isActive
                      ? 'text-brand border-brand font-semibold'
                      : 'text-ink-muted border-transparent hover:text-ink hover:border-line-strong'
                  }`}
                >
                  {item.label}
                  {item.id === 'test-log' && testLogCount > 0 ? ` (${testLogCount})` : ''}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onOpenReference}
              className="px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-brand hover:bg-brand-hover rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Tariff Rates
            </button>
          </div>
        </div>
      </header>

      {/* Mobile bottom tab bar (thumb-zone navigation, compact 56px height) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-sm border-t border-line safe-pb"
      >
        <div className="grid grid-cols-4 h-14">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            const Icon =
              item.id === 'calculator'
                ? Calculator
                : item.id === 'raw-water'
                  ? Droplets
                  : item.id === 'test-log'
                    ? ClipboardList
                    : Settings;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors cursor-pointer ${
                  isActive ? 'text-brand font-semibold' : 'text-ink-muted'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.25 : 1.75} />
                <span className="text-[11px] leading-tight whitespace-nowrap">
                  {item.mobileLabel}
                  {item.id === 'test-log' && testLogCount > 0 ? ` (${testLogCount})` : ''}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
