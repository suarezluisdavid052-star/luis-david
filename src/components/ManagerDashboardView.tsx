import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  KeyRound,
  LogOut,
  MessageCircle,
  Minus,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AppThemeSettings,
  ClientUser,
  EffectiveLicenseStatus,
  InviteToken,
  LicenseState,
  ManagerProfile,
  RemittanceOrder,
  WithdrawalOrder,
} from '../types.ts';
import { AddDebtModal } from './AddDebtModal.tsx';
import { DeductDebtModal } from './DeductDebtModal.tsx';
import { InviteUserModal } from './InviteUserModal.tsx';
import { ManagerCustomizationTab } from './ManagerCustomizationTab.tsx';
import { ManagerLicenseTab } from './ManagerLicenseTab.tsx';
import {
  formatCup,
  formatCurrencyAmount,
  formatDateTimeCompact,
  formatUsd,
} from '../utils/formatters.ts';
import {
  formatLicenseStatusLabel,
  formatLicenseSummaryBadge,
  getGraceRemainingDays,
  getRecommendedUpgradeMessage,
  getRemainingDays,
  isLicenseStatusOperational,
} from '../utils/license.ts';

interface PendingOrderWithUser {
  userId: string;
  userName: string;
  order: RemittanceOrder;
}

type ManagerTab =
  | 'confirm_orders'
  | 'dashboard'
  | 'rates_debts'
  | 'accumulated'
  | 'withdrawals'
  | 'customization'
  | 'license';

interface ManagerDashboardViewProps {
  exchangeRate: number;
  users: ClientUser[];
  withdrawalOrders: WithdrawalOrder[];
  managerProfile: ManagerProfile | null;
  inviteTokens: InviteToken[];
  theme: AppThemeSettings;
  license: LicenseState;
  effectiveLicenseStatus: EffectiveLicenseStatus;
  occupiedSlots: number;
  onUpdateExchangeRate: (nextRate: number) => void;
  onConfirmOrder: (userId: string, orderId: string) => void;
  onPayWithdrawal: (withdrawalId: string) => void;
  onAddUserDebt: (userId: string, addUsd: number, addCup: number) => void;
  onDeductUserDebt: (userId: string, deductUsd: number, deductCup: number) => void;
  onGenerateInviteToken: () => InviteToken | null;
  onRevokeInviteToken?: (token: string) => void;
  onUpdateTheme: (nextTheme: AppThemeSettings) => void;
  onResetTheme: () => void;
  onUpdateManagerProfile: (payload: {
    fullName: string;
    email: string;
    newPassword?: string;
  }) => void;
  isLandlordAuthenticated?: boolean;
  onOpenLandlordControl?: () => void;
  onOpenHiddenLandlordLogin?: () => void;
  onLogoutManager: () => void;
}

