import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { Currency, OrderStatus, RemittanceOrder } from '../types.ts';
import {
  formatCurrencyAmount,
  formatDateShort,
  formatDateTimeCompact,
  formatTimeShort,
  formatUsd,
} from '../utils/formatters.ts';

interface OrdersHistoryProps {
  orders: RemittanceOrder[];
  isLicenseOperational?: boolean;
  onSimulateConfirm: (orderId: string) => void;
  onOpenNewOrder: () => void;
}

type StatusFilter = 'Todas' | OrderStatus;
type CurrencyFilter = 'Todas' | Currency;

export function OrdersHistory({
  orders,
  isLicenseOperational = true,
  onSimulateConfirm,
  onOpenNewOrder,
}: OrdersHistoryProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Todas');
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyFilter>('Todas');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewOrder, setPreviewOrder] = useState<RemittanceOrder | null>(null);

  const sortedOrders = useMemo(() => {
    return [...orders].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return sortedOrders.filter((order) => {
      if (statusFilter !== 'Todas' && order.status !== statusFilter) {
        return false;
      }
      if (currencyFilter !== 'Todas' && order.currency !== currencyFilter) {
        return false;
      }
      if (query) {
        const matchesName = order.senderName.toLowerCase().includes(query);
        const matchesCode = order.confirmationCode.toLowerCase().includes(query);
        return matchesName || matchesCode;
      }
      return true;
    });
  }, [sortedOrders, statusFilter, currencyFilter, searchQuery]);

  const hasActiveFilters =
    statusFilter !== 'Todas' ||
    currencyFilter !== 'Todas' ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setStatusFilter('Todas');
    setCurrencyFilter('Todas');
    setSearchQuery('');
  };

  return (
    <section aria-labelledby="orders-history-heading" className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
        <div className="flex items-baseline gap-2.5">
          <h2
            id="orders-history-heading"
            className="text-sm font-semibold text-[#1E1B2E]"
          >
            Historial del Ciclo Actual
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#4A445E]">
            {filteredOrders.length} de {orders.length}{' '}
            {orders.length === 1 ? 'orden' : 'órdenes'}
          </span>
        </div>
      </div>

      <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] shadow-[0_1px_4px_rgba(45,35,75,0.04)] overflow-hidden">
        <div className="p-3.5 sm:p-4 border-b border-[var(--app-border-subtle)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div
              role="group"
              aria-label="Filtrar por estado"
              className="flex items-center p-1 bg-[var(--app-surface-pill)] rounded-[var(--app-radius-control)] overflow-x-auto no-scrollbar"
            >
              {(['Todas', 'Pendiente', 'Confirmada'] as StatusFilter[]).map(
                (status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`flex-1 sm:flex-initial min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === status
                        ? 'bg-[#FCFBF8] text-[#1E1B2E] shadow-xs'
                        : 'text-[#5A5270] hover:text-[#1E1B2E]'
                    }`}
                  >
                    {status === 'Todas' ? 'Todos' : status}
                  </button>
                ),
              )}
            </div>

            <div
              role="group"
              aria-label="Filtrar por moneda"
              className="flex items-center p-1 bg-[#EDE8F6] rounded-xl"
            >
              {(['Todas', 'USD', 'CUP'] as CurrencyFilter[]).map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => setCurrencyFilter(curr)}
                  className={`flex-1 sm:flex-initial min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    currencyFilter === curr
                      ? 'bg-[#FCFBF8] text-[#1E1B2E] shadow-xs'
                      : 'text-[#5A5270] hover:text-[#1E1B2E]'
                  }`}
                >
                  {curr === 'Todas' ? 'USD / CUP' : curr}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full lg:w-72">
            <Search
              className="w-4 h-4 text-[#6A637E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar remitente o código..."
              aria-label="Buscar por remitente o código de confirmación"
              className="w-full min-h-[44px] pl-10 pr-9 py-2 text-sm sm:text-xs text-[#1E1B2E] placeholder:text-[#9A93AD] bg-[#F4F1FA] border border-[#DDD5EE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5B4B8A]/25 focus:border-[#5B4B8A] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center text-[#6A637E] hover:text-[#1E1B2E] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {orders.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-3">
            <h3 className="text-sm font-semibold text-[#1E1B2E]">
              Sin órdenes en el ciclo actual
            </h3>
            <p className="text-xs text-[#6A637E] max-w-md mx-auto">
              El historial de este ciclo está en cero. Registra una nueva orden subiendo el
              comprobante de transferencia para comenzar.
            </p>
            <div className="pt-1">
              <button
                type="button"
                disabled={!isLicenseOperational}
                onClick={onOpenNewOrder}
                className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 text-sm font-semibold text-[var(--app-accent-contrast)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] disabled:opacity-50 disabled:cursor-not-allowed rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Nueva Orden
              </button>
            </div>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-3">
            <h3 className="text-sm font-semibold text-[#1E1B2E]">
              No hay órdenes que coincidan con los filtros
            </h3>
            <p className="text-xs text-[#6A637E]">
              Prueba ajustando la moneda, el estado o el término de búsqueda.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center min-h-[42px] px-4 py-2 text-xs font-semibold text-[#4A3B75] bg-[#EAE4F7] hover:bg-[#DDD5EE] rounded-xl transition-colors cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E3DCF0] bg-[#F4F1FA] text-xs font-medium text-[#6A637E]">
                    <th className="py-3 pl-5 pr-4">Fecha y Hora</th>
                    <th className="py-3 px-4">Remitente</th>
                    <th className="py-3 px-4">Código</th>
                    <th className="py-3 px-4 text-right">Monto</th>
                    <th className="py-3 px-4">Moneda</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 pl-4 pr-5 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE8F6] text-sm">
                  {filteredOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="hover:bg-[#F7F4FB] transition-colors"
                    >
                      <td className="py-3.5 pl-5 pr-4 whitespace-nowrap">
                        <div className="font-mono tabular-nums text-xs text-[#1E1B2E]">
                          {formatDateShort(order.createdAt)}
                        </div>
                        <div className="font-mono tabular-nums text-xs text-[#6A637E]">
                          {formatTimeShort(order.createdAt)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-medium text-[#1E1B2E]">
                          {order.senderName}
                        </div>
                        {order.receiptImageUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewOrder(order)}
                            className="mt-0.5 inline-flex items-center gap-1 text-xs text-[#5B4B8A] hover:text-[#4A3C73] cursor-pointer"
                          >
                            <ImageIcon className="w-3 h-3" aria-hidden="true" />
                            Ver comprobante
                          </button>
                        )}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-xs text-[#4A445E] whitespace-nowrap">
                        {order.confirmationCode}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="font-mono tabular-nums font-semibold text-[#1E1B2E]">
                          {formatCurrencyAmount(order.amount, order.currency)}
                        </div>
                        {order.currency === 'CUP' && (
                          <div className="font-mono tabular-nums text-xs text-[#6A637E]">
                            Base: {formatUsd(order.originalUsdAmount)} × {order.exchangeRateUsed}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#4A445E] whitespace-nowrap">
                        {order.currency}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {order.status === 'Confirmada' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#21634C] bg-[#E3F3EC] px-2.5 py-1 rounded-lg">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            Confirmada
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8C5812] bg-[#FDF3E3] px-2.5 py-1 rounded-lg">
                            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            Pendiente
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 pl-4 pr-5 text-right whitespace-nowrap">
                        {order.status === 'Pendiente' ? (
                          <button
                            type="button"
                            disabled={!isLicenseOperational}
                            onClick={() => onSimulateConfirm(order.id)}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium text-[#8C5812] bg-[#FDF3E3] hover:bg-[#FAE7C8] disabled:opacity-50 disabled:cursor-not-allowed border border-[#F3DAB2] rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Simular Confirmación Manager
                          </button>
                        ) : (
                          <span className="text-xs font-mono tabular-nums text-[#6A637E]">
                            {order.confirmedAt
                              ? `Conf. ${formatTimeShort(order.confirmedAt)}`
                              : 'Aprobada'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-[#E3DCF0]">
              {filteredOrders.map((order) => (
                <div key={order.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-[#1E1B2E] truncate">
                        {order.senderName}
                      </div>
                      <div className="font-mono tabular-nums text-[11px] text-[#6A637E] mt-0.5">
                        {formatDateTimeCompact(order.createdAt)} · {order.confirmationCode}
                      </div>
                    </div>

                    {order.status === 'Confirmada' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#21634C] bg-[#E3F3EC] px-2 py-1 rounded-lg shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Confirmada
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8C5812] bg-[#FDF3E3] px-2 py-1 rounded-lg shrink-0">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        Pendiente
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 bg-[#F4F1FA] rounded-xl px-3.5 py-2.5 border border-[#E3DCF0]">
                    <div>
                      <div className="font-mono tabular-nums text-base font-bold text-[#1E1B2E]">
                        {formatCurrencyAmount(order.amount, order.currency)}
                      </div>
                      {order.currency === 'CUP' && (
                        <div className="font-mono tabular-nums text-[11px] text-[#6A637E]">
                          {formatUsd(order.originalUsdAmount)} USD × {order.exchangeRateUsed}
                        </div>
                      )}
                    </div>

                    {order.receiptImageUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewOrder(order)}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 text-xs font-semibold text-[#4A3B75] bg-[#EAE4F7] rounded-lg cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                        Comprobante
                      </button>
                    )}
                  </div>

                  {order.status === 'Pendiente' && (
                    <button
                      type="button"
                      disabled={!isLicenseOperational}
                      onClick={() => onSimulateConfirm(order.id)}
                      className="w-full min-h-[46px] py-2.5 px-3 text-xs font-semibold text-[#8C5812] bg-[#FDF3E3] hover:bg-[#FAE7C8] disabled:opacity-50 disabled:cursor-not-allowed border border-[#F3DAB2] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
                    >
                      Simular Confirmación Manager
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {previewOrder && previewOrder.receiptImageUrl && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E1B2E]/50 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa del comprobante"
          onClick={() => setPreviewOrder(null)}
        >
          <div
            className="bg-[#FCFBF8] border border-[#D4CCE6] rounded-t-3xl sm:rounded-2xl max-w-lg w-full p-5 space-y-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-[#CFC4EA] rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between gap-4 border-b border-[#E3DCF0] pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[#1E1B2E]">
                  Comprobante · {previewOrder.senderName}
                </h3>
                <p className="text-xs font-mono text-[#6A637E]">
                  {previewOrder.confirmationCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOrder(null)}
                aria-label="Cerrar vista previa"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6A637E] hover:text-[#1E1B2E] rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="bg-[#F4F1FA] rounded-xl overflow-hidden border border-[#E3DCF0] flex items-center justify-center max-h-[68vh]">
              <img
                src={previewOrder.receiptImageUrl}
                alt={`Comprobante de ${previewOrder.senderName}`}
                className="max-h-[62vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
