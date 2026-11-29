import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore/lite';
import { createInitialState } from '../data/initialData.ts';
import type {
  AppThemeSettings,
  ClientUser,
  InviteToken,
  LicensePlanId,
  LicenseState,
  LicenseStatus,
  ManagerProfile,
  RemittanceOrder,
  UserNotification,
  WithdrawalOrder,
} from '../types.ts';
import { generateSalt, hashPassword, verifyPassword } from '../utils/crypto.ts';
import { formatCup, formatDateTimeFull, formatUsd } from '../utils/formatters.ts';
import {
  createDefaultLicense,
  getEffectiveLicenseStatus,
  getPlanById,
  normalizeLicenseState,
} from '../utils/license.ts';
import { DEFAULT_THEME, normalizeThemeSettings } from '../utils/theme.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';

export interface CloudAppConfig {
  exchangeRate: number;
  theme: AppThemeSettings;
  seeded?: boolean;
  updatedAt: string;
}

const BUSINESS_INVITE_ERRORS = new Set([
  'INVITE_NOT_FOUND',
  'INVITE_ALREADY_USED',
  'INVITE_REVOKED',
  'USERNAME_TAKEN',
  'INVALID_USERNAME',
  'LICENSE_EXPIRED',
  'LICENSE_SUSPENDED',
  'USER_LIMIT_REACHED',
]);

const MASTER_PROOF_DOMAIN = 'rb_master_v1';

type SyncScope =
  | 'app_config'
  | 'license'
  | 'manager_auth'
  | 'manager_collections'
  | 'user_collections'
  | 'invites';

const syncListeners = new Map<SyncScope, Set<() => void>>();

function subscribeSyncTrigger(scope: SyncScope, fn: () => void): () => void {
  let set = syncListeners.get(scope);
  if (!set) {
    set = new Set();
    syncListeners.set(scope, set);
  }
  set.add(fn);
  return () => {
    set?.delete(fn);
  };
}

function emitCloudSync(...scopes: SyncScope[]): void {
  for (const scope of scopes) {
    const set = syncListeners.get(scope);
    if (!set) continue;
    for (const fn of set) {
      fn();
    }
  }
}

function createPolledSubscription(
  scope: SyncScope,
  intervalMs: number,
  fetcher: () => Promise<void>,
  onError?: (wrappedErr: unknown) => void,
): () => void {
  let active = true;
  let inFlight = false;

  const runFetch = () => {
    if (!active || inFlight) {
      return;
    }
    inFlight = true;
    void fetcher()
      .catch((err) => {
        if (active) {
          onError?.(err);
        }
      })
      .finally(() => {
        inFlight = false;
      });
  };

  runFetch();

  const timer =
    typeof window !== 'undefined'
      ? window.setInterval(() => {
          if (
            typeof document === 'undefined' ||
            document.visibilityState !== 'hidden'
          ) {
            runFetch();
          }
        }, intervalMs)
      : null;

  const handleResume = () => {
    if (
      typeof document === 'undefined' ||
      document.visibilityState === 'visible'
    ) {
      runFetch();
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('focus', handleResume);
    window.addEventListener('online', handleResume);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleResume);
  }

  const unsubSync = subscribeSyncTrigger(scope, runFetch);

  return () => {
    active = false;
    unsubSync();
    if (timer !== null && typeof window !== 'undefined') {
      window.clearInterval(timer);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('online', handleResume);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleResume);
    }
  };
}

function requireDb() {
  if (!db) {
    throw new Error('Firebase Firestore no está configurado.');
  }
  return db;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result as T;
}

export async function ensureInitialSeedIfNeeded(): Promise<void> {
  const firestore = requireDb();
  const configRef = doc(firestore, 'app_config', 'global');
  const licenseRef = doc(firestore, 'license', 'current');

  let configSnap;
  let licenseSnap;
  try {
    [configSnap, licenseSnap] = await Promise.all([
      getDoc(configRef),
      getDoc(licenseRef),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'app_config/global');
  }

  if (configSnap.exists() && licenseSnap.exists()) {
    return;
  }

  if (configSnap.exists() && !licenseSnap.exists()) {
    let existingUserCount = 0;
    try {
      const usersSnap = await getDocs(collection(firestore, 'users'));
      existingUserCount = usersSnap.size;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'users');
    }

    const initialLicense = createDefaultLicense(existingUserCount);
    try {
      await setDoc(licenseRef, stripUndefined({ ...initialLicense }));
      emitCloudSync('license');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'license/current');
    }
    return;
  }

  const seed = createInitialState();
  const nowIso = new Date().toISOString();
  const batch = writeBatch(firestore);

  batch.set(configRef, {
    exchangeRate: seed.exchangeRate,
    theme: { ...DEFAULT_THEME },
    seeded: true,
    updatedAt: nowIso,
  });

  if (!licenseSnap.exists()) {
    batch.set(licenseRef, stripUndefined({ ...seed.license }));
  }

  try {
    await batch.commit();
    emitCloudSync('app_config', 'license');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'app_config/global');
  }
}

export function subscribeAppConfig(
  onData: (config: CloudAppConfig | null) => void,
  onFatalError?: (err: unknown) => void,
): () => void {
  const firestore = requireDb();
  let lastKey: string | null = null;
  return createPolledSubscription(
    'app_config',
    10000,
    async () => {
      let snap;
      try {
        snap = await getDoc(doc(firestore, 'app_config', 'global'));
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, 'app_config/global');
      }
      const next: CloudAppConfig | null = !snap.exists()
        ? null
        : (() => {
            const data = snap.data() as Partial<CloudAppConfig>;
            return {
              exchangeRate:
                typeof data.exchangeRate === 'number' && data.exchangeRate > 0
                  ? data.exchangeRate
                  : 320,
              theme: normalizeThemeSettings(data.theme),
              seeded: data.seeded,
              updatedAt:
                typeof data.updatedAt === 'string'
                  ? data.updatedAt
                  : new Date().toISOString(),
            };
          })();
      const serialized = JSON.stringify(next);
      if (serialized !== lastKey) {
        lastKey = serialized;
        onData(next);
      }
    },
    onFatalError,
  );
}

