import { Lock } from 'lucide-react';
import { formatCup, formatUsd } from '../utils/formatters.ts';

interface PersistentCountersBarProps {
  exchangeRate: number;
  debtUsd: number;
  debtCup: number;
}

export function PersistentCountersBar({
  exchangeRate,
  debtUsd,
  debtCup,
}: PersistentCountersBarProps) {
  return (
    <section aria-labelledby="persistent-counters-heading" className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
        <h2
          id="persistent-counters-heading"
          className="text-sm font-semibold text-[#1E1B2E]"
        >
          Contadores Persistentes
        </h2>
        <p className="text-xs text-[#4A445E]">
          No se reinician al hacer un retiro
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#6A637E]">
              Tasa de Cambio (USD → CUP)
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] px-2 py-0.5 rounded-lg whitespace-nowrap shrink-0">
              <Lock className="w-3 h-3" aria-hidden="true" />
              Solo Manager
            </span>
          </div>
          <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold tracking-tight text-[#1E1B2E]">
            1 USD = {new Intl.NumberFormat('es-ES').format(exchangeRate)} CUP
          </div>
          <p className="text-xs text-[#6A637E]">
            Conversión automática en órdenes CUP
          </p>
        </div>

        <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] flex flex-col justify-between gap-2.5">
          <span className="text-xs font-medium text-[#6A637E]">
            Deuda al Manager (USD)
          </span>
          <div
            className={`font-mono tabular-nums text-xl sm:text-2xl font-bold tracking-tight ${
              debtUsd <= 0 ? 'text-[#21634C]' : 'text-[#1E1B2E]'
            }`}
          >
            {formatUsd(debtUsd)} USD
          </div>
          <p className="text-xs text-[#6A637E]">
            {debtUsd < 0
              ? 'Saldo a favor en USD'
              : debtUsd === 0
                ? 'Sin deuda pendiente en USD'
                : 'Se descuenta al confirmar órdenes en USD'}
          </p>
        </div>

        <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] flex flex-col justify-between gap-2.5">
          <span className="text-xs font-medium text-[#6A637E]">
            Deuda al Manager (CUP)
          </span>
          <div
            className={`font-mono tabular-nums text-xl sm:text-2xl font-bold tracking-tight ${
              debtCup <= 0 ? 'text-[#21634C]' : 'text-[#1E1B2E]'
            }`}
          >
            {formatCup(debtCup)}
          </div>
          <p className="text-xs text-[#6A637E]">
            {debtCup < 0
              ? 'Saldo a favor en CUP'
              : debtCup === 0
                ? 'Sin deuda pendiente en CUP'
                : 'Se descuenta al confirmar órdenes en CUP'}
          </p>
        </div>
      </div>
    </section>
  );
}
