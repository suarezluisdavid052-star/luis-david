import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertCircle, MinusCircle, X } from 'lucide-react';
import type { ClientUser } from '../types.ts';
import { formatCup, formatUsd } from '../utils/formatters.ts';

interface DeductDebtModalProps {
  user: ClientUser | null;
  onClose: () => void;
  onConfirm: (userId: string, deductUsd: number, deductCup: number) => void;
}

export function DeductDebtModal({
  user,
  onClose,
  onConfirm,
}: DeductDebtModalProps) {
  const [usdInput, setUsdInput] = useState('');
  const [cupInput, setCupInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      return;
    }
    setUsdInput('');
    setCupInput('');
    setError(null);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [user, onClose]);

  if (!user) {
    return null;
  }

  const availableDebtUsd = Number(Math.max(0, user.debtUsd).toFixed(2));
  const availableDebtCup = Number(Math.max(0, user.debtCup).toFixed(2));
  const hasAnyDebt = availableDebtUsd > 0 || availableDebtCup > 0;

  const parsedUsd = Number.parseFloat(usdInput);
  const parsedCup = Number.parseFloat(cupInput);
  const validUsd =
    Number.isFinite(parsedUsd) && parsedUsd > 0
      ? Number(parsedUsd.toFixed(2))
      : 0;
  const validCup =
    Number.isFinite(parsedCup) && parsedCup > 0
      ? Number(parsedCup.toFixed(2))
      : 0;

  const hasNegative =
    (usdInput.trim() !== '' && (!Number.isFinite(parsedUsd) || parsedUsd < 0)) ||
    (cupInput.trim() !== '' && (!Number.isFinite(parsedCup) || parsedCup < 0));

  const exceedsUsd = validUsd > availableDebtUsd;
  const exceedsCup = validCup > availableDebtCup;

  const nextDebtUsd = Number(Math.max(0, availableDebtUsd - validUsd).toFixed(2));
  const nextDebtCup = Number(Math.max(0, availableDebtCup - validCup).toFixed(2));

  const liveExceedError = exceedsUsd
    ? `El monto en USD supera la deuda actual (${formatUsd(availableDebtUsd)} USD).`
    : exceedsCup
      ? `El monto en CUP supera la deuda actual (${formatCup(availableDebtCup)}).`
      : null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!hasAnyDebt) {
      setError('Este cliente no tiene deuda activa pendiente para descontar.');
      return;
    }

    if (hasNegative) {
      setError('Los montos a descontar no pueden ser negativos.');
      return;
    }

    if (validUsd <= 0 && validCup <= 0) {
      setError(
        'Ingresa un monto mayor que 0 en USD, en CUP o en ambas monedas.',
      );
      return;
    }

    if (exceedsUsd) {
      setError(
        `No puedes descontar más de ${formatUsd(availableDebtUsd)} USD de su deuda actual.`,
      );
      return;
    }

    if (exceedsCup) {
      setError(
        `No puedes descontar más de ${formatCup(availableDebtCup)} de su deuda actual.`,
      );
      return;
    }

    onConfirm(user.id, validUsd, validCup);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E1B2E]/50 backdrop-blur-xs sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="deduct-debt-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-t-3xl sm:rounded-[var(--app-radius-modal)] shadow-xl max-w-md w-full p-5 sm:p-6 max-h-[92vh] overflow-y-auto space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-[#CFC4EA] rounded-full mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-3 border-b border-[var(--app-border-subtle)] pb-3.5">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#8C5812] bg-[#FDF3E3] border border-[#F3DAB2] px-2 py-0.5 rounded-md mb-1">
              <MinusCircle className="w-3 h-3" aria-hidden="true" />
              Descontar / Reducir Deuda
            </span>
            <h2
              id="deduct-debt-modal-title"
              className="font-display text-lg font-bold text-[#1E1B2E]"
            >
              {user.name}
            </h2>
            <p className="text-xs font-mono text-[#6A637E] mt-0.5">
              @{user.username}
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5 bg-[#F4F1FA] border border-[#E3DCF0] rounded-xl p-3">
            <div>
              <span className="block text-[11px] text-[#6A637E]">
                Deuda actual USD
              </span>
              <span
                className={`font-mono tabular-nums text-sm font-semibold ${
                  availableDebtUsd <= 0 ? 'text-[#21634C]' : 'text-[#1E1B2E]'
                }`}
              >
                {formatUsd(availableDebtUsd)} USD
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-[#6A637E]">
                Deuda actual CUP
              </span>
              <span
                className={`font-mono tabular-nums text-sm font-semibold ${
                  availableDebtCup <= 0 ? 'text-[#21634C]' : 'text-[#1E1B2E]'
                }`}
              >
                {formatCup(availableDebtCup)}
              </span>
            </div>
          </div>

          {!hasAnyDebt && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-[#E3F3EC] border border-[#C3E6D6] text-xs text-[#21634C]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Este usuario está al día y no tiene saldo pendiente en USD ni en
                CUP para descontar.
              </span>
            </div>
          )}

          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="deduct-debt-usd"
                  className="block text-xs font-semibold text-[#4A445E]"
                >
                  Monto a descontar en USD
                </label>
                {availableDebtUsd > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setUsdInput(String(availableDebtUsd));
                      setError(null);
                    }}
                    className="text-[11px] font-mono font-semibold text-[#5B4B8A] hover:text-[#4A3B75] underline cursor-pointer"
                  >
                    Máx: {formatUsd(availableDebtUsd)}
                  </button>
                )}
              </div>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono text-[#6A637E]">
                  $
                </span>
                <input
                  id="deduct-debt-usd"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  max={availableDebtUsd}
                  disabled={availableDebtUsd <= 0}
                  value={usdInput}
                  onChange={(e) => {
                    setUsdInput(e.target.value);
                    setError(null);
                  }}
                  placeholder={availableDebtUsd <= 0 ? '0.00 (sin deuda)' : '0.00'}
                  className="w-full min-h-[46px] pl-7 pr-14 py-2.5 text-sm font-mono tabular-nums text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[#D4CCE6] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5B4B8A]/25 focus:border-[#5B4B8A] disabled:bg-[#F4F1FA] disabled:text-[#8B82A3] disabled:cursor-not-allowed"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-[#6A637E]">
                  USD
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="deduct-debt-cup"
                  className="block text-xs font-semibold text-[#4A445E]"
                >
                  Monto a descontar en CUP
                </label>
                {availableDebtCup > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCupInput(String(availableDebtCup));
                      setError(null);
                    }}
                    className="text-[11px] font-mono font-semibold text-[#5B4B8A] hover:text-[#4A3B75] underline cursor-pointer"
                  >
                    Máx: {formatCup(availableDebtCup)}
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="deduct-debt-cup"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  max={availableDebtCup}
                  disabled={availableDebtCup <= 0}
                  value={cupInput}
                  onChange={(e) => {
                    setCupInput(e.target.value);
                    setError(null);
                  }}
                  placeholder={availableDebtCup <= 0 ? '0 (sin deuda)' : '0'}
                  className="w-full min-h-[46px] pl-3.5 pr-14 py-2.5 text-sm font-mono tabular-nums text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[#D4CCE6] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5B4B8A]/25 focus:border-[#5B4B8A] disabled:bg-[#F4F1FA] disabled:text-[#8B82A3] disabled:cursor-not-allowed"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-[#6A637E]">
                  CUP
                </span>
              </div>
            </div>
          </div>

          {(validUsd > 0 || validCup > 0) && !exceedsUsd && !exceedsCup && !hasNegative && (
            <div className="bg-[#E3F3EC] border border-[#C3E6D6] rounded-xl p-3 space-y-1">
              <span className="block text-[11px] font-semibold text-[#21634C]">
                Nuevo saldo de deuda tras descontar
              </span>
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums text-xs font-bold text-[#1A4E3C]">
                <span>{formatUsd(nextDebtUsd)} USD</span>
                <span>{formatCup(nextDebtCup)}</span>
              </div>
            </div>
          )}

          {(error || liveExceedError) && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-[#FCECEB] border border-[#F2CCC9] text-xs text-[#9C3D38]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error ?? liveExceedError}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--app-border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-4 py-2 text-sm font-semibold text-[#4A445E] bg-[var(--app-surface-pill)] hover:bg-[var(--app-accent-soft)] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!hasAnyDebt || Boolean(liveExceedError) || hasNegative}
              className="min-h-[46px] px-4 py-2 text-sm font-semibold text-[#FCFBF8] bg-[#8C5812] hover:bg-[#74480E] disabled:bg-[#C7BDD9] disabled:text-[#FCFBF8] disabled:cursor-not-allowed rounded-[var(--app-radius-control)] transition-colors cursor-pointer active:scale-[0.99]"
            >
              Aceptar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