export function subscribeLicenseState(
  onData: (license: LicenseState | null) => void,
  onFatalError?: (err: unknown) => void,
): () => void {
  const firestore = requireDb();
  let lastKey: string | null = null;
  return createPolledSubscription(
    'license',
    10000,
    async () => {
      let snap;
      try {
        snap = await getDoc(doc(firestore, 'license', 'current'));
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, 'license/current');
      }
      const next = snap.exists() ? normalizeLicenseState(snap.data()) : null;
      const serialized = JSON.stringify(next);
      if (serialized !== lastKey) {
        lastKey = serialized;
        onData(next);
      }
    },
    onFatalError,
  );
}

export async function setupLicenseMasterKeyInCloud(
  masterKey: string,
): Promise<void> {
  const firestore = requireDb();
  const cleanKey = masterKey.trim();
  const nowIso = new Date().toISOString();
  const verifierSalt = generateSalt();
  const [verifierHash, proofHash] = await Promise.all([
    hashPassword(cleanKey, verifierSalt),
    hashPassword(cleanKey, MASTER_PROOF_DOMAIN),
  ]);

  const batch = writeBatch(firestore);
  batch.set(doc(firestore, 'license_control', 'verifier'), {
    verifierSalt,
    verifierHash,
    createdAt: nowIso,
  });
  batch.set(doc(firestore, 'license_control', 'master'), {
    proofHash,
    createdAt: nowIso,
  });
  batch.update(doc(firestore, 'license', 'current'), {
    masterConfigured: true,
    updatedAt: nowIso,
  });

  try {
    await batch.commit();
    emitCloudSync('license');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'license_control/master');
  }
}

export async function updateLicenseWithMasterKeyInCloud(payload: {
  masterKey: string;
  planId: LicensePlanId;
  status: LicenseStatus;
  expiresAtIso: string;
  actualUserCount: number;
}): Promise<void> {
  const firestore = requireDb();
  const cleanKey = payload.masterKey.trim();
  const verifierRef = doc(firestore, 'license_control', 'verifier');

  let verifierSnap;
  try {
    verifierSnap = await getDoc(verifierRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'license_control/verifier');
  }

  if (!verifierSnap.exists()) {
    throw new Error('MASTER_KEY_NOT_CONFIGURED');
  }

  const verifier = verifierSnap.data() as {
    verifierSalt: string;
    verifierHash: string;
  };
  const valid = await verifyPassword(
    cleanKey,
    verifier.verifierSalt,
    verifier.verifierHash,
  );
  if (!valid) {
    throw new Error('INVALID_MASTER_KEY');
  }

  const proofHash = await hashPassword(cleanKey, MASTER_PROOF_DOMAIN);
  const plan = getPlanById(payload.planId);
  const nowIso = new Date().toISOString();
  const expiresAtMs = Date.parse(payload.expiresAtIso);
  const auditId = `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const batch = writeBatch(firestore);
  batch.set(doc(firestore, 'license_audit', auditId), {
    id: auditId,
    proofHash,
    planId: plan.id,
    status: payload.status,
    expiresAt: payload.expiresAtIso,
    createdAt: nowIso,
  });
  batch.update(doc(firestore, 'license', 'current'), {
    planId: plan.id,
    planName: plan.name,
    maxUsers: plan.maxUsers,
    monthlyPriceUsd: plan.monthlyPriceUsd,
    activeUserCount: Math.max(0, payload.actualUserCount),
    status: payload.status,
    expiresAt: payload.expiresAtIso,
    expiresAtMs,
    lastAuditId: auditId,
    updatedAt: nowIso,
  });

  try {
    await batch.commit();
    emitCloudSync('license');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'license/current');
  }
}

export async function updateLicenseAsLandlordInCloud(payload: {
  proofHash: string;
  planId: LicensePlanId;
  monthlyPriceUsd: number;
  graceDays: number;
  paymentMessage: string;
  status: LicenseStatus;
  expiresAtIso: string;
  actualUserCount: number;
}): Promise<void> {
  const firestore = requireDb();
  const plan = getPlanById(payload.planId);
  const nowIso = new Date().toISOString();
  const expiresAtMs = Date.parse(payload.expiresAtIso);
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= 0) {
    throw new Error('INVALID_EXPIRATION_DATE');
  }

  const safeMonthlyPrice = Number(
    Math.max(1, Math.min(10000, payload.monthlyPriceUsd || plan.monthlyPriceUsd)).toFixed(2),
  );
  const safeGraceDays = Math.max(0, Math.min(60, Math.floor(payload.graceDays || 0)));
  const safePaymentMessage = payload.paymentMessage.trim().slice(0, 600);
  const auditId = `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const batch = writeBatch(firestore);
  batch.set(doc(firestore, 'license_audit', auditId), {
    id: auditId,
    proofHash: payload.proofHash,
    planId: plan.id,
    status: payload.status,
    expiresAt: new Date(expiresAtMs).toISOString(),
    createdAt: nowIso,
  });
  batch.update(doc(firestore, 'license', 'current'), {
    planId: plan.id,
    planName: plan.name,
    maxUsers: plan.maxUsers,
    monthlyPriceUsd: safeMonthlyPrice,
    activeUserCount: Math.max(0, payload.actualUserCount),
    status: payload.status,
    graceDays: safeGraceDays,
    paymentMessage: safePaymentMessage,
    expiresAt: new Date(expiresAtMs).toISOString(),
    expiresAtMs,
    lastAuditId: auditId,
    updatedAt: nowIso,
  });

  try {
    await batch.commit();
    emitCloudSync('license');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'license/current');
  }
}

