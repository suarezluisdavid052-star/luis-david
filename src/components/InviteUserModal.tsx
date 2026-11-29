import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  MessageCircle,
  PlusCircle,
  Users,
  X,
} from 'lucide-react';
import type {
  EffectiveLicenseStatus,
  InviteToken,
  LicenseState,
} from '../types.ts';
import { formatDateTimeCompact } from '../utils/formatters.ts';
import {
  getRecommendedUpgradeMessage,
  isLicenseStatusOperational,
} from '../utils/license.ts';

interface InviteUserModalProps {
  isOpen: boolean;
  brandName: string;
  activeToken: InviteToken | null;
  inviteTokens: InviteToken[];
  license: LicenseState;
  effectiveLicenseStatus: EffectiveLicenseStatus;
  occupiedSlots: number;
  onClose: () => void;
  onGenerateNewInvite: () => void;
  onRevokeInvite?: (token: string) => void;
  onGoToLicenseTab?: () => void;
}

export function InviteUserModal({
  isOpen,
  brandName,
  activeToken,
  inviteTokens,
  license,
  effectiveLicenseStatus,
  occupiedSlots,
  onClose,
  onGenerateNewInvite,
  onRevokeInvite,
  onGoToLicenseTab,
}: InviteUserModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setCopied(false);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, activeToken?.token]);

  if (!isOpen || !activeToken) {
    return null;
  }

  const isQuotaReached = occupiedSlots >= license.maxUsers;
  const isLicenseBlocked = effectiveLicenseStatus !== 'active';
  const cannotGenerateMore = isQuotaReached || isLicenseBlocked;

  const inviteUrl = `${window.location.origin}${window.location.pathname}?invite=${encodeURIComponent(activeToken.token)}`;
  const whatsappMessage = `¡Hola! Te invito a crear tu cuenta en ${brandName}. Usa este enlace exclusivo de un solo uso para registrarte:\n${inviteUrl}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard API may be restricted in some preview contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E1B2E]/50 backdrop-blur-xs sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-user-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-t-3xl sm:rounded-[var(--app-radius-modal)] shadow-xl max-w-lg w-full p-5 sm:p-6 max-h-[90vh] overflow-y-auto space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-[#CFC4EA] rounded-full mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-3 border-b border-[var(--app-border-subtle)] pb-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#21634C] bg-[#E3F3EC] border border-[#C3E6D6] px-2 py-0.5 rounded-md">
                <MessageCircle className="w-3 h-3" aria-hidden="true" />
                Invitación de Un Solo Uso
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md border ${
                  isQuotaReached
                    ? 'text-[#8C5812] bg-[#FDF3E3] border-[#F3DAB2]'
                    : 'text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] border-[var(--app-border)]'
                }`}
              >
                <Users className="w-3 h-3" aria-hidden="true" />
                {occupiedSlots} / {license.maxUsers} usuarios activos
              </span>
            </div>
            <h2
              id="invite-user-modal-title"
              className="font-display text-lg font-bold text-[#1E1B2E]"
            >
              Enlace Exclusivo por WhatsApp
            </h2>
            <p className="text-xs text-[#6A637E] mt-0.5">
              En cuanto el cliente cree su cuenta en cualquier teléfono, este token quedará invalidado permanentemente en la nube.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6A637E] hover:text-[#1E1B2E] rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3">
          <div className="bg-[var(--app-surface-muted)] border border-[var(--app-border-subtle)] rounded-[var(--app-radius-control)] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#4A445E]">
                Enlace único generado
              </span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                  activeToken.status === 'unused'
                    ? 'text-[#21634C] bg-[#E3F3EC]'
                    : 'text-[#9C3D38] bg-[#FCECEB]'
                }`}
              >
                {activeToken.status === 'used'
                  ? 'Ya utilizado'
                  : activeToken.status === 'revoked'
                    ? 'Revocado'
                    : 'Activo · 1 uso'}
              </span>
            </div>

            <div className="font-mono text-xs text-[#1E1B2E] bg-white border border-[var(--app-border-subtle)] rounded-lg px-3 py-2.5 break-all select-all">
              {inviteUrl}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#FCFBF8] bg-[#2A755A] hover:bg-[#21634C] rounded-[var(--app-radius-control)] transition-colors"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              Abrir WhatsApp
            </a>

            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[var(--app-accent-contrast)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  Enlace copiado
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  Copiar enlace
                </>
              )}
            </button>
          </div>

          {cannotGenerateMore && (
            <div className="bg-[#FDF3E3] border border-[#F3DAB2] rounded-[var(--app-radius-control)] p-3.5 space-y-2.5 text-xs text-[#6E440C]">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="font-bold">
                    {isLicenseBlocked
                      ? 'Licencia mensual vencida o suspendida'
                      : `Cupo lleno (${occupiedSlots} / ${license.maxUsers} usuarios activos)`}
                  </div>
                  <p className="mt-0.5 leading-relaxed">
                    {isLicenseBlocked
                      ? 'Renueva la licencia mensual para volver a generar enlaces de invitación.'
                      : getRecommendedUpgradeMessage(license.maxUsers)}
                  </p>
                </div>
              </div>
              {onGoToLicenseTab && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToLicenseTab();
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[#FCFBF8] bg-[#8C5812] hover:bg-[#74480E] rounded-lg transition-colors cursor-pointer"
                >
                  <span>
                    {isLicenseBlocked ? 'Ir a Renovar Licencia' : 'Ampliar Plan'}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={cannotGenerateMore}
            onClick={onGenerateNewInvite}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#4A445E] bg-[var(--app-surface-pill)] hover:bg-[var(--app-accent-soft)] disabled:opacity-50 disabled:cursor-not-allowed rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
            Generar otro enlace irrepetible
          </button>
        </div>

        {inviteTokens.length > 0 && (
          <div className="pt-3 border-t border-[var(--app-border-subtle)] space-y-2">
            <h3 className="text-xs font-semibold text-[#4A445E]">
              Últimas invitaciones generadas ({inviteTokens.length})
            </h3>
            <div className="space-y-2 max-h-48 overflow-y-auto pr-0.5">
              {inviteTokens.slice(0, 8).map((item) => (
                <div
                  key={item.token}
                  className="bg-[var(--app-surface-muted)] border border-[var(--app-border-subtle)] rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] text-[#1E1B2E] truncate">
                      ...{item.token.slice(-12)}
                    </div>
                    <div className="text-[11px] text-[#6A637E]">
                      {formatDateTimeCompact(item.createdAt)}
                      {item.usedByUsername
                        ? ` · Usado por @${item.usedByUsername}`
                        : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.status === 'used' ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6A637E] bg-white px-2 py-0.5 rounded-md">
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        Consumido
                      </span>
                    ) : item.status === 'revoked' ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9C3D38] bg-[#FCECEB] px-2 py-0.5 rounded-md">
                        <Ban className="w-3 h-3" aria-hidden="true" />
                        Revocado
                      </span>
                    ) : (
                      <>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#21634C] bg-[#E3F3EC] px-2 py-0.5 rounded-md">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          Disponible
                        </span>
                        {onRevokeInvite && (
                          <button
                            type="button"
                            onClick={() => onRevokeInvite(item.token)}
                            className="text-[11px] font-semibold text-[#9C3D38] hover:underline px-1.5 py-0.5 cursor-pointer"
                          >
                            Revocar
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