export function ManagerDashboardView({
  exchangeRate,
  users,
  withdrawalOrders,
  managerProfile,
  inviteTokens,
  theme,
  license,
  effectiveLicenseStatus,
  occupiedSlots,
  onUpdateExchangeRate,
  onConfirmOrder,
  onPayWithdrawal,
  onAddUserDebt,
  onDeductUserDebt,
  onGenerateInviteToken,
  onRevokeInviteToken,
  onUpdateTheme,
  onResetTheme,
  onUpdateManagerProfile,
  isLandlordAuthenticated = false,
  onOpenLandlordControl,
  onOpenHiddenLandlordLogin,
  onLogoutManager,
}: ManagerDashboardViewProps) {
  const [activeTab, setActiveTab] = useState<ManagerTab>('confirm_orders');
  const [debtModalUser, setDebtModalUser] = useState<ClientUser | null>(null);
  const [deductModalUser, setDeductModalUser] = useState<ClientUser | null>(null);
  const [activeInviteModalToken, setActiveInviteModalToken] =
    useState<InviteToken | null>(null);
  const [quotaBlockedNotice, setQuotaBlockedNotice] = useState(false);
  const [rateInput, setRateInput] = useState(String(exchangeRate));
  const [rateError, setRateError] = useState<string | null>(null);
  const [withdrawalFilter, setWithdrawalFilter] = useState<'pending' | 'paid'>(
    'pending',
  );
  const [previewItem, setPreviewItem] = useState<PendingOrderWithUser | null>(
    null,
  );
  const [secretTapCount, setSecretTapCount] = useState(0);

  const isLicenseOperational = isLicenseStatusOperational(effectiveLicenseStatus);
  const isUserQuotaFull = occupiedSlots >= license.maxUsers;
  const remainingDays = getRemainingDays(license);
  const graceRemainingDays = getGraceRemainingDays(license);

  useEffect(() => {
    setRateInput(String(exchangeRate));
  }, [exchangeRate]);

  useEffect(() => {
    if (!isUserQuotaFull) {
      setQuotaBlockedNotice(false);
    }
  }, [isUserQuotaFull]);

  // Puerta trasera discreta dentro de la vista de Manager (Ctrl+Shift+L)
  useEffect(() => {
    if (!onOpenHiddenLandlordLogin) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        if (isLandlordAuthenticated && onOpenLandlordControl) {
          onOpenLandlordControl();
        } else {
          onOpenHiddenLandlordLogin();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLandlordAuthenticated, onOpenLandlordControl, onOpenHiddenLandlordLogin]);

  const handleSecretShieldTap = () => {
    if (!onOpenHiddenLandlordLogin) {
      return;
    }
    const next = secretTapCount + 1;
    if (next >= 5) {
      setSecretTapCount(0);
      if (isLandlordAuthenticated && onOpenLandlordControl) {
        onOpenLandlordControl();
      } else {
        onOpenHiddenLandlordLogin();
      }
    } else {
      setSecretTapCount(next);
    }
  };

  const metrics = useMemo(() => {
    const pendingWithdrawalOrderIds = new Set(
      withdrawalOrders
        .filter((w) => w.status === 'Pendiente de Pago')
        .flatMap((w) => w.orderIds),
    );

    let unrequestedUsd = 0;
    let unrequestedCup = 0;
    let totalLentUsd = 0;
    let totalLentCup = 0;
    let pendingOrdersCount = 0;
    let pendingOrdersUsd = 0;
    let pendingOrdersCup = 0;

    for (const user of users) {
      totalLentUsd += Math.max(0, user.debtUsd);
      totalLentCup += Math.max(0, user.debtCup);

      for (const order of user.orders) {
        if (order.status === 'Confirmada') {
          if (!pendingWithdrawalOrderIds.has(order.id)) {
            if (order.currency === 'USD') {
              unrequestedUsd += order.amount;
            } else {
              unrequestedCup += order.amount;
            }
          }
        } else {
          pendingOrdersCount += 1;
          if (order.currency === 'USD') {
            pendingOrdersUsd += order.amount;
          } else {
            pendingOrdersCup += order.amount;
          }
        }
      }
    }

    const pendingWithdrawals = withdrawalOrders.filter(
      (w) => w.status === 'Pendiente de Pago',
    );
    const pendingWithdrawalsUsd = pendingWithdrawals.reduce(
      (sum, w) => sum + w.totalUsd,
      0,
    );
    const pendingWithdrawalsCup = pendingWithdrawals.reduce(
      (sum, w) => sum + w.totalCup,
      0,
    );

    const safeRate = exchangeRate > 0 ? exchangeRate : 1;
    const unrequestedEquivUsd = unrequestedUsd + unrequestedCup / safeRate;
    const totalLentEquivUsd = totalLentUsd + totalLentCup / safeRate;

    return {
      unrequestedUsd,
      unrequestedCup,
      unrequestedEquivUsd,
      totalLentUsd,
      totalLentCup,
      totalLentEquivUsd,
      pendingOrdersCount,
      pendingOrdersUsd,
      pendingOrdersCup,
      pendingWithdrawalsCount: pendingWithdrawals.length,
      pendingWithdrawalsUsd,
      pendingWithdrawalsCup,
    };
  }, [users, withdrawalOrders, exchangeRate]);

  const allPendingOrders = useMemo(() => {
    const items: PendingOrderWithUser[] = [];
    for (const user of users) {
      for (const order of user.orders) {
        if (order.status === 'Pendiente') {
          items.push({
            userId: user.id,
            userName: user.name,
            order,
          });
        }
      }
    }
    return items.sort(
      (a, b) =>
        new Date(b.order.createdAt).getTime() -
        new Date(a.order.createdAt).getTime(),
    );
  }, [users]);

  const pendingWithdrawals = useMemo(
    () => withdrawalOrders.filter((w) => w.status === 'Pendiente de Pago'),
    [withdrawalOrders],
  );
  const paidWithdrawals = useMemo(
    () => withdrawalOrders.filter((w) => w.status === 'Pagada'),
    [withdrawalOrders],
  );
  const displayedWithdrawals =
    withdrawalFilter === 'pending' ? pendingWithdrawals : paidWithdrawals;

  const parsedRate = Number.parseFloat(rateInput);
  const isRateDirty =
    Number.isFinite(parsedRate) && parsedRate !== exchangeRate;

  const handleSaveRate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLicenseOperational) {
      return;
    }
    setRateError(null);
    if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
      setRateError('Ingresa una tasa válida mayor que 0.');
      return;
    }
    onUpdateExchangeRate(Number(parsedRate.toFixed(2)));
  };

  const handleInviteViaWhatsApp = () => {
    if (!isLicenseOperational) {
      setActiveTab('license');
      return;
    }
    if (isUserQuotaFull) {
      setQuotaBlockedNotice(true);
      return;
    }

    const newToken = onGenerateInviteToken();
    if (!newToken) {
      return;
    }
    setQuotaBlockedNotice(false);
    setActiveInviteModalToken(newToken);

    const inviteUrl = `${window.location.origin}${window.location.pathname}?invite=${encodeURIComponent(newToken.token)}`;
    const brand = theme.brandName.trim() || 'Remittance Business';
    const message = `¡Hola! Te invito a crear tu cuenta en ${brand}. Usa este enlace exclusivo de un solo uso para registrarte:\n${inviteUrl}`;
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;

    const tempLink = document.createElement('a');
    tempLink.href = whatsappUrl;
    tempLink.target = '_blank';
    tempLink.rel = 'noopener noreferrer';
    tempLink.style.display = 'none';
    document.body.appendChild(tempLink);
    tempLink.click();
    document.body.removeChild(tempLink);
  };

  const getWithdrawalBreakdown = (wd: WithdrawalOrder) => {
    const user = users.find((u) => u.id === wd.userId);
    const activeDebtUsd = user ? Math.max(0, user.debtUsd) : 0;
    const activeDebtCup = user ? Math.max(0, user.debtCup) : 0;

    const discountUsd =
      wd.status === 'Pagada' && typeof wd.debtDiscountUsdSnapshot === 'number'
        ? wd.debtDiscountUsdSnapshot
        : Number(Math.min(wd.totalUsd, activeDebtUsd).toFixed(2));

    const discountCup =
      wd.status === 'Pagada' && typeof wd.debtDiscountCupSnapshot === 'number'
        ? wd.debtDiscountCupSnapshot
        : Number(Math.min(wd.totalCup, activeDebtCup).toFixed(2));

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

  const tabs: Array<{ id: ManagerTab; label: string; count?: number }> = [
    {
      id: 'confirm_orders',
      label: 'Confirmar Órdenes',
      count: allPendingOrders.length,
    },
    { id: 'dashboard', label: 'Dashboard General' },
    { id: 'rates_debts', label: 'Tasa y Deudas' },
    { id: 'accumulated', label: 'Acumulados' },
    {
      id: 'withdrawals',
      label: 'Retiros',
      count: pendingWithdrawals.length,
    },
    { id: 'customization', label: 'Personalización y Estética' },
    { id: 'license', label: 'Licencia y Plan' },
  ];

  const syncedModalToken = activeInviteModalToken
    ? inviteTokens.find((t) => t.token === activeInviteModalToken.token) ??
      activeInviteModalToken
    : null;

  return (
    <div className="space-y-5">
      {/* Barra superior del Manager con invitación por WhatsApp y resumen de licencia */}
      <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-3.5 sm:px-5 sm:py-4 shadow-[0_1px_4px_rgba(45,35,75,0.04)] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              onClick={handleSecretShieldTap}
              className="w-10 h-10 rounded-[var(--app-radius-control)] bg-[var(--app-accent-soft)] text-[var(--app-accent-ink)] flex items-center justify-center shrink-0"
            >
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#1E1B2E] truncate">
                {managerProfile?.fullName || 'Manager'}
              </div>
              <div className="text-[11px] font-mono text-[#6A637E] truncate">
                {managerProfile?.email || 'Sesión de Manager activa'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isLandlordAuthenticated && onOpenLandlordControl && (
              <button
                type="button"
                onClick={onOpenLandlordControl}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-semibold text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] hover:opacity-90 border border-[var(--app-border)] rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                Control de Licencia
              </button>
            )}

            <button
              type="button"
              onClick={handleInviteViaWhatsApp}
              disabled={!isLicenseOperational}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 active:scale-[0.99] ${
                !isLicenseOperational
                  ? 'bg-[var(--app-surface-pill)] text-[#9A93AD] cursor-not-allowed'
                  : isUserQuotaFull
                    ? 'bg-[#FDF3E3] hover:bg-[#FAE7C8] text-[#8C5812] border border-[#F3DAB2] cursor-pointer'
                    : 'text-[#FCFBF8] bg-[#2A755A] hover:bg-[#21634C] cursor-pointer'
              }`}
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              {isUserQuotaFull
                ? `Cupo Lleno (${occupiedSlots}/${license.maxUsers})`
                : 'Invitar Usuario por WhatsApp'}
            </button>

            <button
              type="button"
              onClick={onLogoutManager}
              aria-label="Bloquear sesión de Manager"
              className="sm:hidden min-h-[44px] min-w-[44px] flex items-center justify-center text-[#5A5270] bg-[var(--app-surface-pill)] hover:bg-[var(--app-accent-soft)] rounded-[var(--app-radius-control)] shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Franja en vivo del plan y cupo */}
        <div className="pt-2.5 border-t border-[var(--app-border-subtle)] flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] px-2.5 py-1 rounded-lg">
              <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {formatLicenseSummaryBadge(license)}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 font-mono font-semibold px-2.5 py-1 rounded-lg border ${
                isUserQuotaFull
                  ? 'text-[#8C5812] bg-[#FDF3E3] border-[#F3DAB2]'
                  : 'text-[#1E1B2E] bg-[var(--app-surface-muted)] border-[var(--app-border-subtle)]'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {occupiedSlots} / {license.maxUsers} usuarios activos
            </span>

            <span
              className={`inline-flex items-center gap-1 font-mono font-semibold px-2.5 py-1 rounded-lg border ${
                effectiveLicenseStatus === 'active'
                  ? 'text-[#21634C] bg-[#E3F3EC] border-[#C3E6D6]'
                  : effectiveLicenseStatus === 'grace'
                    ? 'text-[#8C5812] bg-[#FDF3E3] border-[#F3DAB2]'
                    : 'text-[#9C3D38] bg-[#FCECEB] border-[#F2CCC9]'
              }`}
            >
              {formatLicenseStatusLabel(effectiveLicenseStatus)}
              {effectiveLicenseStatus === 'active'
                ? ` · ${remainingDays} ${remainingDays === 1 ? 'día' : 'días'} rest. (vence ${formatDateTimeCompact(license.expiresAt)})`
                : effectiveLicenseStatus === 'grace'
                  ? ` · ${graceRemainingDays} ${graceRemainingDays === 1 ? 'día' : 'días'} de gracia`
                  : ` · Venció ${formatDateTimeCompact(license.expiresAt)}`}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('license')}
            className="inline-flex items-center gap-1 font-semibold text-[var(--app-accent-ink)] hover:underline cursor-pointer"
          >
            <span>Ver Planes</span>
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Aviso si el Manager ingresó con una contraseña temporal */}
      {Boolean(managerProfile?.mustChangePassword) && (
        <div
          role="alert"
          className="bg-[#FDF3E3] border border-[#F3DAB2] rounded-[var(--app-radius-card)] p-4 sm:px-5 shadow-[0_1px_4px_rgba(140,88,18,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0">
            <KeyRound className="w-5 h-5 text-[#8C5812] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs text-[#4E3511] space-y-0.5">
              <div className="font-bold text-[#6E440C]">
                Ingresaste con una contraseña temporal
              </div>
              <p className="leading-relaxed">
                Por seguridad, actualiza tu contraseña definitiva desde Personalización y Estética → Datos del Perfil del Manager.
              </p>
            </div>
          </div>

          {activeTab !== 'customization' && (
            <button
              type="button"
              onClick={() => setActiveTab('customization')}
              className="min-h-[42px] px-4 py-2 text-xs font-semibold text-[#FCFBF8] bg-[#8C5812] hover:bg-[#74480E] rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cambiar contraseña ahora
            </button>
          )}
        </div>
      )}

      {/* Aviso de límite de usuarios al intentar invitar */}
      {quotaBlockedNotice && isUserQuotaFull && isLicenseOperational && (
        <div
          role="alert"
          className="bg-[#FDF3E3] border border-[#F3DAB2] rounded-[var(--app-radius-card)] p-4 sm:px-5 shadow-[0_1px_4px_rgba(140,88,18,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0">
            <AlertTriangle className="w-5 h-5 text-[#8C5812] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs text-[#4E3511] space-y-0.5">
              <div className="font-bold text-[#6E440C]">
                Límite máximo de usuarios alcanzado ({occupiedSlots} /{' '}
                {license.maxUsers})
              </div>
              <p className="leading-relaxed">
                No es posible generar nuevos enlaces de invitación ni registrar más cuentas con la {license.planName}.{' '}
                {getRecommendedUpgradeMessage(license.maxUsers)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setQuotaBlockedNotice(false);
              setActiveTab('license');
            }}
            className="min-h-[42px] px-4 py-2 text-xs font-semibold text-[#FCFBF8] bg-[#8C5812] hover:bg-[#74480E] rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ver Planes
          </button>
        </div>
      )}

      {/* Aviso de periodo de gracia o cobro próximo */}
      {effectiveLicenseStatus === 'grace' && (
        <div
          role="alert"
          className="bg-[#FDF3E3] border border-[#F3DAB2] rounded-[var(--app-radius-card)] p-4 sm:px-5 shadow-[0_1px_4px_rgba(140,88,18,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0">
            <AlertTriangle className="w-5 h-5 text-[#8C5812] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs text-[#4E3511] space-y-1">
              <div className="font-bold text-[#6E440C]">
                Periodo de Gracia Activo ({graceRemainingDays}{' '}
                {graceRemainingDays === 1 ? 'día restante' : 'días restantes'}) · Cobro: ${license.monthlyPriceUsd} USD/mes
              </div>
              <p className="leading-relaxed">
                La fecha de expiración se cumplió el {formatDateTimeCompact(license.expiresAt)}. Realiza el pago correspondiente antes del cierre del periodo de gracia para evitar el bloqueo del servicio.
              </p>
              {license.paymentMessage && (
                <p className="leading-relaxed font-semibold text-[#6E440C] pt-1 border-t border-[#F3DAB2]">
                  {license.paymentMessage}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeTab !== 'license' && (
              <button
                type="button"
                onClick={() => setActiveTab('license')}
                className="min-h-[42px] px-4 py-2 text-xs font-semibold text-[#FCFBF8] bg-[#8C5812] hover:bg-[#74480E] rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap cursor-pointer"
              >
                Ver Licencia
              </button>
            )}
          </div>
        </div>
      )}

      {/* Aviso bloqueante cuando la licencia está vencida o suspendida */}
      {!isLicenseOperational && (
        <div
          role="alert"
          className="bg-[#FCECEB] border border-[#F2CCC9] rounded-[var(--app-radius-card)] p-4 sm:px-5 shadow-[0_1px_4px_rgba(156,61,56,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0">
            <ShieldAlert className="w-5 h-5 text-[#9C3D38] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs text-[#6B2622] space-y-1">
              <div className="font-bold text-[#9C3D38]">
                {effectiveLicenseStatus === 'suspended'
                  ? 'Licencia Suspendida · Operaciones Bloqueadas'
                  : 'Licencia Mensual Vencida · Renovación Requerida'}
              </div>
              <p className="leading-relaxed">
                Las operaciones normales (confirmar órdenes, pagar retiros, ajustar deudas, cambiar tasa o invitar usuarios) están bloqueadas hasta renovar la licencia mensual (${license.monthlyPriceUsd} USD/mes).
              </p>
              {license.paymentMessage && (
                <p className="leading-relaxed font-semibold text-[#6B2622] pt-1 border-t border-[#F2CCC9]">
                  {license.paymentMessage}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeTab !== 'license' && (
              <button
                type="button"
                onClick={() => setActiveTab('license')}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-[#FCFBF8] bg-[#9C3D38] hover:bg-[#7F2E2A] rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap cursor-pointer"
              >
                Ver Estado de Licencia
              </button>
            )}
          </div>
        </div>
      )}

      {/* Menú horizontal deslizable / seleccionable */}
      <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-2 shadow-[0_1px_4px_rgba(45,35,75,0.04)] flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Secciones de Manager"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar snap-x flex-1"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`snap-start min-h-[44px] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent-ink)] border border-[var(--app-border)]'
                    : 'text-[#5A5270] hover:text-[#1E1B2E] hover:bg-[var(--app-surface-muted)] border border-transparent'
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      isActive ? 'text-[var(--app-accent-ink)]' : 'text-[#6A637E]'
                    }`}
                  >
                    ({tab.count})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Pestaña 1: Confirmar Órdenes */}
      {activeTab === 'confirm_orders' && (
        <section aria-labelledby="manager-pending-orders-heading" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
            <div>
              <h1
                id="manager-pending-orders-heading"
                className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#1E1B2E]"
              >
                Confirmación de Órdenes Pendientes
              </h1>
              <p className="text-xs text-[#4A445E] mt-0.5">
                Audita el monto original en USD del comprobante y su conversión antes de confirmar
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#4A445E]">
              {allPendingOrders.length}{' '}
              {allPendingOrders.length === 1
                ? 'orden pendiente'
                : 'órdenes pendientes'}
            </span>
          </div>

          {allPendingOrders.length === 0 ? (
            <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] py-12 px-6 text-center space-y-1 shadow-[0_1px_4px_rgba(45,35,75,0.04)]">
              <p className="text-sm font-semibold text-[#1E1B2E]">
                Todas las órdenes han sido confirmadas
              </p>
              <p className="text-xs text-[#6A637E]">
                No hay transferencias pendientes de aprobación en este momento.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
              {allPendingOrders.map(({ userId, userName, order }) => (
                <div
                  key={order.id}
                  className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {order.receiptImageUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewItem({ userId, userName, order })
                          }
                          title="Ampliar foto del comprobante"
                          className="w-14 h-14 rounded-[var(--app-radius-control)] overflow-hidden border border-[var(--app-border)] shrink-0 hover:ring-2 hover:ring-[var(--app-accent)]/30 transition-all cursor-pointer"
                        >
                          <img
                            src={order.receiptImageUrl}
                            alt={`Comprobante de ${order.senderName}`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ) : (
                        <div className="w-14 h-14 rounded-[var(--app-radius-control)] bg-[var(--app-surface-muted)] border border-[var(--app-border-subtle)] flex items-center justify-center shrink-0 text-[#8B82A3]">
                          <ImageIcon className="w-5 h-5" aria-hidden="true" />
                        </div>
                      )}

                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-semibold text-[var(--app-accent-ink)]">
                          Cliente: {userName}
                        </div>
                        <div className="text-sm font-semibold text-[#1E1B2E] truncate">
                          Remitente: {order.senderName}
                        </div>
                        <div className="font-mono tabular-nums text-[11px] text-[#6A637E]">
                          {order.confirmationCode} · {formatDateTimeCompact(order.createdAt)}
                        </div>
                      </div>
                    </div>

                    <span className="text-xs font-mono font-semibold text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] px-2.5 py-1 rounded-lg shrink-0">
                      {order.currency}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-[var(--app-surface-muted)] rounded-[var(--app-radius-control)] p-3.5 border border-[var(--app-border-subtle)]">
                    <div>
                      <span className="block text-[11px] text-[#6A637E]">
                        Original en comprobante (USD)
                      </span>
                      <div className="font-mono tabular-nums text-base font-bold text-[#1E1B2E] mt-0.5">
                        {formatUsd(order.originalUsdAmount)} USD
                      </div>
                    </div>

                    <div>
                      <span className="block text-[11px] text-[#6A637E]">
                        {order.currency === 'CUP'
                          ? `Calculado en CUP (× ${order.exchangeRateUsed})`
                          : 'Monto final en USD'}
                      </span>
                      <div className="font-mono tabular-nums text-base font-bold text-[#21634C] mt-0.5">
                        {formatCurrencyAmount(order.amount, order.currency)}
                      </div>
                      {order.currency === 'CUP' && (
                        <span className="block font-mono tabular-nums text-[11px] text-[#6A637E]">
                          {formatUsd(order.originalUsdAmount)} × {order.exchangeRateUsed}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!isLicenseOperational}
                    onClick={() => onConfirmOrder(userId, order.id)}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[var(--app-accent-contrast)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] disabled:opacity-50 disabled:cursor-not-allowed rounded-[var(--app-radius-control)] transition-colors cursor-pointer active:scale-[0.99]"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Confirmar Orden
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Pestaña 2: Dashboard General */}
      {activeTab === 'dashboard' && (
        <section aria-labelledby="manager-kpis-heading" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
            <div>
              <h1
                id="manager-kpis-heading"
                className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#1E1B2E]"
              >
                Dashboard General
              </h1>
              <p className="text-xs text-[#4A445E] mt-0.5">
                Métricas globales consolidadas de todos los usuarios
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#4A445E]">
              {users.length} clientes registrados
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] flex flex-col justify-between gap-2.5">
              <span className="text-xs font-medium text-[#6A637E]">
                Dinero Confirmado Sin Retirar
              </span>
              <div className="space-y-0.5">
                <div className="font-mono tabular-nums text-xl font-bold text-[#1E1B2E]">
                  {formatUsd(metrics.unrequestedUsd)} USD
                </div>
                <div className="font-mono tabular-nums text-sm font-semibold text-[#4A445E]">
                  + {formatCup(metrics.unrequestedCup)}
                </div>
              </div>
              <p className="text-xs font-mono tabular-nums text-[#6A637E]">
                ≈ {formatUsd(metrics.unrequestedEquivUsd)} USD equiv.
              </p>
            </div>

            <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] flex flex-col justify-between gap-2.5">
              <span className="text-xs font-medium text-[#6A637E]">
                Total de Dinero Prestado
              </span>
              <div className="space-y-0.5">
                <div className="font-mono tabular-nums text-xl font-bold text-[#1E1B2E]">
                  {formatUsd(metrics.totalLentUsd)} USD
                </div>
                <div className="font-mono tabular-nums text-sm font-semibold text-[#4A445E]">
                  + {formatCup(metrics.totalLentCup)}
                </div>
              </div>
              <p className="text-xs font-mono tabular-nums text-[#6A637E]">
                ≈ {formatUsd(metrics.totalLentEquivUsd)} USD deuda global
              </p>
            </div>

            <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] flex flex-col justify-between gap-3">
              <div>
                <span className="text-xs font-medium text-[#6A637E]">
                  Órdenes Pendientes de Confirmar
                </span>
                <div className="font-mono tabular-nums text-3xl font-bold text-[#8C5812] mt-1">
                  {metrics.pendingOrdersCount}
                </div>
                <p className="text-xs font-mono tabular-nums text-[#6A637E] mt-1">
                  {formatUsd(metrics.pendingOrdersUsd)} USD ·{' '}
                  {formatCup(metrics.pendingOrdersCup)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('confirm_orders')}
                className="inline-flex items-center justify-between min-h-[42px] px-3.5 py-2 text-xs font-semibold text-[#8C5812] bg-[#FDF3E3] hover:bg-[#FAE7C8] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
              >
                <span>Ir a Confirmar Órdenes</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] flex flex-col justify-between gap-3">
              <div>
                <span className="text-xs font-medium text-[#6A637E]">
                  Retiros en Espera de Pago
                </span>
                <div className="font-mono tabular-nums text-3xl font-bold text-[var(--app-accent-ink)] mt-1">
                  {metrics.pendingWithdrawalsCount}
                </div>
                <p className="text-xs font-mono tabular-nums text-[#6A637E] mt-1">
                  {formatUsd(metrics.pendingWithdrawalsUsd)} USD ·{' '}
                  {formatCup(metrics.pendingWithdrawalsCup)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('withdrawals')}
                className="inline-flex items-center justify-between min-h-[42px] px-3.5 py-2 text-xs font-semibold text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] hover:opacity-90 rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
              >
                <span>Ir a Retiros</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Pestaña 3: Tasa y Deudas */}
      {activeTab === 'rates_debts' && (
        <div className="space-y-6">
          <section aria-labelledby="manager-rate-heading" className="space-y-2.5">
            <div className="px-0.5">
              <h2
                id="manager-rate-heading"
                className="text-sm font-semibold text-[#1E1B2E]"
              >
                Control de Tasa de Cambio Oficial
              </h2>
              <p className="text-xs text-[#4A445E] mt-0.5">
                Se aplica automáticamente a todos los cálculos de conversión USD → CUP
              </p>
            </div>

            <form
              onSubmit={handleSaveRate}
              className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <label
                  htmlFor="manager-exchange-rate"
                  className="text-xs font-semibold text-[#4A445E] whitespace-nowrap"
                >
                  Tasa vigente:
                </label>
                <div className="inline-flex items-center border border-[var(--app-border)] rounded-[var(--app-radius-control)] bg-[var(--app-surface-muted)] overflow-hidden focus-within:ring-2 focus-within:ring-[var(--app-accent)]/25 focus-within:border-[var(--app-accent)]">
                  <span className="px-3 py-2.5 text-xs font-mono font-semibold text-[#4A445E] bg-[var(--app-surface-pill)] border-r border-[var(--app-border)] whitespace-nowrap">
                    1 USD =
                  </span>
                  <input
                    id="manager-exchange-rate"
                    type="number"
                    step="0.01"
                    min="1"
                    value={rateInput}
                    onChange={(e) => {
                      setRateInput(e.target.value);
                      setRateError(null);
                    }}
                    className="w-28 min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums font-bold text-[#1E1B2E] bg-white focus:outline-none"
                  />
                  <span className="px-3 py-2.5 text-xs font-mono font-semibold text-[#4A445E] bg-[var(--app-surface-pill)] border-l border-[var(--app-border)]">
                    CUP
                  </span>
                </div>
                {rateError && (
                  <span className="text-xs text-[#9C3D38] font-medium">
                    {rateError}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 shrink-0">
                <span className="text-xs font-mono tabular-nums text-[#6A637E]">
                  Actual: 1 USD ={' '}
                  {new Intl.NumberFormat('es-ES').format(exchangeRate)} CUP
                </span>
                <button
                  type="submit"
                  disabled={!isLicenseOperational}
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[46px] px-5 py-2 text-xs font-semibold rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    isRateDirty
                      ? 'bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-[var(--app-accent-contrast)]'
                      : 'bg-[#1E1B2E] hover:bg-[#2F2B44] text-[#FCFBF8]'
                  }`}
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  Guardar Tasa
                </button>
              </div>
            </form>
          </section>

          <section aria-labelledby="manager-debts-heading" className="space-y-2.5">
            <div className="px-0.5">
              <h2
                id="manager-debts-heading"
                className="text-sm font-semibold text-[#1E1B2E]"
              >
                Dinero Prestado por Cliente (Deudas Continuas)
              </h2>
              <p className="text-xs text-[#4A445E] mt-0.5">
                Valores persistentes que nunca se reinician solos
              </p>
            </div>

            <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] shadow-[0_1px_4px_rgba(45,35,75,0.04)] overflow-hidden">
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--app-border-subtle)] bg-[var(--app-surface-muted)] text-xs font-medium text-[#6A637E]">
                      <th className="py-3 pl-5 pr-4">Cliente</th>
                      <th className="py-3 px-4 text-right">Deuda en USD</th>
                      <th className="py-3 px-4 text-right">Deuda en CUP</th>
                      <th className="py-3 px-4 text-right">
                        Equiv. Consolidado
                      </th>
                      <th className="py-3 pl-3 pr-5 text-right">
                        Ajustar Deuda
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--app-border-subtle)] text-sm">
                    {users.map((user) => {
                      const safeRate = exchangeRate > 0 ? exchangeRate : 1;
                      const equiv =
                        Math.max(0, user.debtUsd) +
                        Math.max(0, user.debtCup) / safeRate;
                      return (
                        <tr key={user.id} className="hover:bg-[var(--app-surface-muted)]/60">
                          <td className="py-3.5 pl-5 pr-4">
                            <div className="font-semibold text-[#1E1B2E]">
                              {user.name}
                            </div>
                            <div className="text-[11px] font-mono text-[#6A637E]">
                              @{user.username}
                            </div>
                          </td>
                          <td
                            className={`py-3.5 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                              user.debtUsd <= 0
                                ? 'text-[#21634C]'
                                : 'text-[#1E1B2E]'
                            }`}
                          >
                            {formatUsd(user.debtUsd)} USD
                          </td>
                          <td
                            className={`py-3.5 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                              user.debtCup <= 0
                                ? 'text-[#21634C]'
                                : 'text-[#1E1B2E]'
                            }`}
                          >
                            {formatCup(user.debtCup)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#6A637E] whitespace-nowrap">
                            ≈ {formatUsd(equiv)} USD
                          </td>
                          <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={!isLicenseOperational}
                                onClick={() => setDeductModalUser(user)}
                                aria-label={`Descontar deuda a ${user.name}`}
                                title={`Descontar deuda a ${user.name}`}
                                className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] px-3 text-sm font-bold text-[#8C5812] bg-[#FDF3E3] hover:bg-[#FAE7C8] disabled:opacity-50 disabled:cursor-not-allowed border border-[#F3DAB2] rounded-[var(--app-radius-control)] transition-colors cursor-pointer active:scale-[0.97]"
                              >
                                <Minus className="w-4 h-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={!isLicenseOperational}
                                onClick={() => setDebtModalUser(user)}
                                aria-label={`Añadir deuda a ${user.name}`}
                                title={`Añadir deuda a ${user.name}`}
                                className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] px-3 text-sm font-bold text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed border border-[var(--app-border)] rounded-[var(--app-radius-control)] transition-colors cursor-pointer active:scale-[0.97]"
                              >
                                <Plus className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[var(--app-border-subtle)] bg-[var(--app-surface-muted)] text-xs font-semibold text-[#1E1B2E]">
                      <td className="py-3.5 pl-5 pr-4">Total Activo</td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatUsd(metrics.totalLentUsd)} USD
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatCup(metrics.totalLentCup)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        ≈ {formatUsd(metrics.totalLentEquivUsd)} USD
                      </td>
                      <td className="py-3.5 pl-3 pr-5" />
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="md:hidden divide-y divide-[var(--app-border-subtle)]">
                {users.map((user) => (
                  <div key={user.id} className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-[#1E1B2E] truncate">
                          {user.name}
                        </div>
                        <div className="text-[11px] font-mono text-[#6A637E]">
                          @{user.username}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={!isLicenseOperational}
                          onClick={() => setDeductModalUser(user)}
                          aria-label={`Descontar deuda a ${user.name}`}
                          title={`Descontar deuda a ${user.name}`}
                          className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] px-3 text-sm font-bold text-[#8C5812] bg-[#FDF3E3] hover:bg-[#FAE7C8] disabled:opacity-50 disabled:cursor-not-allowed border border-[#F3DAB2] rounded-[var(--app-radius-control)] transition-colors shrink-0 cursor-pointer active:scale-[0.97]"
                        >
                          <Minus className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={!isLicenseOperational}
                          onClick={() => setDebtModalUser(user)}
                          aria-label={`Añadir deuda a ${user.name}`}
                          title={`Añadir deuda a ${user.name}`}
                          className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] px-3 text-sm font-bold text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed border border-[var(--app-border)] rounded-[var(--app-radius-control)] transition-colors shrink-0 cursor-pointer active:scale-[0.97]"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="bg-[var(--app-surface-muted)] rounded-[var(--app-radius-control)] px-3 py-2.5 border border-[var(--app-border-subtle)]">
                        <span className="block text-[11px] text-[#6A637E]">
                          Deuda USD
                        </span>
                        <span
                          className={`font-mono tabular-nums text-sm font-bold ${
                            user.debtUsd <= 0
                              ? 'text-[#21634C]'
                              : 'text-[#1E1B2E]'
                          }`}
                        >
                          {formatUsd(user.debtUsd)} USD
                        </span>
                      </div>
                      <div className="bg-[var(--app-surface-muted)] rounded-[var(--app-radius-control)] px-3 py-2.5 border border-[var(--app-border-subtle)]">
                        <span className="block text-[11px] text-[#6A637E]">
                          Deuda CUP
                        </span>
                        <span
                          className={`font-mono tabular-nums text-sm font-bold ${
                            user.debtCup <= 0
                              ? 'text-[#21634C]'
                              : 'text-[#1E1B2E]'
                          }`}
                        >
                          {formatCup(user.debtCup)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
                <div className="p-4 bg-[var(--app-surface-muted)] flex items-center justify-between text-xs font-semibold text-[#1E1B2E]">
                  <span>Total Global</span>
                  <span className="font-mono tabular-nums">
                    {formatUsd(metrics.totalLentUsd)} USD ·{' '}
                    {formatCup(metrics.totalLentCup)}
                  </span>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Pestaña 4: Acumulados */}
      {activeTab === 'accumulated' && (
        <section aria-labelledby="manager-cycles-heading" className="space-y-3">
          <div className="px-0.5">
            <h2
              id="manager-cycles-heading"
              className="text-sm font-semibold text-[#1E1B2E]"
            >
              Acumulados Actuales y Estado de Deuda por Cliente
            </h2>
            <p className="text-xs text-[#4A445E] mt-0.5">
              Balance de ciclo previo al retiro y situación financiera frente al Manager
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
            {users.map((user) => {
              const confirmedOrders = user.orders.filter(
                (o) => o.status === 'Confirmada',
              );
              const pendingOrders = user.orders.filter(
                (o) => o.status === 'Pendiente',
              );
              const cycleUsd = confirmedOrders
                .filter((o) => o.currency === 'USD')
                .reduce((sum, o) => sum + o.amount, 0);
              const cycleCup = confirmedOrders
                .filter((o) => o.currency === 'CUP')
                .reduce((sum, o) => sum + o.amount, 0);

              const hasDebt = user.debtUsd > 0 || user.debtCup > 0;
              const userPendingWithdrawal = withdrawalOrders.find(
                (w) => w.userId === user.id && w.status === 'Pendiente de Pago',
              );

              return (
                <div
                  key={user.id}
                  className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-base text-[#1E1B2E]">
                        {user.name}
                      </h3>
                      <p className="text-[11px] font-mono tabular-nums text-[#6A637E] mt-0.5">
                        @{user.username} · {confirmedOrders.length} conf. ·{' '}
                        {pendingOrders.length} pend.
                      </p>
                    </div>

                    {hasDebt ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-[#8C5812] bg-[#FDF3E3] border border-[#F3DAB2] rounded-lg whitespace-nowrap shrink-0">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        Tiene Deuda
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-[#21634C] bg-[#E3F3EC] border border-[#C3E6D6] rounded-lg whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        Al día
                      </span>
                    )}
                  </div>

                  <div className="bg-[var(--app-surface-muted)] rounded-[var(--app-radius-control)] p-3.5 border border-[var(--app-border-subtle)] space-y-1">
                    <span className="block text-[11px] font-medium text-[#6A637E]">
                      Acumulado en ciclo actual
                    </span>
                    <div className="font-mono tabular-nums text-lg font-bold text-[#1E1B2E]">
                      {formatUsd(cycleUsd)} USD
                    </div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-[#4A445E]">
                      + {formatCup(cycleCup)}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1 border-t border-[var(--app-border-subtle)]">
                    <span className="text-[#6A637E]">Deuda activa:</span>
                    <span className="font-mono tabular-nums font-semibold text-[#1E1B2E]">
                      {formatUsd(user.debtUsd)} USD · {formatCup(user.debtCup)}
                    </span>
                  </div>

                  {userPendingWithdrawal && (
                    <div className="text-xs font-medium text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] px-3 py-2 rounded-[var(--app-radius-control)] flex items-center justify-between">
                      <span>Retiro {userPendingWithdrawal.code} en espera</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('withdrawals')}
                        className="underline font-semibold cursor-pointer"
                      >
                        Ver
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Pestaña 5: Retiros */}
      {activeTab === 'withdrawals' && (
        <section aria-labelledby="manager-withdrawals-heading" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-0.5">
            <div>
              <h2
                id="manager-withdrawals-heading"
                className="text-sm font-semibold text-[#1E1B2E]"
              >
                Órdenes Generales de Retiro
              </h2>
              <p className="text-xs text-[#4A445E] mt-0.5">
                Balance bruto, descuento de deuda potencial y monto neto a entregar
              </p>
            </div>

            <div
              role="group"
              aria-label="Filtrar retiros"
              className="flex items-center p-1 bg-[var(--app-surface-pill)] rounded-[var(--app-radius-control)] border border-[var(--app-border)]"
            >
              <button
                type="button"
                onClick={() => setWithdrawalFilter('pending')}
                className={`flex-1 sm:flex-initial min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  withdrawalFilter === 'pending'
                    ? 'bg-[var(--app-surface)] text-[#1E1B2E] shadow-xs'
                    : 'text-[#5A5270] hover:text-[#1E1B2E]'
                }`}
              >
                En espera ({pendingWithdrawals.length})
              </button>
              <button
                type="button"
                onClick={() => setWithdrawalFilter('paid')}
                className={`flex-1 sm:flex-initial min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  withdrawalFilter === 'paid'
                    ? 'bg-[var(--app-surface)] text-[#1E1B2E] shadow-xs'
                    : 'text-[#5A5270] hover:text-[#1E1B2E]'
                }`}
              >
                Pagados ({paidWithdrawals.length})
              </button>
            </div>
          </div>

          {displayedWithdrawals.length === 0 ? (
            <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] py-12 px-6 text-center shadow-[0_1px_4px_rgba(45,35,75,0.04)]">
              <p className="text-sm font-semibold text-[#1E1B2E]">
                {withdrawalFilter === 'pending'
                  ? 'No hay retiros pendientes de pago'
                  : 'Aún no hay retiros marcados como pagados'}
              </p>
              <p className="text-xs text-[#6A637E] mt-1">
                {withdrawalFilter === 'pending'
                  ? 'Cuando un usuario solicite un cuadre aparecerá en esta bandeja.'
                  : 'Los cuadres liquidados quedarán registrados en este historial.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {displayedWithdrawals.map((wd) => {
                const breakdown = getWithdrawalBreakdown(wd);
                const hasPotentialDiscount =
                  breakdown.discountUsd > 0 || breakdown.discountCup > 0;

                return (
                  <div
                    key={wd.id}
                    className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] flex flex-col justify-between gap-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-base text-[#1E1B2E]">
                            {wd.userName}
                          </span>
                          <span className="text-[#C7BDD9]" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-xs font-medium text-[#4A445E]">
                            {wd.code}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono tabular-nums text-[#6A637E]">
                          {wd.orderCount}{' '}
                          {wd.orderCount === 1 ? 'orden' : 'órdenes'} · del{' '}
                          {formatDateTimeCompact(wd.startDate)} al{' '}
                          {formatDateTimeCompact(wd.endDate)}
                        </p>
                      </div>

                      {wd.status === 'Pagada' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#21634C] bg-[#E3F3EC] px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Pagada
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8C5812] bg-[#FDF3E3] px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          Pendiente de Pago
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-[var(--app-surface-muted)] rounded-[var(--app-radius-control)] p-3.5 border border-[var(--app-border-subtle)]">
                      <div>
                        <span className="block text-[11px] text-[#6A637E]">
                          Acumulado bruto
                        </span>
                        <div className="font-mono tabular-nums text-sm font-semibold text-[#1E1B2E] mt-0.5">
                          {formatUsd(wd.totalUsd)} USD
                        </div>
                        <div className="font-mono tabular-nums text-xs text-[#4A445E]">
                          {formatCup(wd.totalCup)}
                        </div>
                      </div>

                      <div>
                        <span className="block text-[11px] text-[#6A637E]">
                          Descuento deuda potencial
                        </span>
                        {hasPotentialDiscount ? (
                          <>
                            <div className="font-mono tabular-nums text-sm font-semibold text-[#8C5812] mt-0.5">
                              -{formatUsd(breakdown.discountUsd)} USD
                            </div>
                            <div className="font-mono tabular-nums text-xs text-[#8C5812]">
                              -{formatCup(breakdown.discountCup)}
                            </div>
                          </>
                        ) : (
                          <div className="text-xs font-medium text-[#21634C] mt-1">
                            $0.00 · Sin deuda activa
                          </div>
                        )}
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

                    {wd.status === 'Pendiente de Pago' ? (
                      <button
                        type="button"
                        disabled={!isLicenseOperational}
                        onClick={() => onPayWithdrawal(wd.id)}
                        className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#FCFBF8] bg-[#2A755A] hover:bg-[#21634C] disabled:opacity-50 disabled:cursor-not-allowed rounded-[var(--app-radius-control)] transition-colors cursor-pointer active:scale-[0.99]"
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        Pagar Retiro
                      </button>
                    ) : (
                      wd.paidAt && (
                        <div className="text-[11px] font-mono tabular-nums text-[#6A637E] text-right">
                          Liquidado el {formatDateTimeCompact(wd.paidAt)}
                        </div>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Pestaña 6: Personalización y Estética */}
      {activeTab === 'customization' && (
        <ManagerCustomizationTab
          theme={theme}
          managerProfile={managerProfile}
          isLicenseOperational={isLicenseOperational}
          onUpdateTheme={onUpdateTheme}
          onResetTheme={onResetTheme}
          onUpdateManagerProfile={onUpdateManagerProfile}
        />
      )}

      {/* Pestaña 7: Licencia y Plan */}
      {activeTab === 'license' && (
        <ManagerLicenseTab
          license={license}
          effectiveStatus={effectiveLicenseStatus}
          occupiedSlots={occupiedSlots}
        />
      )}

      {previewItem && previewItem.order.receiptImageUrl && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E1B2E]/50 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa de comprobante"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-t-3xl sm:rounded-[var(--app-radius-modal)] max-w-lg w-full p-5 space-y-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-[#CFC4EA] rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between gap-4 border-b border-[var(--app-border-subtle)] pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[#1E1B2E]">
                  {previewItem.userName} · {previewItem.order.senderName}
                </h3>
                <p className="text-xs font-mono text-[#6A637E]">
                  {previewItem.order.confirmationCode} ·{' '}
                  {formatUsd(previewItem.order.originalUsdAmount)} USD
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Cerrar vista previa"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6A637E] hover:text-[#1E1B2E] rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="bg-[var(--app-surface-muted)] rounded-[var(--app-radius-control)] overflow-hidden border border-[var(--app-border-subtle)] flex items-center justify-center max-h-[68vh]">
              <img
                src={previewItem.order.receiptImageUrl}
                alt={`Comprobante de ${previewItem.order.senderName}`}
                className="max-h-[62vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}

      <AddDebtModal
        user={debtModalUser}
        onClose={() => setDebtModalUser(null)}
        onConfirm={onAddUserDebt}
      />
      <DeductDebtModal
        user={deductModalUser}
        onClose={() => setDeductModalUser(null)}
        onConfirm={onDeductUserDebt}
      />
      <InviteUserModal
        isOpen={Boolean(syncedModalToken)}
        brandName={theme.brandName}
        activeToken={syncedModalToken}
        inviteTokens={inviteTokens}
        license={license}
        effectiveLicenseStatus={effectiveLicenseStatus}
        occupiedSlots={occupiedSlots}
        onClose={() => setActiveInviteModalToken(null)}
        onGenerateNewInvite={handleInviteViaWhatsApp}
        onRevokeInvite={onRevokeInviteToken}
        onGoToLicenseTab={() => setActiveTab('license')}
      />
    </div>
  );
}
