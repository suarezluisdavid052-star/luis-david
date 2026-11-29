import { useEffect } from 'react';
import { Bell, Check, CheckCheck, X } from 'lucide-react';
import type { UserNotification } from '../types.ts';
import { formatCup, formatDateTimeFull, formatUsd } from '../utils/formatters.ts';

interface UserNotificationsModalProps {
  isOpen: boolean;
  notifications: UserNotification[];
  onClose: () => void;
  onMarkAsRead: (notificationId: string) => void;
  onMarkAllAsRead: () => void;
}

export function UserNotificationsModal({
  isOpen,
  notifications,
  onClose,
  onMarkAsRead,
  onMarkAllAsRead,
}: UserNotificationsModalProps) {
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E1B2E]/50 backdrop-blur-xs sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notifications-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-t-3xl sm:rounded-[var(--app-radius-modal)] shadow-xl max-w-lg w-full p-5 sm:p-6 max-h-[88vh] flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-[#CFC4EA] rounded-full mx-auto sm:hidden shrink-0" />

        <div className="flex items-start justify-between gap-3 border-b border-[var(--app-border-subtle)] pb-3.5 shrink-0">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] px-2 py-0.5 rounded-md mb-1">
              <Bell className="w-3 h-3" aria-hidden="true" />
              Avisos del Manager
            </div>
            <h2
              id="notifications-modal-title"
              className="font-display text-lg font-bold text-[#1E1B2E]"
            >
              Notificaciones ({notifications.length})
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar notificaciones"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6A637E] hover:text-[#1E1B2E] rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {unreadCount > 0 && (
          <div className="flex items-center justify-between gap-2 bg-[#F4F1FA] border border-[#E3DCF0] rounded-xl px-3.5 py-2.5 shrink-0">
            <span className="text-xs font-medium text-[#4A3B75]">
              Tienes {unreadCount}{' '}
              {unreadCount === 1 ? 'notificación nueva' : 'notificaciones nuevas'}
            </span>
            <button
              type="button"
              onClick={onMarkAllAsRead}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-[var(--app-accent-contrast)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] rounded-lg transition-colors cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Marcar todas como leídas
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-3 pr-0.5">
          {notifications.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <p className="text-sm font-semibold text-[#1E1B2E]">
                No tienes notificaciones aún
              </p>
              <p className="text-xs text-[#6A637E]">
                Cuando el Manager abone, añada o descuente saldo de tu deuda verás el aviso aquí.
              </p>
            </div>
          ) : (
            notifications.map((notif) => (
              <div
                key={notif.id}
                className={`rounded-2xl p-4 border transition-colors space-y-2.5 ${
                  notif.read
                    ? 'bg-[#F4F1FA]/70 border-[#E3DCF0]'
                    : 'bg-[#FDFBF5] border-[#C9BCE8] shadow-[0_1px_6px_rgba(91,75,138,0.08)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#1E1B2E]">
                        {notif.title}
                      </span>
                      {!notif.read && (
                        <span className="text-[10px] font-semibold text-[#4A3B75] bg-[#EAE4F7] px-2 py-0.5 rounded-md">
                          Nueva
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#6A637E]">
                      {formatDateTimeFull(notif.createdAt)}
                    </div>
                  </div>

                  {!notif.read && (
                    <button
                      type="button"
                      onClick={() => onMarkAsRead(notif.id)}
                      className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 text-[11px] font-semibold text-[#21634C] bg-[#E3F3EC] hover:bg-[#D1EBDF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      Marcar leída
                    </button>
                  )}
                </div>

                <p className="text-xs text-[#1E1B2E] leading-relaxed">
                  {notif.message}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {notif.addedUsd > 0 && (
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#4A3B75] bg-[#EAE4F7] px-2.5 py-1 rounded-lg">
                      +{formatUsd(notif.addedUsd)} USD
                    </span>
                  )}
                  {notif.addedCup > 0 && (
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#21634C] bg-[#E3F3EC] px-2.5 py-1 rounded-lg">
                      +{formatCup(notif.addedCup)}
                    </span>
                  )}
                  {(notif.deductedUsd ?? 0) > 0 && (
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#8C5812] bg-[#FDF3E3] border border-[#F3DAB2] px-2.5 py-1 rounded-lg">
                      -{formatUsd(notif.deductedUsd ?? 0)} USD
                    </span>
                  )}
                  {(notif.deductedCup ?? 0) > 0 && (
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#8C5812] bg-[#FDF3E3] border border-[#F3DAB2] px-2.5 py-1 rounded-lg">
                      -{formatCup(notif.deductedCup ?? 0)}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
