import type {
  EffectiveLicenseStatus,
  LicensePlanDefinition,
  LicensePlanId,
  LicenseState,
  LicenseStatus,
} from '../types.ts';

export const LICENSE_PLANS: Record<LicensePlanId, LicensePlanDefinition> = {
  basic: {
    id: 'basic',
    name: 'Licencia Básica',
    shortName: 'Básica',
    maxUsers: 3,
    monthlyPriceUsd: 10,
    description: 'Ideal para equipos iniciales de hasta 3 operadores o clientes.',
  },
  intermediate: {
    id: 'intermediate',
    name: 'Licencia Intermedia',
    shortName: 'Intermedia',
    maxUsers: 6,
    monthlyPriceUsd: 15,
    description: 'Para operaciones en crecimiento con hasta 6 usuarios activos.',
  },
  advanced: {
    id: 'advanced',
    name: 'Licencia Avanzada',
    shortName: 'Avanzada',
    maxUsers: 10,
    monthlyPriceUsd: 20,
    description: 'Máxima capacidad mensual para equipos de hasta 10 usuarios.',
  },
};

export const LICENSE_PLAN_LIST: LicensePlanDefinition[] = [
  LICENSE_PLANS.basic,
  LICENSE_PLANS.intermediate,
  LICENSE_PLANS.advanced,
];

export const DEFAULT_LICENSE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export function getPlanById(planId: LicensePlanId): LicensePlanDefinition {
  return LICENSE_PLANS[planId] ?? LICENSE_PLANS.basic;
}

export function pickPlanForUserCount(userCount: number): LicensePlanDefinition {
  if (userCount <= 3) return LICENSE_PLANS.basic;
  if (userCount <= 6) return LICENSE_PLANS.intermediate;
  return LICENSE_PLANS.advanced;
}

export function createDefaultLicense(activeUserCount = 3): LicenseState {
  const nowMs = Date.now();
  const expiresAtMs = nowMs + DEFAULT_LICENSE_DAYS * DAY_MS;
  const plan = pickPlanForUserCount(activeUserCount);
  const nowIso = new Date(nowMs).toISOString();

  return {
    planId: plan.id,
    planName: plan.name,
    maxUsers: plan.maxUsers,
    monthlyPriceUsd: plan.monthlyPriceUsd,
    activeUserCount: Math.max(0, activeUserCount),
    status: 'active',
    graceDays: 3,
    paymentMessage: '',
    activatedAt: nowIso,
    expiresAt: new Date(expiresAtMs).toISOString(),
    expiresAtMs,
    masterConfigured: false,
    updatedAt: nowIso,
  };
}

export function normalizeLicenseState(raw: unknown): LicenseState {
  const fallback = createDefaultLicense(3);
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }
  const obj = raw as Partial<LicenseState>;
  const planId: LicensePlanId =
    obj.planId === 'intermediate' || obj.planId === 'advanced'
      ? obj.planId
      : 'basic';
  const plan = getPlanById(planId);

  const parsedExpiresIso =
    typeof obj.expiresAt === 'string' ? Date.parse(obj.expiresAt) : Number.NaN;
  const expiresAtMs =
    typeof obj.expiresAtMs === 'number' && Number.isFinite(obj.expiresAtMs)
      ? obj.expiresAtMs
      : Number.isFinite(parsedExpiresIso)
        ? parsedExpiresIso
        : fallback.expiresAtMs;

  const expiresAt =
    typeof obj.expiresAt === 'string' && Number.isFinite(parsedExpiresIso)
      ? obj.expiresAt
      : new Date(expiresAtMs).toISOString();

  const status: LicenseStatus =
    obj.status === 'expired' || obj.status === 'suspended'
      ? obj.status
      : 'active';

  const monthlyPriceUsd =
    typeof obj.monthlyPriceUsd === 'number' &&
    Number.isFinite(obj.monthlyPriceUsd) &&
    obj.monthlyPriceUsd >= 1 &&
    obj.monthlyPriceUsd <= 10000
      ? Number(obj.monthlyPriceUsd.toFixed(2))
      : plan.monthlyPriceUsd;

  const graceDays =
    typeof obj.graceDays === 'number' && Number.isFinite(obj.graceDays)
      ? Math.max(0, Math.min(60, Math.floor(obj.graceDays)))
      : 0;

  const paymentMessage =
    typeof obj.paymentMessage === 'string'
      ? obj.paymentMessage.trim().slice(0, 600)
      : '';

  return {
    planId: plan.id,
    planName:
      typeof obj.planName === 'string' && obj.planName.trim()
        ? obj.planName
        : plan.name,
    maxUsers: plan.maxUsers,
    monthlyPriceUsd,
    activeUserCount:
      typeof obj.activeUserCount === 'number' && obj.activeUserCount >= 0
        ? obj.activeUserCount
        : fallback.activeUserCount,
    status,
    graceDays,
    paymentMessage,
    activatedAt:
      typeof obj.activatedAt === 'string' && obj.activatedAt
        ? obj.activatedAt
        : fallback.activatedAt,
    expiresAt,
    expiresAtMs,
    masterConfigured: Boolean(obj.masterConfigured),
    lastAuditId: typeof obj.lastAuditId === 'string' ? obj.lastAuditId : undefined,
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt
        ? obj.updatedAt
        : fallback.updatedAt,
  };
}