export async function updateLandlordCredentialsInCloud(payload: {
  proofHash: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  currentLicense?: {
    planId: LicensePlanId;
    status: LicenseStatus;
    expiresAt: string;
  };
}): Promise<void> {
  const firestore = requireDb();
  const authRef = doc(firestore, 'landlord_auth', 'primary');
  let existingCreatedAt: string | null = null;
  let docExists = false;

  try {
    const existingSnap = await getDoc(authRef);
    if (existingSnap.exists()) {
      docExists = true;
      const data = existingSnap.data() as { createdAt?: unknown };
      if (typeof data.createdAt === 'string' && data.createdAt.trim()) {
        existingCreatedAt = data.createdAt.trim();
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'landlord_auth/primary');
  }

  const nowIso = new Date().toISOString();
  const auditId = `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const cleanEmail = payload.email.trim().toLowerCase().slice(0, 160);

  const batch = writeBatch(firestore);
  batch.set(doc(firestore, 'license_audit', auditId), {
    id: auditId,
    proofHash: payload.proofHash,
    planId: payload.currentLicense?.planId ?? 'basic',
    status: payload.currentLicense?.status ?? 'active',
    expiresAt: payload.currentLicense?.expiresAt ?? nowIso,
    createdAt: nowIso,
  });

  if (docExists) {
    batch.update(authRef, {
      email: cleanEmail,
      passwordHash: payload.passwordHash,
      passwordSalt: payload.passwordSalt,
      lastAuditId: auditId,
      updatedAt: nowIso,
    });
  } else {
    batch.set(authRef, {
      email: cleanEmail,
      passwordHash: payload.passwordHash,
      passwordSalt: payload.passwordSalt,
      lastAuditId: auditId,
      createdAt: existingCreatedAt ?? nowIso,
      updatedAt: nowIso,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'landlord_auth/primary');
  }
}

export function subscribeManagerAuth(
  onData: (profile: ManagerProfile | null) => void,
  onFatalError?: (err: unknown) => void,
): () => void {
  const firestore = requireDb();
  let lastKey: string | null = null;
  return createPolledSubscription(
    'manager_auth',
    12000,
    async () => {
      let snap;
      try {
        snap = await getDoc(doc(firestore, 'manager_auth', 'primary'));
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, 'manager_auth/primary');
      }
      const next = snap.exists() ? (snap.data() as ManagerProfile) : null;
      const serialized = JSON.stringify(next);
      if (serialized !== lastKey) {
        lastKey = serialized;
        onData(next);
      }
    },
    onFatalError,
  );
}

export async function setupManagerInCloud(
  profile: ManagerProfile,
): Promise<void> {
  const firestore = requireDb();
  const ref = doc(firestore, 'manager_auth', 'primary');
  const nowIso = new Date().toISOString();

  let existsAlready = false;
  try {
    const existingSnap = await getDoc(ref);
    existsAlready = existingSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'manager_auth/primary');
  }

  try {
    if (existsAlready) {
      await updateDoc(ref, {
        fullName: profile.fullName.trim().slice(0, 100),
        email: profile.email.trim().toLowerCase().slice(0, 160),
        passwordHash: profile.passwordHash,
        passwordSalt: profile.passwordSalt,
        openAccess: false,
        mustChangePassword: false,
        updatedAt: nowIso,
      });
    } else {
      await setDoc(
        ref,
        stripUndefined({
          fullName: profile.fullName.trim().slice(0, 100),
          email: profile.email.trim().toLowerCase().slice(0, 160),
          passwordHash: profile.passwordHash,
          passwordSalt: profile.passwordSalt,
          openAccess: false,
          mustChangePassword: false,
          createdAt: profile.createdAt || nowIso,
          updatedAt: nowIso,
        }),
      );
    }
    emitCloudSync('manager_auth');
  } catch (error) {
    handleFirestoreError(
      error,
      existsAlready ? OperationType.UPDATE : OperationType.CREATE,
      'manager_auth/primary',
    );
  }
}

export async function updateManagerProfileInCloud(payload: {
  fullName: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  updatedAt: string;
}): Promise<void> {
  const firestore = requireDb();
  const ref = doc(firestore, 'manager_auth', 'primary');
  try {
    await updateDoc(ref, {
      fullName: payload.fullName.trim().slice(0, 100),
      email: payload.email.trim().toLowerCase().slice(0, 160),
      passwordHash: payload.passwordHash,
      passwordSalt: payload.passwordSalt,
      openAccess: false,
      mustChangePassword: false,
      updatedAt: payload.updatedAt,
    });
    emitCloudSync('manager_auth');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'manager_auth/primary');
  }
}

export async function setManagerAccessFromLandlordInCloud(payload: {
  proofHash: string;
  mode: 'open' | 'temp_password';
  email?: string;
  passwordHash: string;
  passwordSalt: string;
  currentLicense?: {
    planId: LicensePlanId;
    status: LicenseStatus;
    expiresAt: string;
  };
}): Promise<void> {
  const firestore = requireDb();
  const mgrRef = doc(firestore, 'manager_auth', 'primary');
  let existingData: Partial<ManagerProfile> | null = null;
  let docExists = false;

  try {
    const snap = await getDoc(mgrRef);
    if (snap.exists()) {
      docExists = true;
      existingData = snap.data() as Partial<ManagerProfile>;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'manager_auth/primary');
  }

  const nowIso = new Date().toISOString();
  const auditId = `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const existingFullName =
    typeof existingData?.fullName === 'string' && existingData.fullName.trim().length >= 2
      ? existingData.fullName.trim().slice(0, 100)
      : 'Manager Principal';
  const cleanEmail =
    payload.mode === 'temp_password' && payload.email
      ? payload.email.trim().toLowerCase().slice(0, 160)
      : payload.mode === 'open'
        ? 'pendiente@configurar.local'
        : typeof existingData?.email === 'string' && existingData.email.trim().length >= 5
          ? existingData.email.trim().toLowerCase().slice(0, 160)
          : 'pendiente@configurar.local';

  const batch = writeBatch(firestore);
  batch.set(doc(firestore, 'license_audit', auditId), {
    id: auditId,
    proofHash: payload.proofHash,
    planId: payload.currentLicense?.planId ?? 'basic',
    status: payload.currentLicense?.status ?? 'active',
    expiresAt: payload.currentLicense?.expiresAt ?? nowIso,
    createdAt: nowIso,
  });

  if (docExists) {
    batch.update(mgrRef, {
      fullName: payload.mode === 'open' ? 'Manager Pendiente' : existingFullName,
      email: cleanEmail,
      passwordHash: payload.passwordHash,
      passwordSalt: payload.passwordSalt,
      openAccess: payload.mode === 'open',
      mustChangePassword: payload.mode === 'temp_password',
      lastAuditId: auditId,
      updatedAt: nowIso,
    });
  } else {
    batch.set(mgrRef, {
      fullName: payload.mode === 'open' ? 'Manager Pendiente' : existingFullName,
      email: cleanEmail,
      passwordHash: payload.passwordHash,
      passwordSalt: payload.passwordSalt,
      openAccess: payload.mode === 'open',
      mustChangePassword: payload.mode === 'temp_password',
      lastAuditId: auditId,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  try {
    await batch.commit();
    emitCloudSync('manager_auth');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'manager_auth/primary');
  }
}

export async function resetOperationalDataAsLandlordInCloud(payload: {
  proofHash: string;
}): Promise<{ deletedDocs: number }> {
  const firestore = requireDb();

  const [usersSnap, ordersSnap, withdrawalsSnap, notificationsSnap, invitesSnap, licenseSnap] =
    await Promise.all([
      getDocs(collection(firestore, 'users')).catch((err) =>
        handleFirestoreError(err, OperationType.LIST, 'users'),
      ),
      getDocs(collection(firestore, 'orders')).catch((err) =>
        handleFirestoreError(err, OperationType.LIST, 'orders'),
      ),
      getDocs(collection(firestore, 'withdrawals')).catch((err) =>
        handleFirestoreError(err, OperationType.LIST, 'withdrawals'),
      ),
      getDocs(collection(firestore, 'notifications')).catch((err) =>
        handleFirestoreError(err, OperationType.LIST, 'notifications'),
      ),
      getDocs(collection(firestore, 'invites')).catch((err) =>
        handleFirestoreError(err, OperationType.LIST, 'invites'),
      ),
      getDoc(doc(firestore, 'license', 'current')).catch((err) =>
        handleFirestoreError(err, OperationType.GET, 'license/current'),
      ),
    ]);

  const currentLicense = licenseSnap.exists()
    ? normalizeLicenseState(licenseSnap.data())
    : createDefaultLicense(0);
  const orderRefs = ordersSnap.docs.map((d) => d.ref);
  const protectedRefs = [
    ...usersSnap.docs.map((d) => d.ref),
    ...usersSnap.docs
      .map((d) => {
        const uname = (d.data() as { username?: unknown }).username;
        return typeof uname === 'string' && uname.trim()
          ? doc(firestore, 'usernames', uname.trim().toLowerCase())
          : null;
      })
      .filter((r): r is NonNullable<typeof r> => Boolean(r)),
    ...withdrawalsSnap.docs.map((d) => d.ref),
    ...notificationsSnap.docs.map((d) => d.ref),
    ...invitesSnap.docs.map((d) => d.ref),
  ];

  // Delete orders first (chunks of 400; does not require extra cross-doc rule lookups)
  for (let i = 0; i < orderRefs.length; i += 400) {
    const orderBatch = writeBatch(firestore);
    for (const ref of orderRefs.slice(i, i + 400)) {
      orderBatch.delete(ref);
    }
    try {
      await orderBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'orders');
    }
  }

  // Delete protected operational docs in atomic Landlord-audited micro-batches
  // (1 protected delete per batch keeps security rule lookups safely below Firestore's 20-call batch cap).
  let batchCounter = 0;
  const licenseRef = doc(firestore, 'license', 'current');
  const buildLicenseUpdate = (auditId: string, updatedAt: string) => ({
    planId: currentLicense.planId,
    planName: currentLicense.planName,
    maxUsers: currentLicense.maxUsers,
    monthlyPriceUsd: currentLicense.monthlyPriceUsd,
    activeUserCount: 0,
    status: currentLicense.status,
    graceDays: currentLicense.graceDays ?? 0,
    paymentMessage: currentLicense.paymentMessage ?? '',
    expiresAt: currentLicense.expiresAt,
    expiresAtMs: currentLicense.expiresAtMs,
    lastAuditId: auditId,
    updatedAt,
  });

  if (protectedRefs.length === 0) {
    const updatedAt = new Date().toISOString();
    const auditId = `aud-${Date.now()}-0-${Math.random().toString(36).slice(2, 6)}`;
    const batch = writeBatch(firestore);
    batch.set(doc(firestore, 'license_audit', auditId), {
      id: auditId,
      proofHash: payload.proofHash,
      planId: currentLicense.planId,
      status: currentLicense.status,
      expiresAt: currentLicense.expiresAt,
      createdAt: updatedAt,
    });
    batch.update(licenseRef, buildLicenseUpdate(auditId, updatedAt));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'license/current');
    }
  } else {
    for (const ref of protectedRefs) {
      batchCounter += 1;
      const updatedAt = new Date().toISOString();
      const auditId = `aud-${Date.now()}-${batchCounter}-${Math.random().toString(36).slice(2, 6)}`;
      const batch = writeBatch(firestore);
      batch.set(doc(firestore, 'license_audit', auditId), {
        id: auditId,
        proofHash: payload.proofHash,
        planId: currentLicense.planId,
        status: currentLicense.status,
        expiresAt: currentLicense.expiresAt,
        createdAt: updatedAt,
      });
      batch.update(licenseRef, buildLicenseUpdate(auditId, updatedAt));
      batch.delete(ref);
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, ref.path);
      }
    }
  }

  emitCloudSync('license', 'manager_collections', 'user_collections', 'invites');
  return { deletedDocs: orderRefs.length + protectedRefs.length };
}

