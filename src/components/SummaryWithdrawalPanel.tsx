import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileCheck2,
  Plus,
  Send,
} from 'lucide-react';
import type { RemittanceOrder, WithdrawalOrder } from '../types.ts';
import { formatCup, formatDateTimeCompact, formatUsd } from '../utils/formatters.ts';

interface SummaryWithdrawalPanelProps {
  orders: RemittanceOrder[];
  withdrawalOrders: WithdrawalOrder[];
  debtUsd: number;
  debtCup: number;
  isLicenseOperational?: boolean;
  onRequestWithdrawal: () => void;
  onSimulatePayWithdrawal: (withdrawalId: string) => void;
  onOpenNewOrder: () => void;
}

export function SummaryWithdrawalPanel({
  orders,
  withdrawalOrders,
  debtUsd,
  debtCup,
  isLicenseOperational = true,
  onRequestWithdrawal,
  onSimulatePayWithdrawal,
  onOpenNewOrder,
}: SummaryWithdrawalPanelProps) {
  const [showHistory, setShowHistory] = useState(false);

  const confirmedOrders = orders.filter((o) => o.status === 'Confirmada');
  const pendingOrders = orders.filter((o) => o.status === 'Pendiente');

  const confirmedUsd = confirmedOrders
    .filter((o) => o.currency === 'USD')
    .reduce((sum, o) => sum + o.amount, 0);

  const confirmedCup = confirmedOrders
    .filter((o) => o.currency === 'CUP')
    .reduce((sum, o) => sum + o.amount, 0);

  const activePendingWithdrawal = withdrawalOrders.find(
    (w) => w.status === 'Pendiente de Pago',
  );
  const paidWithdrawals = withdrawalOrders.filter((w) => w.status === 'Pagada');

  const canRequestWithdrawal =
    isLicenseOperational &&
    confirmedOrders.length > 0 &&
    !activePendingWithdrawal;

  const computeWithdrawalBreakdown = (wd: WithdrawalOrder) => {
    const discountUsd =
      wd.status === 'Pagada' && typeof wd.debtDiscountUsdSnapshot === 'number'
        ? wd.debtDiscountUsdSnapshot
        : Number(Math.min(wd.totalUsd, Math.max(0, debtUsd)).toFixed(2));
    const discountCup =
      wd.status === 'Pagada' && typeof wd.debtDiscountCupSnapshot === 'number'
        ? wd.debtDiscountCupSnapshot
        : Number(Math.min(wd.totalCup, Math.max(0, debtCup)).toFixed(2));
    const netUsd =
      wd.status === 'Pagada' && typeof wd.netUsdSnapshot === 'number'
        ? wd.netUsdSnapshot
        : Number(Math.max(0, wd.totalUsd - discountUsd).toFixed(2));
    const netCup =
      wd.status === 'Pagada' && typeof wd.netCupSnapshot === 'number'
        ? wd.netCupSnapshot
        : Number(Math.max(0, wd.totalCup - discountCup).toFixed(2));
    return { discountUsd, discountCup, netUsd, netCup };
  };

  return (
    <section aria-labelledby="summary-withdrawal-heading" className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
        <h2
          id="summary-withdrawal-heading"
          className="text-sm font-semibold text-[#1E1B2E]"
        >
          Resumen del Ciclo y Retiro
        </h2>
        <p className="text-xs text-[#4A445E]">
          Se reinicia a 0 al pagar el retiro
        </p>
      </div>

      <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-6 shadow-[0_1px_4px_rgba(45,35,75,0.04)] space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6A637E]">
              <span className="font-semibold text-[#1E1B2E]">
                Monto Acumulado Confirmado
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {confirmedOrders.length}{' '}
                {confirmedOrders.length === 1 ? 'confirmada' : 'confirmadas'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {pendingOrders.length}{' '}
                {pendingOrders.length === 1 ? 'pendiente' : 'pendientes'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-5 pt-0.5">
              <div className="bg-[var(--app-surface-muted)] rounded-[var(--app-radius-control)] px-4 py-3 border border-[var(--app-border-subtle)]">
                <span className="block text-xs text-[#6A637E]">Total en USD</span>
                <span className="font-mono tabular-nums text-2xl sm:text-3xl font-bold tracking-tight text-[#1E1B2E]">
                  {formatUsd(confirmedUsd)} USD
                </span>
              </div>
              <div className="bg-[var(--app-surface-muted)] rounded-[var(--app-radius-control)] px-4 py-3 border border-[var(--app-border-subtle)]">
                <span className="block text-xs text-[#6A637E]">Total en CUP</span>
                <span className="font-mono tabular-nums text-2xl sm:text-3xl font-bold tracking-tight text-[#1E1B2E]">
                  {formatCup(confirmedCup)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
            <button
              type="button"
              disabled={!isLicenseOperational}
              onClick={onOpenNewOrder}
              className="sm:hidden inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 text-sm font-semibold text-[var(--app-accent-contrast)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] disabled:opacity-50 disabled:cursor-not-allowed rounded-[var(--app-radius-control)] transition-colors cursor-pointer active:scale-[0.99]"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Nueva Orden
            </button>

            <button
              type="button"
              disabled={!canRequestWithdrawal}
              onClick={onRequestWithdrawal}
              className={`inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 text-sm font-semibold rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 ${
                canRequestWithdrawal
                  ? 'bg-[#2A755A] hover:bg-[#21634C] text-[#FCFBF8] cursor-pointer active:scale-[0.99]'
                  : 'bg-[var(--app-surface-pill)] text-[#9A93AD] cursor-not-allowed'
              }`}
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              Solicitar Retiro / Hacer Cuadre
            </button>

            <span className="text-xs text-[#6A637E] text-center sm:text-left lg:text-right">
              {activePendingWithdrawal
                ? 'Cuadre enviado esperando pago del Manager'
                : confirmedOrders.length === 0
                  ? 'Confirma al menos una orden para hacer cuadre'
                  : `Incluirá ${confirmedOrders.length} ${
                      confirmedOrders.length === 1
                        ? 'orden confirmada'
                        : 'órdenes confirmadas'
                    }`}
            </span>
          </div>
        </div>

        {activePendingWithdrawal &&
          (() => {
            const breakdown = computeWithdrawalBreakdown(activePendingWithdrawal);
            return (
              <div className="pt-5 border-t border-[#E3DCF0] space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <FileCheck2
                        className="w-4 h-4 text-[#5B4B8A] shrink-0"
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-[#1E1B2E]">
                        Orden General de Retiro {activePendingWithdrawal.code}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8C5812] bg-[#FDF3E3] px-2 py-0.5 rounded-lg">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        Pendiente de Pago
                      </span>
                    </div>
                    <p className="text-[11px] font-mono tabular-nums text-[#6A637E]">
                      {activePendingWithdrawal.orderCount}{' '}
                      {activePendingWithdrawal.orderCount === 1
                        ? 'orden incluida'
                        : 'órdenes incluidas'}{' '}
                      · del {formatDateTimeCompact(activePendingWithdrawal.startDate)} al{' '}
                      {formatDateTimeCompact(activePendingWithdrawal.endDate)}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={!isLicenseOperational}
                    onClick={() =>
                      onSimulatePayWithdrawal(activePendingWithdrawal.id)
                    }
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-semibold text-[#FCFBF8] bg-[#2A755A] hover:bg-[#21634C] disabled:opacity-50 disabled:cursor-not-allowed rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Simular Pago Manager
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-[var(--app-surface-muted)] rounded-[var(--app-radius-control)] p-3.5 border border-[var(--app-border-subtle)]">
                  <div>
                    <span className="block text-[11px] text-[#6A637E]">
                      Acumulado bruto
                    </span>
                    <div className="font-mono tabular-nums text-sm font-semibold text-[#1E1B2E] mt-0.5">
                      {formatUsd(activePendingWithdrawal.totalUsd)} USD
                    </div>
                    <div className="font-mono tabular-nums text-xs text-[#4A445E]">
                      {formatCup(activePendingWithdrawal.totalCup)}
                    </div>
                  </div>

                  <div>
                    <span className="block text-[11px] text-[#6A637E]">
                      Descuento deuda potencial
                    </span>
                    <div className="font-mono tabular-nums text-sm font-semibold text-[#8C5812] mt-0.5">
                      -{formatUsd(breakdown.discountUsd)} USD
                    </div>
                    <div className="font-mono tabular-nums text-xs text-[#8C5812]">
                      -{formatCup(breakdown.discountCup)}
                    </div>
                  </div>

                  <div className="bg-[#E3F3EC] rounded-lg px-3 py-2 border border-[#C3E6D6]">
                    <span className="block text-[11px] font-medium text-[#21634C]">
                      Neto final a entregar
                    </span>
                    <div className="font-mono tabular-nums text-sm font-bold text-[#1A4E3C] mt-0.5">
                      {formatUsd(breakdown.netUsd)} USD
                    </div>
                    <div className="font-mono tabular-nums text-xs font-semibold text-[#21634C]">
                      {formatCup(breakdown.netCup)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

        {paidWithdrawals.length > 0 && (
          <div className="pt-3 border-t border-[#E3DCF0]">
            <button
              type="button"
              onClick={() => setShowHistory((prev) => !prev)}
              className="inline-flex items-center gap-1.5 min-h-[40px] text-xs font-medium text-[#4A445E] hover:text-[#1E1B2E] transition-colors cursor-pointer"
            >
              {showHistory ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
              Historial de cuadres pagados ({paidWithdrawals.length})
            </button>

            {showHistory && (
              <div className="mt-3 space-y-2.5">
                {paidWithdrawals.map((wd) => {
                  const breakdown = computeWithdrawalBreakdown(wd);
                  return (
                    <div
                      key={wd.id}
                      className="bg-[#F4F1FA] border border-[#E3DCF0] rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-[#1E1B2E]">
                            {wd.code}
                          </span>
                          <span className="text-[#21634C] font-semibold">
                            Pagada
                          </span>
                        </div>
                        <p className="text-[11px] font-mono tabular-nums text-[#6A637E]">
                          {wd.orderCount}{' '}
                          {wd.orderCount === 1 ? 'orden' : 'órdenes'} · del{' '}
                          {formatDateTimeCompact(wd.startDate)} al{' '}
                          {formatDateTimeCompact(wd.endDate)}
                        </p>
                      </div>
                      <div className="font-mono tabular-nums sm:text-right">
                        <div className="text-[#1E1B2E] font-semibold">
                          Bruto: {formatUsd(wd.totalUsd)} USD ·{' '}
                          {formatCup(wd.totalCup)}
                        </div>
                        <div className="text-[11px] text-[#21634C]">
                          Neto: {formatUsd(breakdown.netUsd)} USD ·{' '}
                          {formatCup(breakdown.netCup)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
