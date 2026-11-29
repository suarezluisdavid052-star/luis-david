import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  DollarSign,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MessageSquareText,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  UserCog,
  Users,
} from 'lucide-react';
import type {
  EffectiveLicenseStatus,
  LicensePlanId,
  LicenseState,
  LicenseStatus,
  ManagerProfile,
} from '../types.ts';
import { formatDateTimeFull } from '../utils/formatters.ts';
import {
  formatLicenseStatusLabel,
  getGraceRemainingDays,
  getPlanById,
  getRemainingDays,
  LICENSE_PLAN_LIST,
} from '../utils/license.ts';

export interface LandlordLicenseUpdatePayload {
  planId: LicensePlanId;
  monthlyPriceUsd: number;
  graceDays: number;
  paymentMessage: string;
  status: LicenseStatus;
  expiresAtIso: string;
}

interface LandlordLicenseControlViewProps {
  landlordEmail: string;
  license: LicenseState;
  effectiveStatus: EffectiveLicenseStatus;
  occupiedSlots: number;
  managerProfile: ManagerProfile | null;
  onSaveLicense: (payload: LandlordLicenseUpdatePayload) => Promise<void>;
  onUpdateLandlordCredentials: (payload: {
    email: string;
    newPassword: string;
  }) => Promise<void>;
  onResetManagerOpen: () => Promise<void>;
  onAssignManagerTempPassword: (payload: {
    email: string;
    tempPassword?: string;
  }) => Promise<{ email: string; tempPassword: string }>;
  onWipeOperationalData: () => Promise<number>;
  onBackToApp: () => void;
  onLogoutLandlord: () => void;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function toDateTimeLocalValue(isoString: string): string {
  const parsed = Date.parse(isoString);
  const date = Number.isFinite(parsed) ? new Date(parsed) : new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function dateTimeLocalToIso(value: string): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toISOString();
}

export function LandlordLicenseControlView({
  landlordEmail,
  license,
  effectiveStatus,
  occupiedSlots,
  managerProfile,
  onSaveLicense,
  onUpdateLandlordCredentials,
  onResetManagerOpen,
  onAssignManagerTempPassword,
  onWipeOperationalData,
  onBackToApp,
  onLogoutLandlord,
}: LandlordLicenseControlViewProps) {
  const remainingDays = getRemainingDays(license);
  const graceRemainingDays = getGraceRemainingDays(license);
  const currentPlan = getPlanById(license.planId);

  const [selectedPlanId, setSelectedPlanId] = useState<LicensePlanId>(license.planId);
  const [monthlyPriceInput, setMonthlyPriceInput] = useState<string>(
    String(license.monthlyPriceUsd),
  );
  const [graceDaysInput, setGraceDaysInput] = useState<string>(
    String(license.graceDays ?? 0),
  );
  const [paymentMessageInput, setPaymentMessageInput] = useState<string>(
    license.paymentMessage ?? '',
  );
  const [selectedStatus, setSelectedStatus] = useState<LicenseStatus>(license.status);
  const [expiresDateTimeInput, setExpiresDateTimeInput] = useState<string>(() =>
    toDateTimeLocalValue(license.expiresAt),
  );
  const [customDaysInput, setCustomDaysInput] = useState<string>('10');

  const [isSaving, setIsSaving] = useState(false);
  const [isQuickActing, setIsQuickActing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Manager access reset / temp password state
  const existingManagerEmail =
    managerProfile &&
    !managerProfile.openAccess &&
    managerProfile.email &&
    managerProfile.email !== 'pendiente@configurar.local'
      ? managerProfile.email
      : '';
  const [mgrResetEmail, setMgrResetEmail] = useState(existingManagerEmail);
  const [mgrTempPassInput, setMgrTempPassInput] = useState('');
  const [isResettingMgrOpen, setIsResettingMgrOpen] = useState(false);
  const [isAssigningTempPass, setIsAssigningTempPass] = useState(false);
  const [mgrAccessError, setMgrAccessError] = useState<string | null>(null);
  const [mgrOpenSuccess, setMgrOpenSuccess] = useState<string | null>(null);
  const [issuedTempCreds, setIssuedTempCreds] = useState<{
    email: string;
    tempPassword: string;
  } | null>(null);
  const [copiedTempPass, setCopiedTempPass] = useState(false);

  // Operational data wipe confirmation state
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [isWipingData, setIsWipingData] = useState(false);
  const [wipeMessage, setWipeMessage] = useState<string | null>(null);

  // Landlord backdoor credential rotation state
  const [credEmail, setCredEmail] = useState(landlordEmail);
  const [credNewPassword, setCredNewPassword] = useState('');
  const [credConfirmPassword, setCredConfirmPassword] = useState('');
  const [showCredPassword, setShowCredPassword] = useState(false);
  const [isSavingCreds, setIsSavingCreds] = useState(false);
  const [credError, setCredError] = useState<string | null>(null);
  const [credSuccess, setCredSuccess] = useState<string | null>(null);

  useEffect(() => {
    setCredEmail(landlordEmail);
  }, [landlordEmail]);

  useEffect(() => {
    if (
      managerProfile &&
      !managerProfile.openAccess &&
      managerProfile.email &&
      managerProfile.email !== 'pendiente@configurar.local'
    ) {
      setMgrResetEmail(managerProfile.email);
    }
  }, [managerProfile]);

  useEffect(() => {
    setSelectedPlanId(license.planId);
    setMonthlyPriceInput(String(license.monthlyPriceUsd));
    setGraceDaysInput(String(license.graceDays ?? 0));
    setPaymentMessageInput(license.paymentMessage ?? '');
    setSelectedStatus(license.status);
    setExpiresDateTimeInput(toDateTimeLocalValue(license.expiresAt));
  }, [
    license.planId,
    license.monthlyPriceUsd,
    license.graceDays,
    license.paymentMessage,
    license.status,
    license.expiresAt,
  ]);

  const handlePlanChange = (nextPlanId: LicensePlanId) => {
    setSelectedPlanId(nextPlanId);
    const nextPlan = getPlanById(nextPlanId);
    setMonthlyPriceInput(String(nextPlan.monthlyPriceUsd));
    setError(null);
  };

  const handleAddDays = (daysToAdd: number) => {
    if (!Number.isFinite(daysToAdd) || daysToAdd <= 0) {
      setError('Ingresa una cantidad válida de días mayor a 0.');
      return;
    }
    const currentFormIso = dateTimeLocalToIso(expiresDateTimeInput);
    const currentFormMs = currentFormIso ? Date.parse(currentFormIso) : license.expiresAtMs;
    const baseMs = Math.max(Date.now(), currentFormMs, license.expiresAtMs);
    const targetIso = new Date(baseMs + daysToAdd * DAY_MS).toISOString();
    setExpiresDateTimeInput(toDateTimeLocalValue(targetIso));
    setSelectedStatus('active');
    setError(null);
  };

  const handleQuickStatusAction = async (targetStatus: LicenseStatus) => {
    setError(null);
    setIsQuickActing(true);
    try {
      const parsedPrice = Number.parseFloat(monthlyPriceInput);
      const safePrice =
        Number.isFinite(parsedPrice) && parsedPrice >= 1
          ? Number(parsedPrice.toFixed(2))
          : license.monthlyPriceUsd;
      const parsedGrace = Number.parseInt(graceDaysInput, 10);
      const safeGrace = Number.isFinite(parsedGrace)
        ? Math.max(0, Math.min(60, parsedGrace))
        : license.graceDays ?? 0;

      let targetExpiresIso = license.expiresAt;
      if (targetStatus === 'active') {
        const formIso = dateTimeLocalToIso(expiresDateTimeInput);
        const formMs = formIso ? Date.parse(formIso) : license.expiresAtMs;
        const effectiveMs = Math.max(formMs, license.expiresAtMs);
        if (effectiveMs <= Date.now()) {
          targetExpiresIso = new Date(Date.now() + 30 * DAY_MS).toISOString();
        } else {
          targetExpiresIso = new Date(effectiveMs).toISOString();
        }
      }

      await onSaveLicense({
        planId: selectedPlanId,
        monthlyPriceUsd: safePrice,
        graceDays: safeGrace,
        paymentMessage: paymentMessageInput.trim(),
        status: targetStatus,
        expiresAtIso: targetExpiresIso,
      });
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo aplicar el cambio de estado en Firestore.',
      );
    } finally {
      setIsQuickActing(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedPlan = getPlanById(selectedPlanId);
    if (parsedPlan.maxUsers < occupiedSlots) {
      setError(
        `Actualmente hay ${occupiedSlots} usuarios activos. No puedes reducir a ${parsedPlan.name} (máximo ${parsedPlan.maxUsers}).`,
      );
      return;
    }

    const parsedPrice = Number.parseFloat(monthlyPriceInput);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 1 || parsedPrice > 10000) {
      setError('Ingresa un monto mensual válido entre $1 y $10,000 USD.');
      return;
    }

    const parsedGrace = Number.parseInt(graceDaysInput, 10);
    if (!Number.isFinite(parsedGrace) || parsedGrace < 0 || parsedGrace > 60) {
      setError('Los días de gracia deben estar entre 0 y 60.');
      return;
    }

    const expiresAtIso = dateTimeLocalToIso(expiresDateTimeInput);
    if (!expiresAtIso) {
      setError('Selecciona una fecha y hora de expiración válidas.');
      return;
    }

    setIsSaving(true);
    try {
      await onSaveLicense({
        planId: selectedPlanId,
        monthlyPriceUsd: Number(parsedPrice.toFixed(2)),
        graceDays: parsedGrace,
        paymentMessage: paymentMessageInput.trim().slice(0, 600),
        status: selectedStatus,
        expiresAtIso,
      });
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo guardar la configuración en Firestore.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateCredentialsSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setCredError(null);
    setCredSuccess(null);

    const cleanEmail = credEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 160) {
      setCredError('Ingresa un correo electrónico válido para el arrendador.');
      return;
    }
    if (credNewPassword.length < 6 || credNewPassword.length > 128) {
      setCredError('La nueva contraseña debe tener entre 6 y 128 caracteres.');
      return;
    }
    if (credNewPassword !== credConfirmPassword) {
      setCredError('Las contraseñas nuevas no coinciden.');
      return;
    }

    setIsSavingCreds(true);
    try {
      await onUpdateLandlordCredentials({
        email: cleanEmail,
        newPassword: credNewPassword,
      });
      setCredNewPassword('');
      setCredConfirmPassword('');
      setCredSuccess(
        `Credenciales actualizadas en tiempo real (${cleanEmail}). Los próximos accesos usarán únicamente estos datos.`,
      );
    } catch (err) {
      setCredError(
        err instanceof Error && err.message
          ? err.message
          : 'No se pudieron actualizar las credenciales de arrendador.',
      );
    } finally {
      setIsSavingCreds(false);
    }
  };

  const handleGenerateLocalTempPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = new Uint8Array(8);
    window.crypto.getRandomValues(bytes);
    const partA = Array.from(bytes.slice(0, 4))
      .map((b) => chars[b % chars.length])
      .join('');
    const partB = Array.from(bytes.slice(4, 8))
      .map((b) => chars[b % chars.length])
      .join('');
    setMgrTempPassInput(`RB-${partA}-${partB}`);
    setMgrAccessError(null);
  };

  const handleResetManagerOpenClick = async () => {
    setMgrAccessError(null);
    setMgrOpenSuccess(null);
    setIssuedTempCreds(null);
    setIsResettingMgrOpen(true);
    try {
      await onResetManagerOpen();
      setMgrOpenSuccess(
        'Acceso del Manager dejado abierto. Al entrar nuevamente podrá configurar un nuevo correo y contraseña libremente.',
      );
    } catch (err) {
      setMgrAccessError(
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo dejar abierto el acceso del Manager.',
      );
    } finally {
      setIsResettingMgrOpen(false);
    }
  };

  const handleAssignTempPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMgrAccessError(null);
    setMgrOpenSuccess(null);
    setCopiedTempPass(false);

    const cleanEmail = mgrResetEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 160) {
      setMgrAccessError(
        'Ingresa un correo electrónico válido para asignar al Manager.',
      );
      return;
    }