export async function updateAppConfigInCloud(payload: {
  exchangeRate: number;
  theme: AppThemeSettings;
}): Promise<void> {
  const firestore = requireDb();
  const ref = doc(firestore, 'app_config', 'global');
  try {
    await setDoc(ref, {
      exchangeRate: payload.exchangeRate,
      theme: normalizeThemeSettings(payload.theme),
      seeded: true,
      updatedAt: new Date().toISOString(),
    });
    emitCloudSync('app_config');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'app_config/global');
  }
}

export function subscribeManagerCollections(
  handlers: {
    onUsers: (users: Omit<ClientUser, 'orders' | 'notifications'>[]) => void;
    onOrders: (orders: RemittanceOrder[]) => void;
    onWithdrawals: (withdrawals: WithdrawalOrder[]) => void;
    onInvites: (invites: InviteToken[]) => void;
  },
  onFatalError?: (err: unknown) => void,
): () => void {
  const firestore = requireDb();
  let lastUsersKey = '';
  let lastOrdersKey = '';
  let lastWithdrawalsKey = '';
  let lastInvitesKey = '';

  return createPolledSubscription(
    'manager_collections',
    8000,
    async () => {
      const [usersSnap, ordersSnap, withdrawalsSnap, invitesSnap] =
        await Promise.all([
          getDocs(collection(firestore, 'users')).catch((error) => {
            handleFirestoreError(error, OperationType.LIST, 'users');
          }),
          getDocs(collection(firestore, 'orders')).catch((error) => {
            handleFirestoreError(error, OperationType.LIST, 'orders');
          }),
          getDocs(collection(firestore, 'withdrawals')).catch((error) => {
            handleFirestoreError(error, OperationType.LIST, 'withdrawals');
          }),
          getDocs(collection(firestore, 'invites')).catch((error) => {
            handleFirestoreError(error, OperationType.LIST, 'invites');
          }),
        ]);

      const users = usersSnap.docs.map(
        (d) => d.data() as Omit<ClientUser, 'orders' | 'notifications'>,
      );
      const orders = ordersSnap.docs
        .map((d) => d.data() as RemittanceOrder)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );
      const withdrawals = withdrawalsSnap.docs
        .map((d) => d.data() as WithdrawalOrder)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );
      const invites = invitesSnap.docs
        .map((d) => d.data() as InviteToken)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );

      const uKey = JSON.stringify(users);
      if (uKey !== lastUsersKey) {
        lastUsersKey = uKey;
        handlers.onUsers(users);
      }

      const oKey = JSON.stringify(orders);
      if (oKey !== lastOrdersKey) {
        lastOrdersKey = oKey;
        handlers.onOrders(orders);
      }

      const wKey = JSON.stringify(withdrawals);
      if (wKey !== lastWithdrawalsKey) {
        lastWithdrawalsKey = wKey;
        handlers.onWithdrawals(withdrawals);
      }

      const iKey = JSON.stringify(invites);
      if (iKey !== lastInvitesKey) {
        lastInvitesKey = iKey;
        handlers.onInvites(invites);
      }
    },
    onFatalError,
  );
}

