import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { EffectiveLicenseStatus, LicenseState } from '../types.ts';
import { formatDateTimeCompact } from '../utils/formatters.ts';
import {
  formatLicenseStatusLabel,
  getGraceRemainingDays,
  getPlanById,
  getRecommendedUpgradeMessage,
  getRemainingDays,
  isLicenseStatusOperational,
  LICENSE_PLAN_LIST,
} from '../utils/license.ts';

interface ManagerLicenseTabProps {
  license: LicenseState;
  effectiveStatus: EffectiveLicenseStatus;
  occupiedSlots: number;
}

export function ManagerLicenseTab({
  license,
  effectiveStatus,
  occupiedSlots,
}: ManagerLicenseTabProps) {
  const activePlan = getPlanById(license.planId);
  const remainingDays = getRemainingDays(license);
  const graceRemainingDays = getGraceRemainingDays(license);
  const isOperational = isLicenseStatusOperational(effectiveStatus);
  const isQuotaFull = occupiedSlots >= license.maxUsers;
  const usagePercent = Math.min(
    100,
    Math.round((occupiedSlots / Math.max(1, license.maxUsers)) * 100),
  );

  return (
    <section aria-labelledby="manager-license-heading" className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
        <div>
          <h1
            id="manager-license-heading"
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#1E1B2E]"
          >
            Licencia Mensual y Planes Disponibles
          </h1>
          <p className="text-xs text-[#4A445E] mt-0.5">
            Consulta en tiempo real tu plan vigente, el cupo de usuarios y los planes oficiales disponibles
          </p>
        </div>
      </div>

      {/* Estado actual de la licencia */}
      <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-6 shadow-[0_1px_4px_rgba(45,35,75,0.04)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[var(--app-border-subtle)] pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#6A637E] uppercase tracking-wider">
                Plan Vigente
              </span>
              {effectiveStatus === 'active' ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#21634C] bg-[#E3F3EC] border border-[#C3E6D6] px-2.5 py-0.5 rounded-lg">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  {formatLicenseStatusLabel(effectiveStatus)}
                </span>
              ) : effectiveStatus === 'suspended' ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#9C3D38] bg-[#FCECEB] border border-[#F2CCC9] px-2.5 py-0.5 rounded-lg">
                  <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                  {formatLicenseStatusLabel(effectiveStatus)}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8C5812] bg-[#FDF3E3] border border-[#F3DAB2] px-2.5 py-0.5 rounded-lg">
                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  {formatLicenseStatusLabel(effectiveStatus)}
                </span>
              )}
            </div>

            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E1B2E]">
              {activePlan.name} · Hasta {license.maxUsers} usuarios · $
              {license.monthlyPriceUsd} USD/mes
            </h2>
            <p className="text-xs text-[#4A445E]">
              {activePlan.description}
              {(license.graceDays ?? 0) > 0
                ? ` · ${license.graceDays} ${(license.graceDays ?? 0) === 1 ? 'día' : 'días'} de gracia tras vencer.`
                : ''}
            </p>
          </div>

          <div className="bg-[var(--app-surface-muted)] border border-[var(--app-border-subtle)] rounded-[var(--app-radius-control)] px-4 py-3 shrink-0 sm:text-right">
            <span className="block text-[11px] font-medium text-[#6A637E]">
              Vigencia restante
            </span>
            <div
              className={`font-mono tabular-nums text-lg font-bold mt-0.5 ${
                !isOperational
                  ? 'text-[#9C3D38]'
                  : effectiveStatus === 'grace' || remainingDays <= 5
                    ? 'text-[#8C5812]'
                    : 'text-[#21634C]'
              }`}
            >
              {effectiveStatus === 'suspended'
                ? 'Suspendida'
                : effectiveStatus === 'grace'
                  ? `Gracia: ${graceRemainingDays} ${graceRemainingDays === 1 ? 'día' : 'días'}`
                  : remainingDays === 0
                    ? 'Vencida'
                    : `${remainingDays} ${remainingDays === 1 ? 'día' : 'días'}`}
            </div>
            <span className="block text-[11px] font-mono text-[#6A637E]">
              Vence: {formatDateTimeCompact(license.expiresAt)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#1E1B2E] inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[var(--app-accent-ink)]" aria-hidden="true" />
                Cupo de Usuarios Ocupado
              </span>
              <span
                className={`font-mono tabular-nums font-bold ${
                  isQuotaFull ? 'text-[#8C5812]' : 'text-[#1E1B2E]'
                }`}
              >
                {occupiedSlots} / {license.maxUsers} usuarios activos
              </span>
            </div>

            <div className="w-full h-3 bg-[var(--app-surface-pill)] rounded-full overflow-hidden border border-[var(--app-border-subtle)]">
              <div
                className={`h-full transition-all duration-300 ${
                  isQuotaFull ? 'bg-[#C47C1A]' : 'bg-[var(--app-accent)]'
                }`}
                style={{ width: `${usagePercent}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#6A637E] font-mono">
              <span>Activación: {formatDateTimeCompact(license.activatedAt)}</span>
              <span>
                {Math.max(0, license.maxUsers - occupiedSlots)}{' '}
                {license.maxUsers - occupiedSlots === 1
                  ? 'cupo libre'
                  : 'cupos libres'}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            {!isOperational ? (
              <div className="bg-[#FCECEB] border border-[#F2CCC9] rounded-[var(--app-radius-control)] p-3.5 flex items-start gap-2.5 text-xs text-[#9C3D38]">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <div className="font-bold">
                    {effectiveStatus === 'suspended'
                      ? 'Servicio suspendido'
                      : 'Licencia mensual vencida'}
                  </div>
                  <p className="leading-relaxed">
                    Las operaciones normales (órdenes, retiros, confirmaciones e
                    invitaciones) permanecen bloqueadas hasta que el administrador de la plataforma renueve el ciclo mensual (${license.monthlyPriceUsd} USD/mes).
                  </p>
                  {license.paymentMessage && (
                    <p className="leading-relaxed font-medium text-[#6B2622] pt-1 border-t border-[#F2CCC9]">
                      {license.paymentMessage}
                    </p>
                  )}
                </div>
              </div>
            ) : effectiveStatus === 'grace' ? (
              <div className="bg-[#FDF3E3] border border-[#F3DAB2] rounded-[var(--app-radius-control)] p-3.5 flex items-start gap-2.5 text-xs text-[#6E440C]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <div className="font-bold">
                    Periodo de gracia activo ({graceRemainingDays}{' '}
                    {graceRemainingDays === 1 ? 'día restante' : 'días restantes'})
                  </div>
                  <p className="leading-relaxed">
                    Tu fecha de corte venció. Realiza el pago de ${license.monthlyPriceUsd} USD antes de que finalice la gracia para evitar el bloqueo automático.
                  </p>
                  {license.paymentMessage && (
                    <p className="leading-relaxed font-medium text-[#4E3511] pt-1 border-t border-[#F3DAB2]">
                      {license.paymentMessage}
                    </p>
                  )}
                </div>
              </div>
            ) : isQuotaFull ? (
              <div className="bg-[#FDF3E3] border border-[#F3DAB2] rounded-[var(--app-radius-control)] p-3.5 flex items-start gap-2.5 text-xs text-[#6E440C]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="font-bold">Límite de usuarios alcanzado</div>
                  <p className="mt-0.5 leading-relaxed">
                    {getRecommendedUpgradeMessage(license.maxUsers)}
                  </p>
                </div>
              </div>
            ) : (
              <div className="bg-[#E3F3EC] border border-[#C3E6D6] rounded-[var(--app-radius-control)] p-3.5 flex items-start gap-2.5 text-xs text-[#1A4E3C]">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <div className="font-bold">Licencia operativa al día</div>
                  <p className="leading-relaxed">
                    Puedes invitar hasta{' '}
                    {license.maxUsers - occupiedSlots}{' '}
                    {license.maxUsers - occupiedSlots === 1
                      ? 'usuario adicional'
                      : 'usuarios adicionales'}{' '}
                    dentro de tu plan {activePlan.shortName}.
                  </p>
                  {license.paymentMessage && (
                    <p className="leading-relaxed text-[#21634C]/90 pt-1 border-t border-[#C3E6D6]">
                      Datos de pago: {license.paymentMessage}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Comparativa informativa de los 3 planes oficiales (solo lectura para Manager) */}
      <div className="space-y-2.5">
        <div className="px-0.5">
          <h2 className="text-sm font-semibold text-[#1E1B2E]">
            Planes Oficiales de Licencia Mensual
          </h2>
          <p className="text-xs text-[#4A445E] mt-0.5">
            Tabla informativa de capacidades. El cambio de plan activo y las renovaciones se gestionan únicamente por el arrendador de la plataforma.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4">
          {LICENSE_PLAN_LIST.map((plan) => {
            const isCurrent = license.planId === plan.id;

            return (
              <div
                key={plan.id}
                className={`bg-[var(--app-surface)] border rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] flex flex-col justify-between gap-4 ${
                  isCurrent
                    ? 'border-[var(--app-accent)] ring-1 ring-[var(--app-accent)]/25'
                    : 'border-[var(--app-border)]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#1E1B2E]">
                      {plan.name}
                    </span>
                    {isCurrent && (
                      <span className="text-[11px] font-semibold text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] px-2 py-0.5 rounded-md">
                        Actual
                      </span>
                    )}
                  </div>

                  <div className="flex items-baseline gap-1">
                    <span className="font-mono tabular-nums text-2xl font-bold text-[#1E1B2E]">
                      ${plan.monthlyPriceUsd}
                    </span>
                    <span className="text-xs font-medium text-[#6A637E]">
                      USD / mes
                    </span>
                  </div>

                  <div className="text-xs font-semibold text-[#21634C] bg-[#E3F3EC] border border-[#C3E6D6] px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" aria-hidden="true" />
                    Máximo {plan.maxUsers} usuarios
                  </div>

                  <p className="text-xs text-[#6A637E] leading-relaxed">
                    {plan.description}
                  </p>
                </div>

                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className={`w-full min-h-[42px] px-3.5 py-2 text-xs font-semibold rounded-[var(--app-radius-control)] inline-flex items-center justify-center gap-1.5 cursor-not-allowed ${
                    isCurrent
                      ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent-ink)] border border-[var(--app-border)]'
                      : 'bg-[var(--app-surface-pill)] text-[#7C7591] border border-[var(--app-border-subtle)]'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {isCurrent
                    ? 'Plan Activo (Bloqueado)'
                    : 'Solo lectura · Cambio vía Arrendador'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Aviso de solo lectura sobre administración externa */}
      <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] flex items-start gap-3">
        <div className="w-9 h-9 rounded-[var(--app-radius-control)] bg-[var(--app-accent-soft)] text-[var(--app-accent-ink)] flex items-center justify-center shrink-0">
          <Lock className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-[#1E1B2E]">
            Gestión de Plan y Renovaciones Reservada
          </h2>
          <p className="text-xs text-[#6A637E] leading-relaxed">
            Desde el panel del Manager únicamente se muestran los planes y el estado vigente en tiempo real. La activación de ampliaciones, cambios de plan, prórrogas y renovaciones mensuales se aplican exclusivamente desde el control administrativo del arrendador.
          </p>
        </div>
      </div>
    </section>
  );
}
