import { LogOut, Plus, ShieldCheck } from 'lucide-react';
import type { RoleView } from '../types.ts';

interface TopBarProps {
  brandName: string;
  activeView: RoleView;
  isUserAuthenticated: boolean;
  isManagerAuthenticated: boolean;
  isLandlordView?: boolean;
  isLicenseOperational?: boolean;
  onOpenNewOrder: () => void;
  onLogoutManager: () => void;
}

export function TopBar({
  brandName,
  activeView,
  isUserAuthenticated,
  isManagerAuthenticated,
  isLandlordView = false,
  isLicenseOperational = true,
  onOpenNewOrder,
  onLogoutManager,
}: TopBarProps) {
  const displayBrand = brandName.trim() || 'Remittance Business';

  return (
    <header className="sticky top-0 z-30 bg-[var(--app-surface)]/95 backdrop-blur-md border-b border-[var(--app-border)]">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-[var(--app-radius-control)] bg-[var(--app-accent-soft)] text-[var(--app-accent-ink)] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          </div>
          <span className="font-display text-base sm:text-lg font-bold tracking-tight text-[#1E1B2E] truncate">
            {displayBrand}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isLandlordView ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] px-3 py-1.5 rounded-[var(--app-radius-control)] whitespace-nowrap">
              Control de Licencia
            </span>
          ) : activeView === 'user' ? (
            isUserAuthenticated ? (
              <button
                type="button"
                disabled={!isLicenseOperational}
                onClick={onOpenNewOrder}
                className="hidden sm:inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold text-[var(--app-accent-contrast)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] disabled:opacity-50 disabled:cursor-not-allowed rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Nueva Orden
              </button>
            ) : (
              <span className="text-xs font-medium text-[#6A637E] whitespace-nowrap">
                Portal de Usuario
              </span>
            )
          ) : isManagerAuthenticated ? (
            <button
              type="button"
              onClick={onLogoutManager}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-semibold text-[#4A445E] bg-[var(--app-surface-pill)] hover:bg-[var(--app-accent-soft)] rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Bloquear Manager
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] px-3 py-1.5 rounded-[var(--app-radius-control)] whitespace-nowrap">
              Acceso Manager
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