export function subscribeUserCollections(
  userId: string,
  handlers: {
    onUser: (user: Omit<ClientUser, 'orders' | 'notifications'> | null) => void;
    onOrders: (orders: RemittanceOrder[]) => void;
    onWithdrawals: (withdrawals: WithdrawalOrder[]) => void;
    onNotifications: (notifications: UserNotification[]) => void;
  },
  onFatalError?: (err: unknown) => void,
): () => void {
  const firestore = requireDb();
  let lastUserKey = '';
  let lastOrdersKey = '';
  let lastWithdrawalsKey = '';
  let lastNotifsKey = '';

  return createPolledSubscription(
    'user_collections',
    8000,
    async () => {
      const [userSnap, ordersSnap, withdrawalsSnap, notifsSnap] =
        await Promise.all([
          getDoc(doc(firestore, 'users', userId)).catch((error) => {
            handleFirestoreError(error, OperationType.GET, `users/${userId}`);
          }),
          getDocs(
            query(collection(firestore, 'orders'), where('userId', '==', userId)),
          ).catch((error) => {
            handleFirestoreError(error, OperationType.LIST, 'orders');
          }),
          getDocs(
            query(
              collection(firestore, 'withdrawals'),
              where('userId', '==', userId),
            ),
          ).catch((error) => {
            handleFirestoreError(error, OperationType.LIST, 'withdrawals');
          }),
          getDocs(
            query(
              collection(firestore, 'notifications'),
              where('userId', '==', userId),
            ),
          ).catch((error) => {
            handleFirestoreError(error, OperationType.LIST, 'notifications');
          }),
        ]);

      const user = userSnap.exists()
        ? (userSnap.data() as Omit<ClientUser, 'orders' | 'notifications'>)
        : null;
      const orders = ordersSnap.docs
        .map((d) => d.data() as RemittanceOrder)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );
      const withdrawals = withdrawalsSnap.docs
        .map((d) => d.data() as WithdrawalOrder)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );
      const notifications = notifsSnap.docs
        .map((d) => d.data() as UserNotification)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );

      const uKey = JSON.stringify(user);
      if (uKey !== lastUserKey) {
        lastUserKey = uKey;
        handlers.onUser(user);
      }

      const oKey = JSON.stringify(orders);
      if (oKey !== lastOrdersKey) {
        lastOrdersKey = oKey;
        handlers.onOrders(orders);
      }

      const wKey = JSON.stringify(withdrawals);
      if (wKey !== lastWithdrawalsKey) {
        lastWithdrawalsKey = wKey;
        handlers.onWithdrawals(withdrawals);
      }

      const nKey = JSON.stringify(notifications);
      if (nKey !== lastNotifsKey) {
        lastNotifsKey = nKey;
        handlers.onNotifications(notifications);
      }
    },
    onFatalError,
  );
}