    const cleanPass = mgrTempPassInput.trim();
    if (cleanPass && (cleanPass.length < 4 || cleanPass.length > 128)) {
      setMgrAccessError(
        'Si escribes una contraseña temporal manual debe tener al menos 4 caracteres (o déjala vacía para generarla automáticamente).',
      );
      return;
    }

    setIsAssigningTempPass(true);
    try {
      const result = await onAssignManagerTempPassword({
        email: cleanEmail,
        tempPassword: cleanPass || undefined,
      });
      setIssuedTempCreds(result);
      setMgrTempPassInput('');
    } catch (err) {
      setMgrAccessError(
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo asignar la contraseña temporal al Manager.',
      );
    } finally {
      setIsAssigningTempPass(false);
    }
  };

  const handleCopyTempPassword = async () => {
    if (!issuedTempCreds) {
      return;
    }
    try {
      await navigator.clipboard.writeText(issuedTempCreds.tempPassword);
      setCopiedTempPass(true);
      window.setTimeout(() => setCopiedTempPass(false), 2500);
    } catch {
      setMgrAccessError(
        'No se pudo copiar automáticamente; selecciona y copia la contraseña temporal manualmente.',
      );
    }
  };

  const handleConfirmWipeOperational = async () => {
    setWipeMessage(null);
    setError(null);
    setIsWipingData(true);
    try {
      const deletedCount = await onWipeOperationalData();
      setConfirmWipe(false);
      setWipeMessage(
        `Limpieza completada: ${deletedCount} registros operativos eliminados y cupo reiniciado a 0. Tu puerta trasera y ajustes maestros siguen intactos.`,
      );
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo completar la limpieza de datos operativos.',
      );
    } finally {
      setIsWipingData(false);
    }
  };

  const previewIso = dateTimeLocalToIso(expiresDateTimeInput);

  return (
    <div className="space-y-6">
      {/* Cabecera Exclusiva del Arrendador */}
      <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_6px_rgba(45,35,75,0.06)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-[var(--app-radius-control)] bg-[var(--app-accent-soft)] text-[var(--app-accent-ink)] flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] px-2 py-0.5 rounded-md">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Modo Arrendador · {landlordEmail}
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#1E1B2E]">
              Control de Licencia
            </h1>
            <p className="text-xs text-[#6A637E]">
              Administra la vigencia, estado operativo, días de gracia y condiciones de cobro en tiempo real en Firestore.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onBackToApp}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#4A445E] bg-[var(--app-surface-pill)] hover:bg-[var(--app-accent-soft)] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Volver a la app
          </button>
          <button
            type="button"
            onClick={onLogoutLandlord}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#9C3D38] bg-[#FCECEB] hover:bg-[#F8DCDA] border border-[#F2CCC9] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Cerrar sesión Arrendador
          </button>
        </div>
      </div>

      {/* Estado Actual y Acciones Inmediatas */}
      <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-6 shadow-[0_1px_4px_rgba(45,35,75,0.04)] space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--app-border-subtle)] pb-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6A637E]">
                Estado en Firestore
              </span>
              {effectiveStatus === 'active' && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#21634C] bg-[#E3F3EC] border border-[#C3E6D6] px-2.5 py-0.5 rounded-lg">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  {formatLicenseStatusLabel(effectiveStatus)}
                </span>
              )}
              {effectiveStatus === 'grace' && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8C5812] bg-[#FDF3E3] border border-[#F3DAB2] px-2.5 py-0.5 rounded-lg">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  {formatLicenseStatusLabel(effectiveStatus)}
                </span>
              )}
              {(effectiveStatus === 'expired' || effectiveStatus === 'suspended') && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#9C3D38] bg-[#FCECEB] border border-[#F2CCC9] px-2.5 py-0.5 rounded-lg">
                  <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                  {formatLicenseStatusLabel(effectiveStatus)}
                </span>
              )}
            </div>

            <div className="font-display text-lg sm:text-xl font-bold text-[#1E1B2E]">
              {currentPlan.name} · ${license.monthlyPriceUsd} USD/mes ·{' '}
              <span className="font-mono">{occupiedSlots}/{license.maxUsers}</span> usuarios
            </div>
            <div className="text-xs text-[#4A445E] font-mono">
              Expira (expiresAt): <strong className="text-[#1E1B2E]">{formatDateTimeFull(license.expiresAt)}</strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isQuickActing || isSaving}
              onClick={() => void handleQuickStatusAction('active')}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#FCFBF8] bg-[#21634C] hover:bg-[#194F3C] disabled:opacity-60 rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
            >
              {isQuickActing ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <PlayCircle className="w-4 h-4" aria-hidden="true" />
              )}
              Activar ahora
            </button>
            <button
              type="button"
              disabled={isQuickActing || isSaving}
              onClick={() => void handleQuickStatusAction('suspended')}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#FCFBF8] bg-[#9C3D38] hover:bg-[#822F2B] disabled:opacity-60 rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
            >
              {isQuickActing ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <PauseCircle className="w-4 h-4" aria-hidden="true" />
              )}
              Suspender ahora
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="bg-[var(--app-surface-muted)] border border-[var(--app-border-subtle)] rounded-[var(--app-radius-control)] p-3.5 space-y-1">
            <span className="text-[11px] font-medium text-[#6A637E]">Tiempo Restante</span>
            <div
              className={`font-mono tabular-nums text-base font-bold ${
                effectiveStatus === 'active'
                  ? 'text-[#21634C]'
                  : effectiveStatus === 'grace'
                    ? 'text-[#8C5812]'
                    : 'text-[#9C3D38]'
              }`}
            >
              {effectiveStatus === 'suspended'
                ? 'Suspendida manualmente'
                : effectiveStatus === 'grace'
                  ? `Gracia: ${graceRemainingDays} ${graceRemainingDays === 1 ? 'día' : 'días'}`
                  : remainingDays > 0
                    ? `${remainingDays} ${remainingDays === 1 ? 'día restante' : 'días restantes'}`
                    : 'Expirada (0 días)'}
            </div>
          </div>

          <div className="bg-[var(--app-surface-muted)] border border-[var(--app-border-subtle)] rounded-[var(--app-radius-control)] p-3.5 space-y-1">
            <span className="text-[11px] font-medium text-[#6A637E]">Cobro y Gracia Configurados</span>
            <div className="font-mono tabular-nums text-base font-bold text-[#1E1B2E]">
              ${license.monthlyPriceUsd} USD/mes · {license.graceDays ?? 0}d gracia
            </div>
          </div>

          <div className="bg-[var(--app-surface-muted)] border border-[var(--app-border-subtle)] rounded-[var(--app-radius-control)] p-3.5 space-y-1">
            <span className="text-[11px] font-medium text-[#6A637E] inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              Cupo de Usuarios
            </span>
            <div className="font-mono tabular-nums text-base font-bold text-[#1E1B2E]">
              {occupiedSlots} / {license.maxUsers} usuarios activos
            </div>
          </div>
        </div>
      </div>

      {/* Formulario Completo de Vigencia, Renovación y Cobro */}
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Bloque 1: Renovación y Expiración */}
        <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-6 shadow-[0_1px_4px_rgba(45,35,75,0.04)] space-y-4">
          <div className="flex items-center gap-2 border-b border-[var(--app-border-subtle)] pb-3">
            <CalendarClock className="w-4 h-4 text-[var(--app-accent-ink)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#1E1B2E]">
              Renovación Rápida, Fecha de Expiración y Estado
            </h2>
          </div>

          {/* Botones rápidos de renovación */}
          <div className="space-y-2.5">
            <span className="block text-xs font-semibold text-[#4A445E]">
              Sumar días a la vigencia actual
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleAddDays(15)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#21634C] bg-[#E3F3EC] hover:bg-[#D1EBDF] border border-[#C3E6D6] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                +15 días
              </button>
              <button
                type="button"
                onClick={() => handleAddDays(30)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] hover:opacity-90 border border-[var(--app-border)] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                +30 días
              </button>
              <button
                type="button"
                onClick={() => handleAddDays(60)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#4A445E] bg-[var(--app-surface-pill)] hover:bg-[var(--app-accent-soft)] border border-[var(--app-border)] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                +60 días
              </button>

              <div className="flex items-center gap-1.5 sm:ml-2">
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={customDaysInput}
                  onChange={(e) => setCustomDaysInput(e.target.value)}
                  aria-label="Días personalizados a sumar"
                  className="w-20 min-h-[42px] px-2.5 py-1.5 text-sm font-mono text-[#1E1B2E] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
                />
                <button
                  type="button"
                  onClick={() => handleAddDays(Number.parseInt(customDaysInput, 10))}
                  className="min-h-[42px] px-3 py-2 text-xs font-semibold text-[#1E1B2E] bg-[var(--app-surface-pill)] hover:bg-[var(--app-accent-soft)] border border-[var(--app-border)] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
                >
                  Sumar días
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="landlord-expires-datetime"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Fecha y hora exacta de expiración (expiresAt)
              </label>
              <input
                id="landlord-expires-datetime"
                type="datetime-local"
                value={expiresDateTimeInput}
                onChange={(e) => {
                  setExpiresDateTimeInput(e.target.value);
                  setError(null);
                }}
                className="w-full min-h-[46px] px-3.5 py-2 text-sm font-mono text-[#1E1B2E] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              />
              {previewIso && (
                <p className="text-[11px] font-mono text-[#6A637E]">
                  Nueva expiración programada: {formatDateTimeFull(previewIso)}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="landlord-status-select"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Estado de la licencia
              </label>
              <select
                id="landlord-status-select"
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value as LicenseStatus);
                  setError(null);
                }}
                className="w-full min-h-[46px] px-3.5 py-2 text-sm font-medium text-[#1E1B2E] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              >
                <option value="active">Activa (usa expiresAt + días de gracia)</option>
                <option value="expired">Vencida / Bloqueada inmediatamente</option>
                <option value="suspended">Suspendida inmediatamente</option>
              </select>
            </div>
          </div>
        </div>

        {/* Bloque 2: Cobro Mensual, Días de Gracia y Mensaje de Pago */}
        <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-6 shadow-[0_1px_4px_rgba(45,35,75,0.04)] space-y-4">
          <div className="flex items-center gap-2 border-b border-[var(--app-border-subtle)] pb-3">
            <DollarSign className="w-4 h-4 text-[var(--app-accent-ink)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#1E1B2E]">
              Configuración de Cobro Mensual, Gracia y Datos de Pago
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="landlord-plan-select"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Plan y límite de usuarios
              </label>
              <select
                id="landlord-plan-select"
                value={selectedPlanId}
                onChange={(e) => handlePlanChange(e.target.value as LicensePlanId)}
                className="w-full min-h-[46px] px-3.5 py-2 text-sm font-medium text-[#1E1B2E] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              >
                {LICENSE_PLAN_LIST.map((plan) => (
                  <option
                    key={plan.id}
                    value={plan.id}
                    disabled={plan.maxUsers < occupiedSlots}
                  >
                    {plan.shortName} · Hasta {plan.maxUsers} usuarios (${plan.monthlyPriceUsd}/mes base)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="landlord-monthly-price"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Monto mensual a cobrar (USD)
              </label>
              <input
                id="landlord-monthly-price"
                type="number"
                min={1}
                max={10000}
                step="0.5"
                value={monthlyPriceInput}
                onChange={(e) => {
                  setMonthlyPriceInput(e.target.value);
                  setError(null);
                }}
                className="w-full min-h-[46px] px-3.5 py-2 text-sm font-mono text-[#1E1B2E] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="landlord-grace-days"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Días de gracia tras expirar (0 - 60)
              </label>
              <input
                id="landlord-grace-days"
                type="number"
                min={0}
                max={60}
                value={graceDaysInput}
                onChange={(e) => {
                  setGraceDaysInput(e.target.value);
                  setError(null);
                }}
                className="w-full min-h-[46px] px-3.5 py-2 text-sm font-mono text-[#1E1B2E] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="landlord-payment-message"
              className="block text-xs font-semibold text-[#4A445E] flex items-center gap-1.5"
            >
              <MessageSquareText className="w-3.5 h-3.5 text-[var(--app-accent-ink)]" aria-hidden="true" />
              Mensaje y datos de pago visibles para el cliente (periodo de gracia / vencimiento)
            </label>
            <textarea
              id="landlord-payment-message"
              rows={3}
              maxLength={600}
              value={paymentMessageInput}
              onChange={(e) => {
                setPaymentMessageInput(e.target.value);
                setError(null);
              }}
              placeholder="Ej. Tu mensualidad es de $15 USD. Paga por Zelle a suarezluisdavid052@gmail.com o envía comprobante por WhatsApp para renovar tu licencia."
              className="w-full px-3.5 py-2.5 text-sm text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
            />
            <div className="flex items-center justify-between text-[11px] text-[#6A637E]">
              <span>
                Este aviso aparece automáticamente en la pantalla del Manager y usuarios cuando toque pagar o la licencia venza.
              </span>
              <span className="font-mono">{paymentMessageInput.length}/600</span>
            </div>
          </div>

          {paymentMessageInput.trim() && (
            <div className="bg-[#FDF3E3] border border-[#F3DAB2] rounded-[var(--app-radius-control)] p-3.5 flex items-start gap-2.5 text-xs text-[#4E3511]">
              <AlertTriangle className="w-4 h-4 text-[#8C5812] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5">
                <div className="font-bold text-[#6E440C]">
                  Vista previa del aviso de cobro (${monthlyPriceInput || license.monthlyPriceUsd} USD/mes)
                </div>
                <p className="leading-relaxed whitespace-pre-line">
                  {paymentMessageInput.trim()}
                </p>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded-[var(--app-radius-control)] bg-[#FCECEB] border border-[#F2CCC9] text-xs text-[#9C3D38]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-3 pt-2">
            <button
              type="submit"
              disabled={isSaving || isQuickActing}
              className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-[var(--app-accent-contrast)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] disabled:opacity-60 rounded-[var(--app-radius-control)] transition-colors cursor-pointer active:scale-[0.99]"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="w-4 h-4" aria-hidden="true" />
              )}
              {isSaving
                ? 'Guardando en Firestore...'
                : 'Guardar Cambios en Tiempo Real'}
            </button>
          </div>
        </div>
      </form>

      {/* Bloque 3: Credenciales de Arrendador (puerta trasera) */}
      <form
        onSubmit={handleUpdateCredentialsSubmit}
        className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-6 shadow-[0_1px_4px_rgba(45,35,75,0.04)] space-y-4"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--app-border-subtle)] pb-3">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[var(--app-accent-ink)]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[#1E1B2E]">
                Credenciales de Arrendador
              </h2>
              <p className="text-[11px] text-[#6A637E]">
                Cambia el correo y la contraseña de acceso a esta ventana oculta de Control de Licencia en tiempo real.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="landlord-cred-email"
              className="block text-xs font-semibold text-[#4A445E]"
            >
              Correo de acceso del arrendador
            </label>
            <input
              id="landlord-cred-email"
              type="email"
              autoComplete="email"
              value={credEmail}
              onChange={(e) => {
                setCredEmail(e.target.value);
                setCredError(null);
                setCredSuccess(null);
              }}
              placeholder="correo@ejemplo.com"
              className="w-full min-h-[46px] px-3.5 py-2 text-sm text-[#1E1B2E] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="landlord-cred-password"
              className="block text-xs font-semibold text-[#4A445E]"
            >
              Nueva contraseña (mín. 6 caracteres)
            </label>
            <div className="relative">
              <input
                id="landlord-cred-password"
                type={showCredPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={credNewPassword}
                onChange={(e) => {
                  setCredNewPassword(e.target.value);
                  setCredError(null);
                  setCredSuccess(null);
                }}
                placeholder="••••••••"
                className="w-full min-h-[46px] pl-3.5 pr-12 py-2 text-sm text-[#1E1B2E] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              />
              <button
                type="button"
                onClick={() => setShowCredPassword((prev) => !prev)}
                aria-label={showCredPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6A637E] hover:text-[#1E1B2E] cursor-pointer"
              >
                {showCredPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="landlord-cred-confirm"
              className="block text-xs font-semibold text-[#4A445E]"
            >
              Confirmar nueva contraseña
            </label>
            <input
              id="landlord-cred-confirm"
              type={showCredPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={credConfirmPassword}
              onChange={(e) => {
                setCredConfirmPassword(e.target.value);
                setCredError(null);
                setCredSuccess(null);
              }}
              placeholder="Repite la nueva contraseña"
              className="w-full min-h-[46px] px-3.5 py-2 text-sm text-[#1E1B2E] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
            />
          </div>
        </div>

        {credError && (
          <div
            role="alert"
            className="flex items-start gap-2 p-3 rounded-[var(--app-radius-control)] bg-[#FCECEB] border border-[#F2CCC9] text-xs text-[#9C3D38]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{credError}</span>
          </div>
        )}

        {credSuccess && (
          <div
            role="status"
            className="flex items-start gap-2 p-3 rounded-[var(--app-radius-control)] bg-[#E3F3EC] border border-[#C3E6D6] text-xs text-[#21634C]"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{credSuccess}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-3 pt-1">
          <button
            type="submit"
            disabled={isSavingCreds || isSaving || isQuickActing}
            className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#1E1B2E] bg-[var(--app-surface-pill)] hover:bg-[var(--app-accent-soft)] border border-[var(--app-border)] disabled:opacity-60 rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
          >
            {isSavingCreds ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <KeyRound className="w-4 h-4" aria-hidden="true" />
            )}
            {isSavingCreds
              ? 'Actualizando credenciales...'
              : 'Actualizar Credenciales de Arrendador'}
          </button>
        </div>
      </form>

      {/* Bloque 4: Restablecer / Desbloquear acceso del Manager */}
      <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-6 shadow-[0_1px_4px_rgba(45,35,75,0.04)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--app-border-subtle)] pb-3.5">
          <div className="flex items-start gap-2.5">
            <UserCog className="w-4 h-4 text-[var(--app-accent-ink)] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[#1E1B2E]">
                Restablecer / Desbloquear acceso del Manager
              </h2>
              <p className="text-[11px] text-[#6A637E] mt-0.5">
                Si el Manager olvidó su contraseña o necesitas entregar acceso nuevo, deja el acceso abierto o asígnale una contraseña temporal.
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg border shrink-0 ${
              !managerProfile || managerProfile.openAccess
                ? 'text-[#21634C] bg-[#E3F3EC] border-[#C3E6D6]'
                : managerProfile.mustChangePassword
                  ? 'text-[#8C5812] bg-[#FDF3E3] border-[#F3DAB2]'
                  : 'text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] border-[var(--app-border)]'
            }`}
          >
            {!managerProfile || managerProfile.openAccess
              ? 'Acceso abierto (libre)'
              : managerProfile.mustChangePassword
                ? `Temp. activa · ${managerProfile.email}`
                : `Configurado · ${managerProfile.email}`}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Opción A: Dejar abierto para crear nueva */}
          <div className="bg-[var(--app-surface-muted)] border border-[var(--app-border-subtle)] rounded-[var(--app-radius-control)] p-4 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E1B2E]">
                <Unlock className="w-3.5 h-3.5 text-[#21634C]" aria-hidden="true" />
                Opción A · Dejar abierto para crear nueva
              </div>
              <p className="text-xs text-[#6A637E] leading-relaxed">
                Borra la contraseña actual del Manager y libera el bloqueo inicial. Al abrir la app, el Manager verá el formulario libre para definir su propio correo y contraseña desde cero.
              </p>
            </div>

            <button
              type="button"
              disabled={isResettingMgrOpen || isAssigningTempPass}
              onClick={() => void handleResetManagerOpenClick()}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#FCFBF8] bg-[#21634C] hover:bg-[#194F3C] disabled:opacity-60 rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
            >
              {isResettingMgrOpen ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Unlock className="w-4 h-4" aria-hidden="true" />
              )}
              {isResettingMgrOpen
                ? 'Abriendo acceso...'
                : 'Dejar abierto para crear nueva'}
            </button>
          </div>

          {/* Opción B: Asignar contraseña temporal */}
          <form
            onSubmit={handleAssignTempPasswordSubmit}
            className="bg-[var(--app-surface-muted)] border border-[var(--app-border-subtle)] rounded-[var(--app-radius-control)] p-4 space-y-3"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E1B2E]">
                <KeyRound className="w-3.5 h-3.5 text-[var(--app-accent-ink)]" aria-hidden="true" />
                Opción B · Asignar contraseña temporal
              </div>
              <p className="text-xs text-[#6A637E] leading-relaxed">
                Genera o define una clave temporal para que el Manager inicie sesión y luego la cambie dentro de su panel.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="space-y-1">
                <label
                  htmlFor="mgr-temp-email"
                  className="block text-[11px] font-semibold text-[#4A445E]"
                >
                  Correo del Manager
                </label>
                <input
                  id="mgr-temp-email"
                  type="email"
                  value={mgrResetEmail}
                  onChange={(e) => {
                    setMgrResetEmail(e.target.value);
                    setMgrAccessError(null);
                  }}
                  placeholder="manager@empresa.com"
                  className="w-full min-h-[42px] px-3 py-1.5 text-xs text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="mgr-temp-password"
                  className="block text-[11px] font-semibold text-[#4A445E]"
                >
                  Contraseña temporal (vacía = generar automáticamente)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="mgr-temp-password"
                    type="text"
                    value={mgrTempPassInput}
                    onChange={(e) => {
                      setMgrTempPassInput(e.target.value);
                      setMgrAccessError(null);
                    }}
                    placeholder="Ej. RB-8X4M-92KP"
                    className="flex-1 min-h-[42px] px-3 py-1.5 text-xs font-mono text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
                  />
                  <button
                    type="button"
                    onClick={handleGenerateLocalTempPassword}
                    className="min-h-[42px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#1E1B2E] bg-white hover:bg-[var(--app-accent-soft)] border border-[var(--app-border)] rounded-[var(--app-radius-control)] transition-colors cursor-pointer shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    Generar
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isAssigningTempPass || isResettingMgrOpen}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[var(--app-accent-contrast)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] disabled:opacity-60 rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
            >
              {isAssigningTempPass ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <KeyRound className="w-4 h-4" aria-hidden="true" />
              )}
              {isAssigningTempPass
                ? 'Asignando clave...'
                : 'Asignar contraseña temporal'}
            </button>
          </form>
        </div>

        {mgrAccessError && (
          <div
            role="alert"
            className="flex items-start gap-2 p-3 rounded-[var(--app-radius-control)] bg-[#FCECEB] border border-[#F2CCC9] text-xs text-[#9C3D38]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{mgrAccessError}</span>
          </div>
        )}

        {mgrOpenSuccess && (
          <div
            role="status"
            className="flex items-start gap-2 p-3 rounded-[var(--app-radius-control)] bg-[#E3F3EC] border border-[#C3E6D6] text-xs text-[#21634C]"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{mgrOpenSuccess}</span>
          </div>
        )}

        {issuedTempCreds && (
          <div
            role="status"
            className="bg-[#E3F3EC] border border-[#C3E6D6] rounded-[var(--app-radius-control)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-1 text-xs text-[#1A4E3C]">
              <div className="font-bold">
                Contraseña temporal lista para entregar al Manager
              </div>
              <div className="font-mono">
                Correo: <strong>{issuedTempCreds.email}</strong>
              </div>
              <div className="font-mono text-sm">
                Clave temporal: <strong className="bg-white/80 px-2 py-0.5 rounded border border-[#C3E6D6]">{issuedTempCreds.tempPassword}</strong>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyTempPassword()}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#FCFBF8] bg-[#21634C] hover:bg-[#194F3C] rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedTempPass ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {copiedTempPass ? '¡Copiado!' : 'Copiar'}
            </button>
          </div>
        )}
      </div>

      {/* Bloque 5: Limpieza operativa de la app conservando puerta trasera */}
      <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-[#1E1B2E] inline-flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-[#9C3D38]" aria-hidden="true" />
              Limpieza Total de Datos Operativos
            </h2>
            <p className="text-xs text-[#6A637E]">
              Elimina órdenes, retiros, deudas, usuarios e invitaciones dejando todos los contadores en cero, sin borrar tus credenciales de Arrendador ni la licencia maestra.
            </p>
          </div>

          {!confirmWipe ? (
            <button
              type="button"
              disabled={isWipingData}
              onClick={() => {
                setConfirmWipe(true);
                setWipeMessage(null);
              }}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#9C3D38] bg-[#FCECEB] hover:bg-[#F8DCDA] border border-[#F2CCC9] rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Dejar datos en cero
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isWipingData}
                onClick={() => void handleConfirmWipeOperational()}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#FCFBF8] bg-[#9C3D38] hover:bg-[#7F2E2A] disabled:opacity-60 rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
              >
                {isWipingData ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {isWipingData ? 'Limpiando...' : 'Confirmar limpieza'}
              </button>
              <button
                type="button"
                disabled={isWipingData}
                onClick={() => setConfirmWipe(false)}
                className="min-h-[42px] px-3 py-2 text-xs font-semibold text-[#4A445E] bg-[var(--app-surface-pill)] hover:bg-[var(--app-accent-soft)] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>

        {wipeMessage && (
          <div
            role="status"
            className="flex items-start gap-2 p-3 rounded-[var(--app-radius-control)] bg-[#E3F3EC] border border-[#C3E6D6] text-xs text-[#21634C]"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{wipeMessage}</span>
          </div>
        )}
      </div>
    </div>
  );
}