export function getEffectiveExpiresAtMs(license: LicenseState): number {
  const parsedIsoMs = Date.parse(license.expiresAt);
  return Number.isFinite(parsedIsoMs)
    ? Math.min(license.expiresAtMs, parsedIsoMs)
    : license.expiresAtMs;
}

export function getEffectiveLicenseStatus(
  license: LicenseState,
  nowMs = Date.now(),
): EffectiveLicenseStatus {
  if (license.status === 'suspended') {
    return 'suspended';
  }
  if (license.status === 'expired') {
    return 'expired';
  }

  const effectiveExpMs = getEffectiveExpiresAtMs(license);
  if (nowMs < effectiveExpMs) {
    return 'active';
  }

  const graceDays = Math.max(0, Math.min(60, Math.floor(license.graceDays ?? 0)));
  if (graceDays > 0 && nowMs < effectiveExpMs + graceDays * DAY_MS) {
    return 'grace';
  }

  return 'expired';
}

export function isLicenseStatusOperational(status: EffectiveLicenseStatus): boolean {
  return status === 'active' || status === 'grace';
}

export function getRemainingDays(
  license: LicenseState,
  nowMs = Date.now(),
): number {
  const effectiveExpMs = getEffectiveExpiresAtMs(license);
  const diff = effectiveExpMs - nowMs;
  if (diff <= 0) {
    return 0;
  }
  return Math.ceil(diff / DAY_MS);
}

export function getGraceRemainingDays(
  license: LicenseState,
  nowMs = Date.now(),
): number {
  const effectiveExpMs = getEffectiveExpiresAtMs(license);
  const graceDays = Math.max(0, Math.min(60, Math.floor(license.graceDays ?? 0)));
  if (graceDays <= 0 || nowMs < effectiveExpMs) {
    return 0;
  }
  const diff = effectiveExpMs + graceDays * DAY_MS - nowMs;
  if (diff <= 0) {
    return 0;
  }
  return Math.ceil(diff / DAY_MS);
}

export function getRecommendedUpgradeMessage(maxUsers: number): string {
  if (maxUsers <= 3) {
    return 'Amplía tu plan de 3 a 6 usuarios por $15 USD/mes (Licencia Intermedia) o hasta 10 usuarios por $20 USD/mes (Licencia Avanzada).';
  }
  if (maxUsers <= 6) {
    return 'Amplía tu plan de 6 a 10 usuarios por $20 USD/mes (Licencia Avanzada).';
  }
  return 'Has alcanzado la capacidad máxima de 10 usuarios de la Licencia Avanzada.';
}

export function formatLicenseStatusLabel(status: EffectiveLicenseStatus): string {
  switch (status) {
    case 'active':
      return 'Activa';
    case 'grace':
      return 'En Periodo de Gracia';
    case 'suspended':
      return 'Suspendida';
    case 'expired':
      return 'Vencida / Bloqueada';
  }
}

export function formatLicenseSummaryBadge(license: LicenseState): string {
  const plan = getPlanById(license.planId);
  return `${plan.shortName} · Hasta ${plan.maxUsers} usuarios · $${license.monthlyPriceUsd}/mes`;
}