export function subscribeInviteToken(
  token: string,
  onData: (result: { checked: boolean; invite: InviteToken | null }) => void,
  onFatalError?: (err: unknown) => void,
): () => void {
  const firestore = requireDb();
  let lastKey = '';
  return createPolledSubscription(
    'invites',
    8000,
    async () => {
      let snap;
      try {
        snap = await getDoc(doc(firestore, 'invites', token));
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `invites/${token}`);
      }
      const next = {
        checked: true,
        invite: snap.exists() ? (snap.data() as InviteToken) : null,
      };
      const key = JSON.stringify(next);
      if (key !== lastKey) {
        lastKey = key;
        onData(next);
      }
    },
    onFatalError,
  );
}

export async function createInviteTokenInCloud(
  invite: InviteToken,
): Promise<void> {
  const firestore = requireDb();
  try {
    await setDoc(doc(firestore, 'invites', invite.token), stripUndefined({ ...invite }));
    emitCloudSync('manager_collections', 'invites');
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `invites/${invite.token}`);
  }
}

export async function revokeInviteTokenInCloud(token: string): Promise<void> {
  const firestore = requireDb();
  try {
    await updateDoc(doc(firestore, 'invites', token), { status: 'revoked' });
    emitCloudSync('manager_collections', 'invites');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `invites/${token}`);
  }
}

export async function registerUserWithInviteTransaction(payload: {
  token: string;
  name: string;
  username: string;
  passwordHash: string;
  passwordSalt: string;
}): Promise<ClientUser> {
  const firestore = requireDb();
  const cleanName = payload.name.trim().slice(0, 100);
  const cleanUsername = payload.username
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .slice(0, 64);

  if (!/^[a-z0-9._-]{3,64}$/.test(cleanUsername)) {
    throw new Error('INVALID_USERNAME');
  }

  const userId = `usr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();

  try {
    await runTransaction(firestore, async (tx) => {
      const inviteRef = doc(firestore, 'invites', payload.token);
      const usernameRef = doc(firestore, 'usernames', cleanUsername);
      const userRef = doc(firestore, 'users', userId);
      const licenseRef = doc(firestore, 'license', 'current');

      const [inviteSnap, usernameSnap, licenseSnap] = await Promise.all([
        tx.get(inviteRef),
        tx.get(usernameRef),
        tx.get(licenseRef),
      ]);

      if (!inviteSnap.exists()) {
        throw new Error('INVITE_NOT_FOUND');
      }

      const inviteData = inviteSnap.data() as InviteToken;
      if (inviteData.status === 'used') {
        throw new Error('INVITE_ALREADY_USED');
      }
      if (inviteData.status === 'revoked') {
        throw new Error('INVITE_REVOKED');
      }
      if (usernameSnap.exists()) {
        throw new Error('USERNAME_TAKEN');
      }

      if (!licenseSnap.exists()) {
        throw new Error('LICENSE_EXPIRED');
      }

      const licenseData = normalizeLicenseState(licenseSnap.data());
      const effectiveStatus = getEffectiveLicenseStatus(licenseData);
      if (effectiveStatus === 'suspended') {
        throw new Error('LICENSE_SUSPENDED');
      }
      if (effectiveStatus === 'expired') {
        throw new Error('LICENSE_EXPIRED');
      }
      if (licenseData.activeUserCount >= licenseData.maxUsers) {
        throw new Error('USER_LIMIT_REACHED');
      }

      tx.set(userRef, {
        id: userId,
        name: cleanName,
        username: cleanUsername,
        passwordHash: payload.passwordHash,
        passwordSalt: payload.passwordSalt,
        debtUsd: 0,
        debtCup: 0,
        inviteTokenUsed: payload.token,
        createdAt: nowIso,
      });

      tx.set(usernameRef, {
        userId,
        username: cleanUsername,
        createdAt: nowIso,
      });

      tx.update(inviteRef, {
        status: 'used',
        usedAt: nowIso,
        usedByUserId: userId,
        usedByUsername: cleanUsername,
      });

      tx.update(licenseRef, {
        activeUserCount: licenseData.activeUserCount + 1,
        updatedAt: nowIso,
      });
    });

    emitCloudSync('manager_collections', 'user_collections', 'license', 'invites');

    return {
      id: userId,
      name: cleanName,
      username: cleanUsername,
      passwordHash: payload.passwordHash,
      passwordSalt: payload.passwordSalt,
      debtUsd: 0,
      debtCup: 0,
      inviteTokenUsed: payload.token,
      createdAt: nowIso,
      orders: [],
      notifications: [],
    };
  } catch (error) {
    if (
      error instanceof Error &&
      BUSINESS_INVITE_ERRORS.has(error.message)
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `invites/${payload.token}`);
  }
}

export async function authenticateUserInCloud(
  username: string,
  password: string,
): Promise<ClientUser | null> {
  const firestore = requireDb();
  const cleanUsername = username.trim().toLowerCase();

  let snap;
  try {
    snap = await getDocs(
      query(
        collection(firestore, 'users'),
        where('username', '==', cleanUsername),
      ),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }

  for (const docSnap of snap.docs) {
    const user = docSnap.data() as Omit<ClientUser, 'orders' | 'notifications'>;
    const isValid = await verifyPassword(
      password,
      user.passwordSalt,
      user.passwordHash,
    );
    if (isValid) {
      return {
        ...user,
        orders: [],
        notifications: [],
      };
    }
  }

  return null;
}

export async function createOrderInCloud(
  order: RemittanceOrder & { userId: string },
): Promise<void> {
  const firestore = requireDb();
  const safeReceipt =
    order.receiptImageUrl && order.receiptImageUrl.length <= 450000
      ? order.receiptImageUrl
      : undefined;

  const payload = stripUndefined({
    id: order.id,
    userId: order.userId,
    senderName: order.senderName.trim().slice(0, 120),
    confirmationCode: order.confirmationCode.trim().slice(0, 80),
    originalUsdAmount: order.originalUsdAmount,
    currency: order.currency,
    exchangeRateUsed: order.exchangeRateUsed,
    amount: order.amount,
    status: 'Pendiente' as const,
    createdAt: order.createdAt,
    receiptImageUrl: safeReceipt,
  });

  try {
    await setDoc(doc(firestore, 'orders', order.id), payload);
    emitCloudSync('manager_collections', 'user_collections');
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${order.id}`);
  }
}

export async function confirmOrderTransaction(
  userId: string,
  orderId: string,
): Promise<void> {
  const firestore = requireDb();
  try {
    await runTransaction(firestore, async (tx) => {
      const userRef = doc(firestore, 'users', userId);
      const orderRef = doc(firestore, 'orders', orderId);

      const [userSnap, orderSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(orderRef),
      ]);

      if (!userSnap.exists() || !orderSnap.exists()) {
        return;
      }

      const order = orderSnap.data() as RemittanceOrder;
      const user = userSnap.data() as ClientUser;
      if (order.status === 'Confirmada') {
        return;
      }

      const nextDebtUsd =
        order.currency === 'USD'
          ? Number((user.debtUsd - order.amount).toFixed(2))
          : user.debtUsd;
      const nextDebtCup =
        order.currency === 'CUP'
          ? Number((user.debtCup - order.amount).toFixed(2))
          : user.debtCup;

      tx.update(orderRef, {
        status: 'Confirmada',
        confirmedAt: new Date().toISOString(),
      });

      tx.update(userRef, {
        debtUsd: nextDebtUsd,
        debtCup: nextDebtCup,
      });
    });
    emitCloudSync('manager_collections', 'user_collections');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function createWithdrawalInCloud(
  withdrawal: WithdrawalOrder,
): Promise<void> {
  const firestore = requireDb();
  try {
    await setDoc(
      doc(firestore, 'withdrawals', withdrawal.id),
      stripUndefined({ ...withdrawal }),
    );
    emitCloudSync('manager_collections', 'user_collections');
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `withdrawals/${withdrawal.id}`,
    );
  }
}

export async function payWithdrawalTransaction(
  withdrawal: WithdrawalOrder,
): Promise<void> {
  const firestore = requireDb();

  let userOrdersSnap;
  try {
    userOrdersSnap = await getDocs(
      query(
        collection(firestore, 'orders'),
        where('userId', '==', withdrawal.userId),
      ),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }

  const orderIdsToDelete = Array.from(
    new Set([
      ...withdrawal.orderIds,
      ...userOrdersSnap.docs.map((d) => d.id),
    ]),
  );

  try {
    await runTransaction(firestore, async (tx) => {
      const wdRef = doc(firestore, 'withdrawals', withdrawal.id);
      const userRef = doc(firestore, 'users', withdrawal.userId);

      const [wdSnap, userSnap] = await Promise.all([
        tx.get(wdRef),
        tx.get(userRef),
      ]);

      if (!wdSnap.exists()) {
        return;
      }

      const freshWd = wdSnap.data() as WithdrawalOrder;
      if (freshWd.status === 'Pagada') {
        return;
      }

      const freshUser = userSnap.exists() ? (userSnap.data() as ClientUser) : null;
      const activeDebtUsd = freshUser ? Math.max(0, freshUser.debtUsd) : 0;
      const activeDebtCup = freshUser ? Math.max(0, freshUser.debtCup) : 0;

      const discountUsd = Number(
        Math.min(freshWd.totalUsd, activeDebtUsd).toFixed(2),
      );
      const discountCup = Number(
        Math.min(freshWd.totalCup, activeDebtCup).toFixed(2),
      );
      const netUsd = Number(
        Math.max(0, freshWd.totalUsd - discountUsd).toFixed(2),
      );
      const netCup = Number(
        Math.max(0, freshWd.totalCup - discountCup).toFixed(2),
      );

      tx.update(wdRef, {
        status: 'Pagada',
        paidAt: new Date().toISOString(),
        debtDiscountUsdSnapshot: discountUsd,
        debtDiscountCupSnapshot: discountCup,
        netUsdSnapshot: netUsd,
        netCupSnapshot: netCup,
      });

      for (const orderId of orderIdsToDelete) {
        tx.delete(doc(firestore, 'orders', orderId));
      }
    });
    emitCloudSync('manager_collections', 'user_collections');
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `withdrawals/${withdrawal.id}`,
    );
  }
}

export async function adjustUserDebtTransaction(payload: {
  userId: string;
  mode: 'add' | 'deduct';
  amountUsd: number;
  amountCup: number;
}): Promise<{ appliedUsd: number; appliedCup: number }> {
  const firestore = requireDb();
  let appliedUsd = 0;
  let appliedCup = 0;

  try {
    await runTransaction(firestore, async (tx) => {
      const userRef = doc(firestore, 'users', payload.userId);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        return;
      }

      const user = userSnap.data() as ClientUser;
      const nowIso = new Date().toISOString();
      const notifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const notifRef = doc(firestore, 'notifications', notifId);

      if (payload.mode === 'add') {
        appliedUsd = Number(Math.max(0, payload.amountUsd).toFixed(2));
        appliedCup = Number(Math.max(0, payload.amountCup).toFixed(2));
        if (appliedUsd <= 0 && appliedCup <= 0) {
          return;
        }

        const parts: string[] = [];
        if (appliedUsd > 0) parts.push(`${formatUsd(appliedUsd)} USD`);
        if (appliedCup > 0) parts.push(formatCup(appliedCup));
        const breakdownText = parts.join(' y ');

        tx.update(userRef, {
          debtUsd: Number((user.debtUsd + appliedUsd).toFixed(2)),
          debtCup: Number((user.debtCup + appliedCup).toFixed(2)),
        });

        tx.set(notifRef, {
          id: notifId,
          userId: payload.userId,
          title: 'Abono / Deuda añadida por el Manager',
          message: `Se ha abonado/añadido a tu cuenta la cantidad de ${breakdownText} por parte del Manager el ${formatDateTimeFull(nowIso)}.`,
          type: 'add',
          addedUsd: appliedUsd,
          addedCup: appliedCup,
          createdAt: nowIso,
          read: false,
        });
      } else {
        const availableUsd = Number(Math.max(0, user.debtUsd).toFixed(2));
        const availableCup = Number(Math.max(0, user.debtCup).toFixed(2));
        appliedUsd = Number(
          Math.min(Math.max(0, payload.amountUsd), availableUsd).toFixed(2),
        );
        appliedCup = Number(
          Math.min(Math.max(0, payload.amountCup), availableCup).toFixed(2),
        );

        if (appliedUsd <= 0 && appliedCup <= 0) {
          return;
        }

        const parts: string[] = [];
        if (appliedUsd > 0) parts.push(`${formatUsd(appliedUsd)} USD`);
        if (appliedCup > 0) parts.push(formatCup(appliedCup));
        const breakdownText = parts.join(' y ');

        tx.update(userRef, {
          debtUsd: Number(Math.max(0, user.debtUsd - appliedUsd).toFixed(2)),
          debtCup: Number(Math.max(0, user.debtCup - appliedCup).toFixed(2)),
        });

        tx.set(notifRef, {
          id: notifId,
          userId: payload.userId,
          title: 'Descuento / Reducción de deuda por el Manager',
          message: `El Manager ha descontado/reducido de tu deuda la cantidad de ${breakdownText} el ${formatDateTimeFull(nowIso)}.`,
          type: 'deduct',
          addedUsd: 0,
          addedCup: 0,
          deductedUsd: appliedUsd,
          deductedCup: appliedCup,
          createdAt: nowIso,
          read: false,
        });
      }
    });
    emitCloudSync('manager_collections', 'user_collections');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${payload.userId}`);
  }

  return { appliedUsd, appliedCup };
}

export async function markNotificationReadInCloud(
  notificationId: string,
): Promise<void> {
  const firestore = requireDb();
  try {
    await updateDoc(doc(firestore, 'notifications', notificationId), {
      read: true,
    });
    emitCloudSync('user_collections');
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `notifications/${notificationId}`,
    );
  }
}

export async function markAllNotificationsReadInCloud(
  notificationIds: string[],
): Promise<void> {
  if (notificationIds.length === 0) {
    return;
  }
  const firestore = requireDb();
  const batch = writeBatch(firestore);
  for (const id of notificationIds) {
    batch.update(doc(firestore, 'notifications', id), { read: true });
  }
  try {
    await batch.commit();
    emitCloudSync('user_collections');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function resetDemoDataInCloud(
  currentTheme: AppThemeSettings,
): Promise<void> {
  const firestore = requireDb();
  const fresh = createInitialState();
  const batch = writeBatch(firestore);

  for (const user of fresh.users) {
    try {
      const snap = await getDoc(doc(firestore, 'users', user.id));
      if (snap.exists()) {
        batch.update(doc(firestore, 'users', user.id), {
          debtUsd: user.debtUsd,
          debtCup: user.debtCup,
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${user.id}`);
    }

    for (const order of user.orders) {
      if (order.status === 'Pendiente') {
        batch.set(
          doc(firestore, 'orders', order.id),
          stripUndefined({
            id: order.id,
            userId: user.id,
            senderName: order.senderName,
            confirmationCode: order.confirmationCode,
            originalUsdAmount: order.originalUsdAmount,
            currency: order.currency,
            exchangeRateUsed: order.exchangeRateUsed,
            amount: order.amount,
            status: 'Pendiente',
            createdAt: order.createdAt,
          }),
        );
      }
    }
  }

  batch.set(doc(firestore, 'app_config', 'global'), {
    exchangeRate: fresh.exchangeRate,
    theme: normalizeThemeSettings(currentTheme),
    seeded: true,
    updatedAt: new Date().toISOString(),
  });

  try {
    await batch.commit();
    emitCloudSync('app_config', 'manager_collections', 'user_collections');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'app_config/global');
  }
}
