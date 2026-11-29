import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Loader2,
  LogOut,
  RotateCcw,
  ShieldAlert,
  UserCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { LandlordLicenseControlView } from './components/LandlordLicenseControlView.tsx';
import type { LandlordLicenseUpdatePayload } from './components/LandlordLicenseControlView.tsx';
import { LandlordLoginModal } from './components/LandlordLoginModal.tsx';
import type { LandlordSession } from './components/LandlordLoginModal.tsx';
import { ManagerAuthGate } from './components/ManagerAuthGate.tsx';
import { ManagerDashboardView } from './components/ManagerDashboardView.tsx';
import { NewOrderModal } from './components/NewOrderModal.tsx';
import { OrdersHistory } from './components/OrdersHistory.tsx';
import { PersistentCountersBar } from './components/PersistentCountersBar.tsx';
import { SummaryWithdrawalPanel } from './components/SummaryWithdrawalPanel.tsx';
import { TopBar } from './components/TopBar.tsx';
import { UserAuthGate } from './components/UserAuthGate.tsx';
import { UserNotificationsModal } from './components/UserNotificationsModal.tsx';
import {
  createInitialState,
  LEGACY_V5_SESSION_KEY,
  LEGACY_V5_STORAGE_KEY,
  SESSION_STORAGE_KEY,
  STORAGE_KEY,
} from './data/initialData.ts';
import {
  isFirebaseConfigured,
  isOfflineFirestoreError,
  testConnection,
} from './lib/firebase.ts';
import {
  adjustUserDebtTransaction,
  authenticateUserInCloud,
  confirmOrderTransaction,
  createInviteTokenInCloud,
  createOrderInCloud,
  createWithdrawalInCloud,
  ensureInitialSeedIfNeeded,
  markAllNotificationsReadInCloud,
  markNotificationReadInCloud,
  payWithdrawalTransaction,
  registerUserWithInviteTransaction,
  resetOperationalDataAsLandlordInCloud,
  revokeInviteTokenInCloud,
  setManagerAccessFromLandlordInCloud,
  setupManagerInCloud,
  subscribeAppConfig,
  subscribeInviteToken,
  subscribeLicenseState,
  subscribeManagerAuth,
  subscribeManagerCollections,
  subscribeUserCollections,
  updateAppConfigInCloud,
  updateLandlordCredentialsInCloud,
  updateLicenseAsLandlordInCloud,
  updateManagerProfileInCloud,
} from './lib/firestoreStore.ts';
import type {
  AppThemeSettings,
  BusinessState,
  ClientUser,
  Currency,
  InviteToken,
  ManagerProfile,
  RemittanceOrder,
  RoleView,
  UserNotification,
  WithdrawalOrder,
} from './types.ts';
import {
  generateCryptographicToken,
  generateSalt,
  hashPassword,
  verifyPassword,
} from './utils/crypto.ts';
import {
  formatCup,
  formatCurrencyAmount,
  formatDateTimeFull,
  formatUsd,
} from './utils/formatters.ts';
import {
  getEffectiveLicenseStatus,
  getPlanById,
  getRecommendedUpgradeMessage,
  isLicenseStatusOperational,
  normalizeLicenseState,
} from './utils/license.ts';
import {
  applyThemeToDocument,
  DEFAULT_THEME,
  normalizeThemeSettings,
} from './utils/theme.ts';

const TOKEN_FORMAT_REGEX = /^[a-zA-Z0-9_-]{8,128}$/;

interface SessionState {
  authenticatedUserId: string | null;
  isManagerAuthenticated: boolean;
}

function getInviteTokenFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('invite');
    return raw ? raw.trim() : null;
  } catch {
    return null;
  }
}

function loadSessionState(): SessionState {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SessionState>;
      return {
        authenticatedUserId:
          typeof parsed.authenticatedUserId === 'string'
            ? parsed.authenticatedUserId
            : null,
        isManagerAuthenticated: Boolean(parsed.isManagerAuthenticated),
      };
    }
  } catch {
    // Ignore session parse failure
  }
  return {
    authenticatedUserId: null,
    isManagerAuthenticated: false,
  };
}

function loadCachedState(): BusinessState {
  const session = loadSessionState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<BusinessState>;
      if (typeof parsed.exchangeRate === 'number') {
        const managerProfile =
          parsed.managerProfile &&
          typeof parsed.managerProfile.fullName === 'string' &&
          typeof parsed.managerProfile.email === 'string' &&
          typeof parsed.managerProfile.passwordHash === 'string' &&
          typeof parsed.managerProfile.passwordSalt === 'string'
            ? parsed.managerProfile
            : null;

        return {
          exchangeRate: parsed.exchangeRate,
          authenticatedUserId: session.authenticatedUserId,
          isManagerAuthenticated:
            session.isManagerAuthenticated &&
            Boolean(managerProfile && !managerProfile.openAccess),
          managerProfile,
          inviteTokens: Array.isArray(parsed.inviteTokens)
            ? parsed.inviteTokens
            : [],
          theme: normalizeThemeSettings(parsed.theme),
          license: normalizeLicenseState(parsed.license),
          users: Array.isArray(parsed.users) ? parsed.users : [],
          withdrawalOrders: Array.isArray(parsed.withdrawalOrders)
            ? parsed.withdrawalOrders
            : [],
        };
      }
    } else {
      window.localStorage.removeItem(LEGACY_V5_STORAGE_KEY);
      window.localStorage.removeItem(LEGACY_V5_SESSION_KEY);
    }
  } catch {
    // Ignore cache corruption
  }

  const base = createInitialState();
  return {
    ...base,
    authenticatedUserId: isFirebaseConfigured ? session.authenticatedUserId : null,
    isManagerAuthenticated: false,
  };
}

export default function App() {
  const [state, setState] = useState<BusinessState>(() => loadCachedState());
  const [fatalError, setFatalError] = useState<unknown>(null);

  if (fatalError) {
    throw fatalError;
  }

  // Cloud hydration flags
  const [cloudTransportReady, setCloudTransportReady] = useState(!isFirebaseConfigured);
  const [cloudReady, setCloudReady] = useState(!isFirebaseConfigured);
  const [managerAuthLoaded, setManagerAuthLoaded] = useState(!isFirebaseConfigured);
  const [cloudOffline, setCloudOffline] = useState(false);
  const [isRetryingCloud, setIsRetryingCloud] = useState(false);
  const seedAttemptedRef = useRef(false);

  const ensureSeedOnce = async () => {
    if (seedAttemptedRef.current) {
      return;
    }
    seedAttemptedRef.current = true;
    try {
      await ensureInitialSeedIfNeeded();
    } catch (err) {
      seedAttemptedRef.current = false;
      throw err;
    }
  };

  const handleCloudError = (err: unknown) => {
    if (isOfflineFirestoreError(err)) {
      setCloudOffline(true);
      setCloudReady(true);
      setManagerAuthLoaded(true);
      return;
    }
    setFatalError(err);
  };

  // Manager live collection slices
  const [cloudUsers, setCloudUsers] = useState<
    Omit<ClientUser, 'orders' | 'notifications'>[]
  >([]);
  const [cloudOrders, setCloudOrders] = useState<RemittanceOrder[]>([]);
  const [cloudWithdrawals, setCloudWithdrawals] = useState<WithdrawalOrder[]>([]);
  const [cloudInvites, setCloudInvites] = useState<InviteToken[]>([]);

  // Active user live collection slices
  const [scopedUserDoc, setScopedUserDoc] = useState<{
    loaded: boolean;
    user: Omit<ClientUser, 'orders' | 'notifications'> | null;
  }>({ loaded: false, user: null });
  const [scopedUserOrders, setScopedUserOrders] = useState<RemittanceOrder[]>([]);
  const [scopedUserWithdrawals, setScopedUserWithdrawals] = useState<
    WithdrawalOrder[]
  >([]);
  const [scopedUserNotifications, setScopedUserNotifications] = useState<
    UserNotification[]
  >([]);

  // Invite URL check state
  const [inviteTokenParam, setInviteTokenParam] = useState<string | null>(() =>
    getInviteTokenFromUrl(),
  );
  const [cloudInviteCheck, setCloudInviteCheck] = useState<{
    token: string;
    checked: boolean;
    invite: InviteToken | null;
  } | null>(null);

  const [showUserLoginScreen, setShowUserLoginScreen] = useState(false);
  const [isNewOrderOpen, setIsNewOrderOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isLandlordLoginOpen, setIsLandlordLoginOpen] = useState(false);
  const [isLandlordViewActive, setIsLandlordViewActive] = useState(false);
  const [landlordSession, setLandlordSession] = useState<LandlordSession | null>(
    null,
  );
  const landlordSessionRef = useRef<LandlordSession | null>(null);
  landlordSessionRef.current = landlordSession;
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Persist local cache + session pointer
  useEffect(() => {
    try {
      window.localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({
          authenticatedUserId: state.authenticatedUserId,
          isManagerAuthenticated: state.isManagerAuthenticated,
        }),
      );
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  // Apply live aesthetic customization across document
  useEffect(() => {
    applyThemeToDocument(state.theme);
  }, [state.theme]);

  // Sync popstate navigation
  useEffect(() => {
    const handlePopState = () => {
      setInviteTokenParam(getInviteTokenFromUrl());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Live ticker to evaluate monthly license expiration automatically
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const retryCloudConnection = async () => {
    if (!isFirebaseConfigured || isRetryingCloud) {
      return;
    }
    setIsRetryingCloud(true);
    try {
      const online = await testConnection();
      setCloudTransportReady(true);
      if (!online) {
        setCloudOffline(true);
        setCloudReady(true);
        setManagerAuthLoaded(true);
        return;
      }
      await ensureSeedOnce();
      setCloudOffline(false);
      setCloudReady(true);
    } catch (err) {
      setCloudTransportReady(true);
      handleCloudError(err);
    } finally {
      setIsRetryingCloud(false);
    }
  };

  // Boot cloud connection and resolve active Firestore transport before attaching listeners
  useEffect(() => {
    if (!isFirebaseConfigured) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const online = await testConnection();
        if (cancelled) {
          return;
        }
        setCloudTransportReady(true);
        if (!online) {
          setCloudOffline(true);
          setCloudReady(true);
          setManagerAuthLoaded(true);
          return;
        }
        await ensureSeedOnce();
        if (!cancelled) {
          setCloudOffline(false);
          setCloudReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          setCloudTransportReady(true);
          handleCloudError(err);
        }
      }
    })();

    const handleWindowOnline = () => {
      void (async () => {
        try {
          const online = await testConnection();
          if (cancelled) {
            return;
          }
          setCloudTransportReady(true);
          if (!online) {
            return;
          }
          await ensureSeedOnce();
          if (!cancelled) {
            setCloudOffline(false);
            setCloudReady(true);
          }
        } catch (err) {
          if (!cancelled) {
            handleCloudError(err);
          }
        }
      })();
    };
    window.addEventListener('online', handleWindowOnline);

    return () => {
      cancelled = true;
      window.removeEventListener('online', handleWindowOnline);
    };
  }, []);

  // Attach global listeners (app_config, license & manager_auth) once transport is resolved
  useEffect(() => {
    if (!isFirebaseConfigured || !cloudTransportReady) {
      return;
    }

    let cancelled = false;

    const unsubConfig = subscribeAppConfig(
      (config) => {
        if (config) {
          setCloudOffline(false);
          void ensureSeedOnce().catch((err) => {
            if (!cancelled) {
              handleCloudError(err);
            }
          });
          setState((prev) => ({
            ...prev,
            exchangeRate: config.exchangeRate,
            theme: config.theme,
          }));
        }
        setCloudReady(true);
      },
      (err) => handleCloudError(err),
    );

    const unsubLicense = subscribeLicenseState(
      (license) => {
        if (license) {
          setCloudOffline(false);
          setState((prev) => ({
            ...prev,
            license,
          }));
        }
      },
      (err) => handleCloudError(err),
    );

    const unsubManager = subscribeManagerAuth(
      (profile) => {
        if (profile) {
          setCloudOffline(false);
          void ensureSeedOnce().catch((err) => {
            if (!cancelled) {
              handleCloudError(err);
            }
          });
        }
        setManagerAuthLoaded(true);
        setState((prev) => ({
          ...prev,
          managerProfile: profile,
          isManagerAuthenticated: Boolean(
            prev.isManagerAuthenticated &&
              profile &&
              (!profile.openAccess || Boolean(landlordSessionRef.current)),
          ),
        }));
      },
      (err) => handleCloudError(err),
    );

    return () => {
      cancelled = true;
      unsubConfig();
      unsubLicense();
      unsubManager();
    };
  }, [cloudTransportReady]);

  // Subscribe to invite token in real time when present in URL
  useEffect(() => {
    if (!inviteTokenParam || !TOKEN_FORMAT_REGEX.test(inviteTokenParam)) {
      setCloudInviteCheck(null);
      return;
    }

    if (!isFirebaseConfigured || !cloudTransportReady) {
      return;
    }

    setCloudInviteCheck({
      token: inviteTokenParam,
      checked: false,
      invite: null,
    });

    const unsub = subscribeInviteToken(
      inviteTokenParam,
      (result) => {
        setCloudOffline(false);
        setCloudInviteCheck({
          token: inviteTokenParam,
          checked: result.checked,
          invite: result.invite,
        });
      },
      (err) => handleCloudError(err),
    );

    return () => unsub();
  }, [inviteTokenParam, cloudTransportReady]);

  // Subscribe to all business collections in real time when Manager is signed in
  useEffect(() => {
    if (!isFirebaseConfigured || !cloudTransportReady || !state.isManagerAuthenticated) {
      return;
    }

    const unsub = subscribeManagerCollections(
      {
        onUsers: setCloudUsers,
        onOrders: setCloudOrders,
        onWithdrawals: setCloudWithdrawals,
        onInvites: setCloudInvites,
      },
      (err) => handleCloudError(err),
    );

    return () => unsub();
  }, [state.isManagerAuthenticated, cloudTransportReady]);

  // Subscribe to scoped user collections in real time when Client User is signed in
  useEffect(() => {
    const uid = state.authenticatedUserId;
    if (
      !isFirebaseConfigured ||
      !cloudTransportReady ||
      !uid ||
      state.isManagerAuthenticated
    ) {
      setScopedUserDoc({ loaded: false, user: null });
      return;
    }

    setScopedUserDoc({ loaded: false, user: null });

    const unsub = subscribeUserCollections(
      uid,
      {
        onUser: (user) => {
          setScopedUserDoc({ loaded: true, user });
          if (!user) {
            setState((prev) => ({
              ...prev,
              authenticatedUserId: null,
            }));
          }
        },
        onOrders: setScopedUserOrders,
        onWithdrawals: setScopedUserWithdrawals,
        onNotifications: setScopedUserNotifications,
      },
      (err) => handleCloudError(err),
    );

    return () => unsub();
  }, [state.authenticatedUserId, state.isManagerAuthenticated, cloudTransportReady]);

  useEffect(() => {
    if (!toastMessage) {
      return;
    }
    const timer = window.setTimeout(() => {
      setToastMessage(null);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Assemble Manager's live users list with nested orders
  const managerUsers = useMemo<ClientUser[]>(() => {
    if (!isFirebaseConfigured) {
      return state.users;
    }
    const ordersByUser = new Map<string, RemittanceOrder[]>();
    for (const order of cloudOrders) {
      const uid = order.userId || '';
      if (!uid) continue;
      const existing = ordersByUser.get(uid);
      if (existing) {
        existing.push(order);
      } else {
        ordersByUser.set(uid, [order]);
      }
    }
    return cloudUsers.map((u) => ({
      ...u,
      orders: ordersByUser.get(u.id) ?? [],
      notifications: [],
    }));
  }, [cloudUsers, cloudOrders, state.users]);

  const effectiveWithdrawals = isFirebaseConfigured
    ? state.isManagerAuthenticated
      ? cloudWithdrawals
      : scopedUserWithdrawals
    : state.withdrawalOrders;

  const effectiveInviteTokens = isFirebaseConfigured
    ? cloudInvites
    : state.inviteTokens;

  // Assemble active Client User
  const activeUser = useMemo<ClientUser | null>(() => {
    if (!state.authenticatedUserId) {
      return null;
    }
    if (!isFirebaseConfigured) {
      return (
        state.users.find((u) => u.id === state.authenticatedUserId) ?? null
      );
    }
    if (!scopedUserDoc.user) {
      return null;
    }
    return {
      ...scopedUserDoc.user,
      orders: scopedUserOrders,
      notifications: scopedUserNotifications,
    };
  }, [
    state.authenticatedUserId,
    state.users,
    scopedUserDoc.user,
    scopedUserOrders,
    scopedUserNotifications,
  ]);

  const isHydratingUserSession =
    isFirebaseConfigured &&
    Boolean(state.authenticatedUserId) &&
    !state.isManagerAuthenticated &&
    !scopedUserDoc.loaded;

  const activeUserWithdrawals = activeUser
    ? effectiveWithdrawals.filter((w) => w.userId === activeUser.id)
    : [];

  const activeUserNotifications = activeUser?.notifications ?? [];
  const unreadNotifications = activeUserNotifications.filter((n) => !n.read);

  // Real-time license evaluation & user quota calculation
  const effectiveLicenseStatus = getEffectiveLicenseStatus(state.license, nowMs);
  const isLicenseOperational = isLicenseStatusOperational(effectiveLicenseStatus);
  const occupiedSlots = isFirebaseConfigured
    ? state.isManagerAuthenticated
      ? Math.max(managerUsers.length, state.license.activeUserCount)
      : state.license.activeUserCount
    : state.users.length;

  // Evaluate invite token validity strictly against Firestore cloud & license quota
  const inviteValidation = (() => {
    if (!inviteTokenParam) {
      return {
        hasInvite: false as const,
        isValid: false,
        isChecking: false,
        reason: '',
      };
    }
    if (!TOKEN_FORMAT_REGEX.test(inviteTokenParam)) {
      return {
        hasInvite: true as const,
        isValid: false,
        isChecking: false,
        reason: 'El formato del enlace de invitación es inválido.',
      };
    }

    if (!isFirebaseConfigured) {
      const localToken = state.inviteTokens.find(
        (t) => t.token === inviteTokenParam,
      );
      if (!localToken) {
        return {
          hasInvite: true as const,
          isValid: false,
          isChecking: false,
          reason:
            'Este enlace de invitación no existe, fue revocado o ha expirado.',
        };
      }
      if (localToken.status !== 'unused') {
        return {
          hasInvite: true as const,
          isValid: false,
          isChecking: false,
          reason:
            localToken.status === 'revoked'
              ? 'Este enlace de invitación fue revocado por el Manager.'
              : 'Este enlace de invitación de un solo uso ya fue utilizado y ha quedado invalidado permanentemente.',
        };
      }
      if (effectiveLicenseStatus === 'suspended') {
        return {
          hasInvite: true as const,
          isValid: false,
          isChecking: false,
          reason:
            'La licencia del negocio está suspendida temporalmente. Contacta al Manager para reactivar el servicio.',
        };
      }
      if (effectiveLicenseStatus === 'expired') {
        return {
          hasInvite: true as const,
          isValid: false,
          isChecking: false,
          reason:
            'La licencia mensual del negocio ha vencido. El Manager debe renovar el plan antes de registrar nuevos usuarios.',
        };
      }
      if (occupiedSlots >= state.license.maxUsers) {
        return {
          hasInvite: true as const,
          isValid: false,
          isChecking: false,
          reason: `Se alcanzó el límite de ${state.license.maxUsers} usuarios de la ${state.license.planName}. ${getRecommendedUpgradeMessage(state.license.maxUsers)}`,
        };
      }
      return {
        hasInvite: true as const,
        isValid: true,
        isChecking: false,
        reason: '',
      };
    }

    if (
      !cloudInviteCheck ||
      cloudInviteCheck.token !== inviteTokenParam ||
      !cloudInviteCheck.checked
    ) {
      return {
        hasInvite: true as const,
        isValid: false,
        isChecking: true,
        reason: '',
      };
    }

    const invite = cloudInviteCheck.invite;
    if (!invite) {
      return {
        hasInvite: true as const,
        isValid: false,
        isChecking: false,
        reason:
          'Este enlace de invitación no existe, fue revocado o ha expirado.',
      };
    }

    if (invite.status === 'used') {
      return {
        hasInvite: true as const,
        isValid: false,
        isChecking: false,
        reason:
          'Este enlace de invitación de un solo uso ya fue utilizado y ha quedado invalidado permanentemente.',
      };
    }

    if (invite.status === 'revoked') {
      return {
        hasInvite: true as const,
        isValid: false,
        isChecking: false,
        reason: 'Este enlace de invitación fue revocado por el Manager.',
      };
    }

    if (effectiveLicenseStatus === 'suspended') {
      return {
        hasInvite: true as const,
        isValid: false,
        isChecking: false,
        reason:
          'La licencia del negocio está suspendida temporalmente. Contacta al Manager para reactivar el servicio.',
      };
    }

    if (effectiveLicenseStatus === 'expired') {
      return {
        hasInvite: true as const,
        isValid: false,
        isChecking: false,
        reason:
          'La licencia mensual del negocio ha vencido. El Manager debe renovar la suscripción para habilitar nuevos registros.',
      };
    }

    if (occupiedSlots >= state.license.maxUsers) {
      return {
        hasInvite: true as const,
        isValid: false,
        isChecking: false,
        reason: `Se alcanzó el límite de ${state.license.maxUsers} usuarios de la ${state.license.planName}. ${getRecommendedUpgradeMessage(state.license.maxUsers)}`,
      };
    }

    return {
      hasInvite: true as const,
      isValid: true,
      isChecking: false,
      reason: '',
    };
  })();

  const clearInviteFromUrl = () => {
    setInviteTokenParam(null);
    setCloudInviteCheck(null);
    try {
      window.history.replaceState({}, '', window.location.pathname);
    } catch {
      // Ignore history restrictions
    }
  };

  const activeView: RoleView = inviteValidation.hasInvite
    ? 'user'
    : activeUser || isHydratingUserSession || showUserLoginScreen
      ? 'user'
      : 'manager';

  const handleSetupManager = async (payload: {
    fullName: string;
    email: string;
    password: string;
  }) => {
    const salt = generateSalt();
    const hash = await hashPassword(payload.password, salt);
    const newProfile: ManagerProfile = {
      fullName: payload.fullName,
      email: payload.email,
      passwordHash: hash,
      passwordSalt: salt,
      openAccess: false,
      mustChangePassword: false,
      createdAt: new Date().toISOString(),
    };

    if (isFirebaseConfigured) {
      await setupManagerInCloud(newProfile);
    }

    setState((prev) => ({
      ...prev,
      managerProfile: newProfile,
      isManagerAuthenticated: true,
      authenticatedUserId: null,
    }));
    setShowUserLoginScreen(false);
    setToastMessage(
      `Credenciales de Manager configuradas en la nube. Bienvenido, ${newProfile.fullName}.`,
    );
  };

  const handleLoginManager = () => {
    setState((prev) => ({
      ...prev,
      isManagerAuthenticated: true,
      authenticatedUserId: null,
    }));
    setShowUserLoginScreen(false);
    setToastMessage('Acceso de Manager concedido.');
  };

  const handleLogoutManager = () => {
    const token = landlordSession?.token;
    if (token) {
      void fetch('/api/landlord/logout', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }).catch(() => {
        // Ignore network failure on logout
      });
    }
    setLandlordSession(null);
    setIsLandlordViewActive(false);
    setState((prev) => ({
      ...prev,
      isManagerAuthenticated: false,
    }));
    setToastMessage('Sesión de Manager bloqueada.');
  };

  const handleUpdateManagerProfile = (payload: {
    fullName: string;
    email: string;
    newPassword?: string;
  }) => {
    if (!isLicenseOperational) {
      setToastMessage('Licencia inactiva: renueva la licencia para editar el perfil.');
      return;
    }
    const existing = state.managerProfile;
    if (!existing) {
      return;
    }

    void (async () => {
      try {
        let passwordSalt = existing.passwordSalt;
        let passwordHash = existing.passwordHash;
        if (payload.newPassword && payload.newPassword.trim() !== '') {
          passwordSalt = generateSalt();
          passwordHash = await hashPassword(payload.newPassword, passwordSalt);
        }
        const updatedAt = new Date().toISOString();

        if (isFirebaseConfigured) {
          await updateManagerProfileInCloud({
            fullName: payload.fullName,
            email: payload.email,
            passwordHash,
            passwordSalt,
            updatedAt,
          });
        } else {
          setState((prev) => ({
            ...prev,
            managerProfile: {
              ...existing,
              fullName: payload.fullName,
              email: payload.email,
              passwordHash,
              passwordSalt,
              openAccess: false,
              mustChangePassword: false,
              updatedAt,
            },
          }));
        }
        setToastMessage(
          'Datos del perfil de Manager actualizados y sincronizados.',
        );
      } catch (err) {
        handleCloudError(err);
      }
    })();
  };

  const handleGenerateInviteToken = (): InviteToken | null => {
    if (!isLicenseOperational) {
      setToastMessage(
        'La licencia mensual está vencida o suspendida. Renueva el plan para generar invitaciones.',
      );
      return null;
    }
    if (occupiedSlots >= state.license.maxUsers) {
      setToastMessage(
        `Cupo lleno (${occupiedSlots}/${state.license.maxUsers} usuarios). ${getRecommendedUpgradeMessage(state.license.maxUsers)}`,
      );
      return null;
    }

    const token = generateCryptographicToken();
    const createdBy = state.managerProfile?.fullName || 'Manager';
    const newInvite: InviteToken = {
      token,
      status: 'unused',
      createdAt: new Date().toISOString(),
      createdBy,
    };

    if (isFirebaseConfigured) {
      void createInviteTokenInCloud(newInvite).catch((err) => {
        handleCloudError(err);
      });
    } else {
      setState((prev) => ({
        ...prev,
        inviteTokens: [newInvite, ...prev.inviteTokens],
      }));
    }

    setToastMessage(
      'Enlace de invitación de un solo uso guardado en la nube.',
    );
    return newInvite;
  };

  const handleRevokeInviteToken = (token: string) => {
    if (isFirebaseConfigured) {
      void revokeInviteTokenInCloud(token)
        .then(() => {
          setToastMessage('Enlace de invitación revocado permanentemente.');
        })
        .catch((err) => handleCloudError(err));
      return;
    }

    setState((prev) => ({
      ...prev,
      inviteTokens: prev.inviteTokens.map((t) =>
        t.token === token && t.status === 'unused'
          ? { ...t, status: 'revoked' }
          : t,
      ),
    }));
    setToastMessage('Enlace de invitación revocado.');
  };

  const handleLoginUser = async (
    username: string,
    password: string,
  ): Promise<string | null> => {
    if (isFirebaseConfigured) {
      try {
        const matched = await authenticateUserInCloud(username, password);
        if (!matched) {
          return 'Usuario o contraseña incorrectos.';
        }
        clearInviteFromUrl();
        setShowUserLoginScreen(false);
        setState((prev) => ({
          ...prev,
          authenticatedUserId: matched.id,
          isManagerAuthenticated: false,
        }));
        setToastMessage(`Bienvenido, ${matched.name}.`);
        return null;
      } catch (err) {
        if (isOfflineFirestoreError(err)) {
          setCloudOffline(true);
          return 'Sin conexión con la nube de Firebase. Verifica tu internet e inténtalo de nuevo.';
        }
        handleCloudError(err);
        return 'Error al verificar credenciales en la nube.';
      }
    }

    const normalized = username.trim().toLowerCase();
    for (const user of state.users) {
      if (user.username.toLowerCase() === normalized) {
        const ok = await verifyPassword(
          password,
          user.passwordSalt,
          user.passwordHash,
        );
        if (ok) {
          clearInviteFromUrl();
          setShowUserLoginScreen(false);
          setState((prev) => ({
            ...prev,
            authenticatedUserId: user.id,
            isManagerAuthenticated: false,
          }));
          setToastMessage(`Bienvenido, ${user.name}.`);
          return null;
        }
      }
    }
    return 'Usuario o contraseña incorrectos.';
  };

  const handleRegisterWithInvite = async (payload: {
    name: string;
    username: string;
    password: string;
  }): Promise<string | null> => {
    if (!inviteTokenParam || !inviteValidation.isValid) {
      return 'El enlace de invitación ya fue utilizado o no es válido.';
    }

    const salt = generateSalt();
    const hash = await hashPassword(payload.password, salt);

    if (isFirebaseConfigured) {
      try {
        const newUser = await registerUserWithInviteTransaction({
          token: inviteTokenParam,
          name: payload.name,
          username: payload.username,
          passwordHash: hash,
          passwordSalt: salt,
        });

        clearInviteFromUrl();
        setShowUserLoginScreen(false);
        setState((prev) => ({
          ...prev,
          authenticatedUserId: newUser.id,
          isManagerAuthenticated: false,
        }));
        setToastMessage(
          `Cuenta creada mediante invitación exclusiva. Sesión iniciada como ${newUser.name}.`,
        );
        return null;
      } catch (err) {
        const code = err instanceof Error ? err.message : '';
        if (code === 'INVITE_ALREADY_USED') {
          return 'Este enlace de invitación ya fue utilizado desde otro dispositivo.';
        }
        if (code === 'INVITE_REVOKED') {
          return 'Este enlace de invitación fue revocado por el Manager.';
        }
        if (code === 'INVITE_NOT_FOUND') {
          return 'Este enlace de invitación no existe o ha expirado.';
        }
        if (code === 'USERNAME_TAKEN') {
          return 'Este nombre de usuario ya está registrado. Elige otro.';
        }
        if (code === 'INVALID_USERNAME') {
          return 'El nombre de usuario contiene caracteres inválidos.';
        }
        if (code === 'LICENSE_SUSPENDED') {
          return 'La licencia del negocio está suspendida temporalmente. Contacta al Manager.';
        }
        if (code === 'LICENSE_EXPIRED') {
          return 'La licencia mensual del negocio ha vencido. El Manager debe renovarla para habilitar registros.';
        }
        if (code === 'USER_LIMIT_REACHED') {
          return `Se alcanzó el límite de ${state.license.maxUsers} usuarios de la ${state.license.planName}. ${getRecommendedUpgradeMessage(state.license.maxUsers)}`;
        }
        if (isOfflineFirestoreError(err)) {
          setCloudOffline(true);
          return 'Sin conexión con la nube de Firebase. Verifica tu internet e inténtalo de nuevo.';
        }
        handleCloudError(err);
        return 'No se pudo completar el registro en la nube.';
      }
    }

    if (!isLicenseOperational) {
      return 'La licencia mensual está vencida o suspendida. No se permiten nuevos registros.';
    }
    if (state.users.length >= state.license.maxUsers) {
      return `Se alcanzó el límite de ${state.license.maxUsers} usuarios de la ${state.license.planName}. ${getRecommendedUpgradeMessage(state.license.maxUsers)}`;
    }

    if (
      state.users.some(
        (u) => u.username.toLowerCase() === payload.username.toLowerCase(),
      )
    ) {
      return 'Este nombre de usuario ya está registrado. Elige otro.';
    }

    const nowIso = new Date().toISOString();
    const newUser: ClientUser = {
      id: `usr-${Date.now()}`,
      name: payload.name,
      username: payload.username,
      passwordHash: hash,
      passwordSalt: salt,
      debtUsd: 0,
      debtCup: 0,
      inviteTokenUsed: inviteTokenParam,
      createdAt: nowIso,
      orders: [],
      notifications: [],
    };

    const consumedToken = inviteTokenParam;
    setState((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      license: {
        ...prev.license,
        activeUserCount: prev.users.length + 1,
        updatedAt: nowIso,
      },
      inviteTokens: prev.inviteTokens.map((t) =>
        t.token === consumedToken
          ? {
              ...t,
              status: 'used',
              usedAt: nowIso,
              usedByUserId: newUser.id,
              usedByUsername: newUser.username,
            }
          : t,
      ),
      authenticatedUserId: newUser.id,
      isManagerAuthenticated: false,
    }));

    clearInviteFromUrl();
    setShowUserLoginScreen(false);
    setToastMessage(
      `Cuenta creada mediante invitación exclusiva. Sesión iniciada como ${newUser.name}.`,
    );
    return null;
  };

  const handleLogoutUser = () => {
    setState((prev) => ({
      ...prev,
      authenticatedUserId: null,
    }));
    setIsNewOrderOpen(false);
    setIsNotificationsOpen(false);
    setShowUserLoginScreen(true);
    setToastMessage('Sesión de usuario cerrada.');
  };

  const handleSaveOrder = (payload: {
    senderName: string;
    confirmationCode: string;
    originalUsdAmount: number;
    currency: Currency;
    receiptImageUrl?: string;
  }) => {
    if (!activeUser) {
      return;
    }
    if (!isLicenseOperational) {
      setToastMessage('Licencia vencida o suspendida: no se pueden crear nuevas órdenes.');
      return;
    }

    const calculatedAmount =
      payload.currency === 'USD'
        ? Number(payload.originalUsdAmount.toFixed(2))
        : Number((payload.originalUsdAmount * state.exchangeRate).toFixed(2));

    const newOrder: RemittanceOrder & { userId: string } = {
      id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: activeUser.id,
      senderName: payload.senderName,
      confirmationCode: payload.confirmationCode,
      originalUsdAmount: payload.originalUsdAmount,
      currency: payload.currency,
      exchangeRateUsed: state.exchangeRate,
      amount: calculatedAmount,
      status: 'Pendiente',
      createdAt: new Date().toISOString(),
      receiptImageUrl: payload.receiptImageUrl,
    };

    if (isFirebaseConfigured) {
      void createOrderInCloud(newOrder)
        .then(() => {
          setToastMessage(
            `Orden de ${activeUser.name} enviada en tiempo real (${formatCurrencyAmount(calculatedAmount, payload.currency)}).`,
          );
        })
        .catch((err) => handleCloudError(err));
      return;
    }

    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === activeUser.id ? { ...u, orders: [newOrder, ...u.orders] } : u,
      ),
    }));

    setToastMessage(
      `Orden de ${activeUser.name} registrada como Pendiente (${formatCurrencyAmount(calculatedAmount, payload.currency)}).`,
    );
  };

  const handleConfirmOrder = (userId: string, orderId: string) => {
    if (!isLicenseOperational) {
      setToastMessage('Licencia vencida o suspendida: no se pueden confirmar órdenes.');
      return;
    }
    const targetUser = managerUsers.find((u) => u.id === userId) ?? activeUser;
    const targetOrder = targetUser?.orders.find((o) => o.id === orderId);
    if (!targetUser || !targetOrder || targetOrder.status === 'Confirmada') {
      return;
    }

    if (isFirebaseConfigured) {
      void confirmOrderTransaction(userId, orderId)
        .then(() => {
          setToastMessage(
            `Orden de ${targetUser.name} confirmada. Se descontaron ${formatCurrencyAmount(targetOrder.amount, targetOrder.currency)} de su deuda.`,
          );
        })
        .catch((err) => handleCloudError(err));
      return;
    }

    setState((prev) => ({
      ...prev,
      users: prev.users.map((user) => {
        if (user.id !== userId) {
          return user;
        }
        const order = user.orders.find((o) => o.id === orderId);
        if (!order || order.status === 'Confirmada') {
          return user;
        }
        const updatedOrders = user.orders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: 'Confirmada' as const,
                confirmedAt: new Date().toISOString(),
              }
            : o,
        );
        const nextDebtUsd =
          order.currency === 'USD'
            ? Number((user.debtUsd - order.amount).toFixed(2))
            : user.debtUsd;
        const nextDebtCup =
          order.currency === 'CUP'
            ? Number((user.debtCup - order.amount).toFixed(2))
            : user.debtCup;

        return {
          ...user,
          debtUsd: nextDebtUsd,
          debtCup: nextDebtCup,
          orders: updatedOrders,
        };
      }),
    }));

    setToastMessage(
      `Orden de ${targetUser.name} confirmada. Se descontaron ${formatCurrencyAmount(targetOrder.amount, targetOrder.currency)} de su deuda.`,
    );
  };

  const handleRequestWithdrawal = () => {
    if (!activeUser) {
      return;
    }
    if (!isLicenseOperational) {
      setToastMessage('Licencia vencida o suspendida: no se pueden solicitar retiros.');
      return;
    }
    const confirmedOrders = activeUser.orders.filter(
      (o) => o.status === 'Confirmada',
    );
    const hasPendingWithdrawal = activeUserWithdrawals.some(
      (w) => w.status === 'Pendiente de Pago',
    );

    if (confirmedOrders.length === 0 || hasPendingWithdrawal) {
      return;
    }

    const chronological = [...confirmedOrders].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );

    const totalUsd = Number(
      chronological
        .filter((o) => o.currency === 'USD')
        .reduce((sum, o) => sum + o.amount, 0)
        .toFixed(2),
    );
    const totalCup = Number(
      chronological
        .filter((o) => o.currency === 'CUP')
        .reduce((sum, o) => sum + o.amount, 0)
        .toFixed(2),
    );

    const sequence = effectiveWithdrawals.length + 1;
    const code = `RET-${String(sequence).padStart(4, '0')}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

    const newWithdrawal: WithdrawalOrder = {
      id: `wd-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      code,
      userId: activeUser.id,
      userName: activeUser.name,
      createdAt: new Date().toISOString(),
      status: 'Pendiente de Pago',
      orderCount: chronological.length,
      totalUsd,
      totalCup,
      orderIds: chronological.map((o) => o.id),
      startDate: chronological[0].createdAt,
      endDate: chronological[chronological.length - 1].createdAt,
    };

    if (isFirebaseConfigured) {
      void createWithdrawalInCloud(newWithdrawal)
        .then(() => {
          setToastMessage(
            `Orden General de Retiro ${code} de ${activeUser.name} enviada al Manager.`,
          );
        })
        .catch((err) => handleCloudError(err));
      return;
    }

    setState((prev) => ({
      ...prev,
      withdrawalOrders: [newWithdrawal, ...prev.withdrawalOrders],
    }));

    setToastMessage(
      `Orden General de Retiro ${code} de ${activeUser.name} enviada al Manager.`,
    );
  };

  const handlePayWithdrawal = (withdrawalId: string) => {
    if (!isLicenseOperational) {
      setToastMessage('Licencia vencida o suspendida: no se pueden pagar retiros.');
      return;
    }
    const target = effectiveWithdrawals.find((w) => w.id === withdrawalId);
    if (!target || target.status === 'Pagada') {
      return;
    }

    if (isFirebaseConfigured) {
      void payWithdrawalTransaction(target)
        .then(() => {
          setToastMessage(
            `Retiro ${target.code} de ${target.userName} pagado. Su ciclo se reinició a 0 sin alterar sus deudas.`,
          );
        })
        .catch((err) => handleCloudError(err));
      return;
    }

    const targetUser = state.users.find((u) => u.id === target.userId);
    const activeDebtUsd = targetUser ? Math.max(0, targetUser.debtUsd) : 0;
    const activeDebtCup = targetUser ? Math.max(0, targetUser.debtCup) : 0;

    const discountUsd = Number(
      Math.min(target.totalUsd, activeDebtUsd).toFixed(2),
    );
    const discountCup = Number(
      Math.min(target.totalCup, activeDebtCup).toFixed(2),
    );
    const netUsd = Number(Math.max(0, target.totalUsd - discountUsd).toFixed(2));
    const netCup = Number(Math.max(0, target.totalCup - discountCup).toFixed(2));

    setState((prev) => ({
      ...prev,
      users: prev.users.map((user) =>
        user.id === target.userId ? { ...user, orders: [] } : user,
      ),
      withdrawalOrders: prev.withdrawalOrders.map((wd) =>
        wd.id === withdrawalId
          ? {
              ...wd,
              status: 'Pagada' as const,
              paidAt: new Date().toISOString(),
              debtDiscountUsdSnapshot: discountUsd,
              debtDiscountCupSnapshot: discountCup,
              netUsdSnapshot: netUsd,
              netCupSnapshot: netCup,
            }
          : wd,
      ),
    }));

    setToastMessage(
      `Retiro ${target.code} de ${target.userName} pagado. Su ciclo se reinició a 0 sin alterar sus deudas.`,
    );
  };

  const handleUpdateExchangeRate = (nextRate: number) => {
    if (!isLicenseOperational) {
      setToastMessage('Licencia vencida o suspendida: no se puede cambiar la tasa.');
      return;
    }
    if (isFirebaseConfigured) {
      void updateAppConfigInCloud({
        exchangeRate: nextRate,
        theme: state.theme,
      })
        .then(() => {
          setToastMessage(
            `Tasa de cambio oficial actualizada en tiempo real: 1 USD = ${new Intl.NumberFormat('es-ES').format(nextRate)} CUP.`,
          );
        })
        .catch((err) => handleCloudError(err));
      return;
    }

    setState((prev) => ({
      ...prev,
      exchangeRate: nextRate,
    }));
    setToastMessage(
      `Tasa de cambio oficial actualizada: 1 USD = ${new Intl.NumberFormat('es-ES').format(nextRate)} CUP.`,
    );
  };

  const handleAddUserDebt = (
    userId: string,
    addUsd: number,
    addCup: number,
  ) => {
    if (!isLicenseOperational) {
      setToastMessage('Licencia vencida o suspendida: no se pueden ajustar deudas.');
      return;
    }
    const targetUser = managerUsers.find((u) => u.id === userId);
    if (!targetUser || (addUsd <= 0 && addCup <= 0)) {
      return;
    }

    if (isFirebaseConfigured) {
      void adjustUserDebtTransaction({
        userId,
        mode: 'add',
        amountUsd: addUsd,
        amountCup: addCup,
      })
        .then(({ appliedUsd, appliedCup }) => {
          const parts: string[] = [];
          if (appliedUsd > 0) parts.push(`${formatUsd(appliedUsd)} USD`);
          if (appliedCup > 0) parts.push(formatCup(appliedCup));
          setToastMessage(
            `Se añadió ${parts.join(' y ')} a la deuda de ${targetUser.name} y se notificó al cliente.`,
          );
        })
        .catch((err) => handleCloudError(err));
      return;
    }

    const nowIso = new Date().toISOString();
    const parts: string[] = [];
    if (addUsd > 0) parts.push(`${formatUsd(addUsd)} USD`);
    if (addCup > 0) parts.push(formatCup(addCup));
    const breakdownText = parts.join(' y ');

    const newNotification: UserNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId,
      title: 'Abono / Deuda añadida por el Manager',
      message: `Se ha abonado/añadido a tu cuenta la cantidad de ${breakdownText} por parte del Manager el ${formatDateTimeFull(nowIso)}.`,
      type: 'add',
      addedUsd: addUsd,
      addedCup: addCup,
      createdAt: nowIso,
      read: false,
    };

    setState((prev) => ({
      ...prev,
      users: prev.users.map((user) =>
        user.id === userId
          ? {
              ...user,
              debtUsd: Number((user.debtUsd + addUsd).toFixed(2)),
              debtCup: Number((user.debtCup + addCup).toFixed(2)),
              notifications: [newNotification, ...(user.notifications ?? [])],
            }
          : user,
      ),
    }));

    setToastMessage(
      `Se añadió ${breakdownText} a la deuda de ${targetUser.name} y se envió la notificación al cliente.`,
    );
  };

  const handleDeductUserDebt = (
    userId: string,
    deductUsd: number,
    deductCup: number,
  ) => {
    if (!isLicenseOperational) {
      setToastMessage('Licencia vencida o suspendida: no se pueden descontar deudas.');
      return;
    }
    const targetUser = managerUsers.find((u) => u.id === userId);
    if (!targetUser) {
      return;
    }

    if (isFirebaseConfigured) {
      void adjustUserDebtTransaction({
        userId,
        mode: 'deduct',
        amountUsd: deductUsd,
        amountCup: deductCup,
      })
        .then(({ appliedUsd, appliedCup }) => {
          if (appliedUsd <= 0 && appliedCup <= 0) {
            return;
          }
          const parts: string[] = [];
          if (appliedUsd > 0) parts.push(`${formatUsd(appliedUsd)} USD`);
          if (appliedCup > 0) parts.push(formatCup(appliedCup));
          setToastMessage(
            `Se descontó ${parts.join(' y ')} de la deuda de ${targetUser.name} y se notificó al cliente.`,
          );
        })
        .catch((err) => handleCloudError(err));
      return;
    }

    const availableUsd = Number(Math.max(0, targetUser.debtUsd).toFixed(2));
    const availableCup = Number(Math.max(0, targetUser.debtCup).toFixed(2));
    const appliedUsd = Number(
      Math.min(Math.max(0, deductUsd), availableUsd).toFixed(2),
    );
    const appliedCup = Number(
      Math.min(Math.max(0, deductCup), availableCup).toFixed(2),
    );

    if (appliedUsd <= 0 && appliedCup <= 0) {
      return;
    }

    const nowIso = new Date().toISOString();
    const parts: string[] = [];
    if (appliedUsd > 0) parts.push(`${formatUsd(appliedUsd)} USD`);
    if (appliedCup > 0) parts.push(formatCup(appliedCup));
    const breakdownText = parts.join(' y ');

    const newNotification: UserNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId,
      title: 'Descuento / Reducción de deuda por el Manager',
      message: `El Manager ha descontado/reducido de tu deuda la cantidad de ${breakdownText} el ${formatDateTimeFull(nowIso)}.`,
      type: 'deduct',
      addedUsd: 0,
      addedCup: 0,
      deductedUsd: appliedUsd,
      deductedCup: appliedCup,
      createdAt: nowIso,
      read: false,
    };

    setState((prev) => ({
      ...prev,
      users: prev.users.map((user) =>
        user.id === userId
          ? {
              ...user,
              debtUsd: Number(Math.max(0, user.debtUsd - appliedUsd).toFixed(2)),
              debtCup: Number(Math.max(0, user.debtCup - appliedCup).toFixed(2)),
              notifications: [newNotification, ...(user.notifications ?? [])],
            }
          : user,
      ),
    }));

    setToastMessage(
      `Se descontó ${breakdownText} de la deuda de ${targetUser.name} y se envió la notificación al cliente.`,
    );
  };

  const handleMarkNotificationRead = (notificationId: string) => {
    if (!activeUser) {
      return;
    }
    if (isFirebaseConfigured) {
      void markNotificationReadInCloud(notificationId).catch((err) =>
        handleCloudError(err),
      );
      return;
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.map((user) =>
        user.id === activeUser.id
          ? {
              ...user,
              notifications: (user.notifications ?? []).map((n) =>
                n.id === notificationId ? { ...n, read: true } : n,
              ),
            }
          : user,
      ),
    }));
  };

  const handleMarkAllNotificationsRead = () => {
    if (!activeUser) {
      return;
    }
    if (isFirebaseConfigured) {
      const ids = unreadNotifications.map((n) => n.id);
      void markAllNotificationsReadInCloud(ids).catch((err) =>
        handleCloudError(err),
      );
      return;
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.map((user) =>
        user.id === activeUser.id
          ? {
              ...user,
              notifications: (user.notifications ?? []).map((n) => ({
                ...n,
                read: true,
              })),
            }
          : user,
      ),
    }));
  };

  const handleUpdateTheme = (nextTheme: AppThemeSettings) => {
    if (!isLicenseOperational) {
      setToastMessage('Licencia inactiva: renueva la licencia para modificar la estética.');
      return;
    }
    const normalized = normalizeThemeSettings(nextTheme);
    setState((prev) => ({
      ...prev,
      theme: normalized,
    }));

    if (isFirebaseConfigured) {
      void updateAppConfigInCloud({
        exchangeRate: state.exchangeRate,
        theme: normalized,
      }).catch((err) => handleCloudError(err));
    }
  };

  const handleResetTheme = () => {
    if (!isLicenseOperational) {
      setToastMessage('Licencia inactiva: renueva la licencia para restablecer la estética.');
      return;
    }
    const resetTheme = { ...DEFAULT_THEME };
    setState((prev) => ({
      ...prev,
      theme: resetTheme,
    }));

    if (isFirebaseConfigured) {
      void updateAppConfigInCloud({
        exchangeRate: state.exchangeRate,
        theme: resetTheme,
      })
        .then(() => {
          setToastMessage('Estética predeterminada restablecida en la nube.');
        })
        .catch((err) => handleCloudError(err));
      return;
    }

    setToastMessage('Estética predeterminada restablecida.');
  };

  const handleOpenLandlordAccess = () => {
    if (landlordSession) {
      setIsLandlordViewActive(true);
      return;
    }
    setIsLandlordLoginOpen(true);
  };

  const handleAttemptLandlordLogin = async (
    email: string,
    password: string,
  ): Promise<boolean> => {
    try {
      const response = await fetch('/api/landlord/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        email?: string;
        token?: string;
        proofHash?: string;
      };
      if (!response.ok || !data.ok || !data.token || !data.proofHash || !data.email) {
        return false;
      }

      setLandlordSession({
        email: data.email,
        token: data.token,
        proofHash: data.proofHash,
      });
      setIsLandlordLoginOpen(false);
      setIsLandlordViewActive(true);
      setShowUserLoginScreen(false);
      setState((prev) => ({
        ...prev,
        isManagerAuthenticated: true,
        authenticatedUserId: null,
      }));
      setToastMessage('Sesión de Arrendador verificada. Bienvenido al Control de Licencia.');
      return true;
    } catch {
      return false;
    }
  };

  const handleLandlordLoginSuccess = (session: LandlordSession) => {
    setLandlordSession(session);
    setIsLandlordLoginOpen(false);
    setIsLandlordViewActive(true);
    setState((prev) => ({
      ...prev,
      isManagerAuthenticated: true,
      authenticatedUserId: null,
    }));
    setToastMessage('Sesión de Arrendador verificada. Bienvenido al Control de Licencia.');
  };

  const handleLandlordLogout = () => {
    const token = landlordSession?.token;
    if (token) {
      void fetch('/api/landlord/logout', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }).catch(() => {
        // Ignore network failure on logout
      });
    }
    setLandlordSession(null);
    setIsLandlordViewActive(false);
    setState((prev) => ({
      ...prev,
      isManagerAuthenticated: false,
    }));
    setToastMessage('Sesión de Arrendador cerrada.');
  };

  const handleUpdateLandlordCredentials = async (payload: {
    email: string;
    newPassword: string;
  }) => {
    if (!landlordSession) {
      throw new Error('Tu sesión de arrendador expiró. Inicia sesión nuevamente.');
    }

    const response = await fetch('/api/landlord/credentials/prepare', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${landlordSession.token}`,
      },
      body: JSON.stringify({
        newEmail: payload.email.trim().toLowerCase(),
        newPassword: payload.newPassword,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      email?: string;
      passwordSalt?: string;
      passwordHash?: string;
      proofHash?: string;
      error?: string;
    };

    if (
      !response.ok ||
      !data.ok ||
      !data.email ||
      !data.passwordSalt ||
      !data.passwordHash ||
      !data.proofHash
    ) {
      throw new Error(
        data.error || 'No se pudieron preparar las nuevas credenciales de arrendador.',
      );
    }

    if (isFirebaseConfigured) {
      await updateLandlordCredentialsInCloud({
        proofHash: data.proofHash,
        email: data.email,
        passwordHash: data.passwordHash,
        passwordSalt: data.passwordSalt,
        currentLicense: {
          planId: state.license.planId,
          status: state.license.status,
          expiresAt: state.license.expiresAt,
        },
      });
    }

    setLandlordSession((prev) =>
      prev ? { ...prev, email: data.email! } : prev,
    );
    setToastMessage(
      `Credenciales de Arrendador actualizadas en tiempo real (${data.email}).`,
    );
  };

  const handleSaveLicenseAsLandlord = async (
    payload: LandlordLicenseUpdatePayload,
  ) => {
    if (!landlordSession) {
      throw new Error('La sesión de arrendador expiró. Inicia sesión nuevamente.');
    }

    if (isFirebaseConfigured) {
      await updateLicenseAsLandlordInCloud({
        proofHash: landlordSession.proofHash,
        planId: payload.planId,
        monthlyPriceUsd: payload.monthlyPriceUsd,
        graceDays: payload.graceDays,
        paymentMessage: payload.paymentMessage,
        status: payload.status,
        expiresAtIso: payload.expiresAtIso,
        actualUserCount: occupiedSlots,
      });
      setToastMessage(
        `Licencia guardada en tiempo real · Expira ${formatDateTimeFull(payload.expiresAtIso)}.`,
      );
      return;
    }

    const plan = getPlanById(payload.planId);
    const expiresAtMs = Date.parse(payload.expiresAtIso);
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      license: {
        ...prev.license,
        planId: plan.id,
        planName: plan.name,
        maxUsers: plan.maxUsers,
        monthlyPriceUsd: payload.monthlyPriceUsd,
        graceDays: payload.graceDays,
        paymentMessage: payload.paymentMessage,
        activeUserCount: prev.users.length,
        status: payload.status,
        expiresAt: payload.expiresAtIso,
        expiresAtMs,
        updatedAt: nowIso,
      },
    }));
    setToastMessage('Configuración de licencia actualizada.');
  };

  const handleResetManagerOpen = async () => {
    if (!landlordSession) {
      throw new Error('La sesión de arrendador expiró. Inicia sesión nuevamente.');
    }

    const response = await fetch('/api/landlord/manager-access/prepare', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${landlordSession.token}`,
      },
      body: JSON.stringify({
        mode: 'open',
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      passwordSalt?: string;
      passwordHash?: string;
      proofHash?: string;
      error?: string;
    };

    if (!response.ok || !data.ok || !data.passwordSalt || !data.passwordHash || !data.proofHash) {
      throw new Error(
        data.error || 'No se pudo preparar la apertura de acceso del Manager.',
      );
    }

    if (isFirebaseConfigured) {
      await setManagerAccessFromLandlordInCloud({
        proofHash: data.proofHash,
        mode: 'open',
        passwordHash: data.passwordHash,
        passwordSalt: data.passwordSalt,
        currentLicense: {
          planId: state.license.planId,
          status: state.license.status,
          expiresAt: state.license.expiresAt,
        },
      });
    } else {
      setState((prev) => ({
        ...prev,
        managerProfile: prev.managerProfile
          ? {
              ...prev.managerProfile,
              fullName: 'Manager Pendiente',
              email: 'pendiente@configurar.local',
              passwordHash: data.passwordHash!,
              passwordSalt: data.passwordSalt!,
              openAccess: true,
              mustChangePassword: false,
              updatedAt: new Date().toISOString(),
            }
          : null,
        isManagerAuthenticated: false,
      }));
    }

    setToastMessage('Acceso del Manager dejado abierto para nueva configuración.');
  };

  const handleAssignManagerTempPassword = async (payload: {
    email: string;
    tempPassword?: string;
  }): Promise<{ email: string; tempPassword: string }> => {
    if (!landlordSession) {
      throw new Error('La sesión de arrendador expiró. Inicia sesión nuevamente.');
    }

    const response = await fetch('/api/landlord/manager-access/prepare', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${landlordSession.token}`,
      },
      body: JSON.stringify({
        mode: 'temp_password',
        email: payload.email.trim().toLowerCase(),
        tempPassword: payload.tempPassword,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      email?: string;
      tempPassword?: string;
      passwordSalt?: string;
      passwordHash?: string;
      proofHash?: string;
      error?: string;
    };

    if (
      !response.ok ||
      !data.ok ||
      !data.email ||
      !data.tempPassword ||
      !data.passwordSalt ||
      !data.passwordHash ||
      !data.proofHash
    ) {
      throw new Error(
        data.error || 'No se pudo generar la contraseña temporal del Manager.',
      );
    }

    if (isFirebaseConfigured) {
      await setManagerAccessFromLandlordInCloud({
        proofHash: data.proofHash,
        mode: 'temp_password',
        email: data.email,
        passwordHash: data.passwordHash,
        passwordSalt: data.passwordSalt,
        currentLicense: {
          planId: state.license.planId,
          status: state.license.status,
          expiresAt: state.license.expiresAt,
        },
      });
    } else {
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        managerProfile: {
          fullName:
            prev.managerProfile?.fullName &&
            prev.managerProfile.fullName !== 'Manager Pendiente'
              ? prev.managerProfile.fullName
              : 'Manager Principal',
          email: data.email!,
          passwordHash: data.passwordHash!,
          passwordSalt: data.passwordSalt!,
          openAccess: false,
          mustChangePassword: true,
          createdAt: prev.managerProfile?.createdAt ?? nowIso,
          updatedAt: nowIso,
        },
      }));
    }

    setToastMessage(`Contraseña temporal asignada a ${data.email}.`);
    return {
      email: data.email,
      tempPassword: data.tempPassword,
    };
  };

  const handleWipeOperationalData = async (): Promise<number> => {
    if (!landlordSession) {
      throw new Error('La sesión de arrendador expiró. Inicia sesión nuevamente.');
    }

    if (isFirebaseConfigured) {
      const result = await resetOperationalDataAsLandlordInCloud({
        proofHash: landlordSession.proofHash,
      });
      setCloudUsers([]);
      setCloudOrders([]);
      setCloudWithdrawals([]);
      setCloudInvites([]);
      setToastMessage(
        `Limpieza completada en Firestore (${result.deletedDocs} registros eliminados).`,
      );
      return result.deletedDocs;
    }

    const removedCount =
      state.users.length +
      state.withdrawalOrders.length +
      state.inviteTokens.length;
    setState((prev) => ({
      ...prev,
      users: [],
      withdrawalOrders: [],
      inviteTokens: [],
      authenticatedUserId: null,
      license: {
        ...prev.license,
        activeUserCount: 0,
        updatedAt: new Date().toISOString(),
      },
    }));
    setToastMessage('Datos operativos dejados en cero.');
    return removedCount;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--app-bg)] text-[#1E1B2E]">
      <TopBar
        brandName={state.theme.brandName}
        activeView={activeView}
        isUserAuthenticated={Boolean(activeUser)}
        isManagerAuthenticated={state.isManagerAuthenticated}
        isLandlordView={Boolean(isLandlordViewActive && landlordSession)}
        isLicenseOperational={isLicenseOperational}
        onOpenNewOrder={() => setIsNewOrderOpen(true)}
        onLogoutManager={handleLogoutManager}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6">
        {cloudOffline && isFirebaseConfigured && (
          <div
            role="alert"
            className="bg-[#FDF3E3] border border-[#F3DAB2] rounded-[var(--app-radius-card)] p-4 sm:px-5 shadow-[0_1px_4px_rgba(140,88,18,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3 min-w-0">
              <WifiOff
                className="w-5 h-5 text-[#8C5812] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="text-xs text-[#4E3511] space-y-0.5">
                <div className="font-bold text-[#6E440C]">
                  Sin conexión temporal con la nube de Firebase
                </div>
                <p className="leading-relaxed">
                  No se pudo alcanzar el servidor de Firestore en este momento. Verifica tu conexión a internet o reintenta para reanudar la sincronización en tiempo real.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isRetryingCloud}
              onClick={() => void retryCloudConnection()}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#FCFBF8] bg-[#8C5812] hover:bg-[#74480E] disabled:opacity-60 rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isRetryingCloud ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {isRetryingCloud ? 'Reconectando...' : 'Reintentar conexión'}
            </button>
          </div>
        )}

        {isLandlordViewActive && landlordSession ? (
          <LandlordLicenseControlView
            landlordEmail={landlordSession.email}
            license={state.license}
            effectiveStatus={effectiveLicenseStatus}
            occupiedSlots={occupiedSlots}
            managerProfile={state.managerProfile}
            onSaveLicense={handleSaveLicenseAsLandlord}
            onUpdateLandlordCredentials={handleUpdateLandlordCredentials}
            onResetManagerOpen={handleResetManagerOpen}
            onAssignManagerTempPassword={handleAssignManagerTempPassword}
            onWipeOperationalData={handleWipeOperationalData}
            onBackToApp={() => {
              setIsLandlordViewActive(false);
              if (!state.managerProfile || state.managerProfile.openAccess) {
                setState((prev) => ({
                  ...prev,
                  isManagerAuthenticated: false,
                }));
              }
            }}
            onLogoutLandlord={handleLandlordLogout}
          />
        ) : inviteValidation.hasInvite ? (
          inviteValidation.isChecking ? (
            <div className="max-w-md mx-auto py-8">
              <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-modal)] p-6 text-center text-sm font-medium text-[#4A445E] flex items-center justify-center gap-2.5">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--app-accent)]" aria-hidden="true" />
                <span>Validando enlace de invitación único en la nube...</span>
              </div>
            </div>
          ) : (
            <UserAuthGate
              mode={inviteValidation.isValid ? 'invite' : 'invite_invalid'}
              brandName={state.theme.brandName}
              inviteErrorReason={inviteValidation.reason}
              onLoginUser={handleLoginUser}
              onRegisterWithInvite={handleRegisterWithInvite}
              onSwitchToLogin={() => {
                clearInviteFromUrl();
                setShowUserLoginScreen(true);
              }}
              onBackToManagerPortal={() => {
                clearInviteFromUrl();
                setShowUserLoginScreen(false);
              }}
            />
          )
        ) : isHydratingUserSession ? (
          <div className="max-w-md mx-auto py-8">
            <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-modal)] p-6 text-center text-sm font-medium text-[#4A445E] flex items-center justify-center gap-2.5">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--app-accent)]" aria-hidden="true" />
              <span>Sincronizando tu cuenta en tiempo real...</span>
            </div>
          </div>
        ) : activeUser ? (
          <>
            <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-3.5 sm:px-5 sm:py-3.5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-[var(--app-radius-control)] bg-[var(--app-accent-soft)] text-[var(--app-accent-ink)] flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#1E1B2E] truncate">
                    {activeUser.name}
                  </div>
                  <div className="text-[11px] font-mono text-[#6A637E]">
                    @{activeUser.username} · Sesión sincronizada
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsNotificationsOpen(true)}
                  aria-label={
                    unreadNotifications.length > 0
                      ? `Notificaciones (${unreadNotifications.length} sin leer)`
                      : 'Notificaciones'
                  }
                  className={`relative inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    unreadNotifications.length > 0
                      ? 'bg-[#FDF3E3] hover:bg-[#FAE7C8] text-[#8C5812] border border-[#F3DAB2]'
                      : 'bg-[var(--app-surface-pill)] hover:bg-[var(--app-accent-soft)] text-[#4A445E]'
                  }`}
                >
                  <Bell className="w-4 h-4" aria-hidden="true" />
                  <span>Avisos</span>
                  {unreadNotifications.length > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-[11px] font-mono font-bold text-[#FCFBF8] bg-[#8C5812] rounded-full">
                      {unreadNotifications.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleLogoutUser}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-semibold text-[#4A445E] bg-[var(--app-surface-pill)] hover:bg-[var(--app-accent-soft)] rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  Cerrar sesión
                </button>
              </div>
            </div>

            {unreadNotifications.length > 0 && (
              <div
                role="region"
                aria-label="Notificaciones recientes del Manager"
                className="bg-[#FDF3E3] border border-[#F3DAB2] rounded-[var(--app-radius-card)] p-4 sm:px-5 shadow-[0_1px_4px_rgba(140,88,18,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-[var(--app-radius-control)] bg-[#FAE7C8] text-[#8C5812] flex items-center justify-center shrink-0 mt-0.5">
                    <Bell className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-bold text-[#6E440C]">
                      {unreadNotifications.length === 1
                        ? 'Nueva notificación del Manager'
                        : `Tienes ${unreadNotifications.length} notificaciones sin leer del Manager`}
                    </div>
                    <p className="text-xs text-[#4E3511] leading-relaxed">
                      {unreadNotifications[0].message}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsNotificationsOpen(true)}
                    className="min-h-[44px] px-3.5 py-2 text-xs font-semibold text-[#FCFBF8] bg-[#8C5812] hover:bg-[#74480E] rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Ver historial
                  </button>
                  <button
                    type="button"
                    onClick={handleMarkAllNotificationsRead}
                    className="min-h-[44px] px-3.5 py-2 text-xs font-semibold text-[#6E440C] bg-[#FAE7C8] hover:bg-[#F5DAB0] rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Marcar leídas
                  </button>
                </div>
              </div>
            )}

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
                        ? 'Servicio suspendido por licencia'
                        : 'Licencia mensual del negocio vencida'}
                    </div>
                    <p className="leading-relaxed">
                      Tus saldos históricos y deudas permanecen guardados, pero la creación de nuevas órdenes y solicitudes de retiro está pausada hasta que el Manager renueve la licencia.
                    </p>
                    {state.license.paymentMessage && (
                      <p className="leading-relaxed font-medium text-[#6B2622] pt-1 border-t border-[#F2CCC9]">
                        {state.license.paymentMessage}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <PersistentCountersBar
              exchangeRate={state.exchangeRate}
              debtUsd={activeUser.debtUsd}
              debtCup={activeUser.debtCup}
            />

            <SummaryWithdrawalPanel
              orders={activeUser.orders}
              withdrawalOrders={activeUserWithdrawals}
              debtUsd={activeUser.debtUsd}
              debtCup={activeUser.debtCup}
              isLicenseOperational={isLicenseOperational}
              onRequestWithdrawal={handleRequestWithdrawal}
              onSimulatePayWithdrawal={handlePayWithdrawal}
              onOpenNewOrder={() => setIsNewOrderOpen(true)}
            />

            <OrdersHistory
              orders={activeUser.orders}
              isLicenseOperational={isLicenseOperational}
              onSimulateConfirm={(orderId) =>
                handleConfirmOrder(activeUser.id, orderId)
              }
              onOpenNewOrder={() => setIsNewOrderOpen(true)}
            />
          </>
        ) : showUserLoginScreen ? (
          <UserAuthGate
            mode="login"
            brandName={state.theme.brandName}
            onLoginUser={handleLoginUser}
            onRegisterWithInvite={handleRegisterWithInvite}
            onSwitchToLogin={() => setShowUserLoginScreen(true)}
            onBackToManagerPortal={() => setShowUserLoginScreen(false)}
          />
        ) : state.isManagerAuthenticated &&
          state.managerProfile &&
          !state.managerProfile.openAccess ? (
          <ManagerDashboardView
            exchangeRate={state.exchangeRate}
            users={managerUsers}
            withdrawalOrders={effectiveWithdrawals}
            managerProfile={state.managerProfile}
            inviteTokens={effectiveInviteTokens}
            theme={state.theme}
            license={state.license}
            effectiveLicenseStatus={effectiveLicenseStatus}
            occupiedSlots={occupiedSlots}
            onUpdateExchangeRate={handleUpdateExchangeRate}
            onConfirmOrder={handleConfirmOrder}
            onPayWithdrawal={handlePayWithdrawal}
            onAddUserDebt={handleAddUserDebt}
            onDeductUserDebt={handleDeductUserDebt}
            onGenerateInviteToken={handleGenerateInviteToken}
            onRevokeInviteToken={handleRevokeInviteToken}
            onUpdateTheme={handleUpdateTheme}
            onResetTheme={handleResetTheme}
            onUpdateManagerProfile={handleUpdateManagerProfile}
            isLandlordAuthenticated={Boolean(landlordSession)}
            onOpenLandlordControl={() => setIsLandlordViewActive(true)}
            onOpenHiddenLandlordLogin={handleOpenLandlordAccess}
            onLogoutManager={handleLogoutManager}
          />
        ) : !cloudReady || !managerAuthLoaded ? (
          <div className="max-w-md mx-auto py-8">
            <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-modal)] p-6 text-center text-sm font-medium text-[#4A445E] flex items-center justify-center gap-2.5">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--app-accent)]" aria-hidden="true" />
              <span>Conectando con la nube...</span>
            </div>
          </div>
        ) : (
          <ManagerAuthGate
            brandName={state.theme.brandName}
            managerProfile={state.managerProfile}
            onSetupManager={handleSetupManager}
            onLoginSuccess={handleLoginManager}
            onAttemptLandlordLogin={handleAttemptLandlordLogin}
          />
        )}
      </main>

      <footer className="border-t border-[var(--app-border)] bg-[var(--app-surface)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6A637E]">
          <span>
            {state.theme.brandName || 'Remittance Business'} · Gestión de Órdenes y Cuadres
          </span>

          <div className="flex flex-wrap items-center gap-3">
            {!activeUser &&
              !state.isManagerAuthenticated &&
              !showUserLoginScreen &&
              !inviteValidation.hasInvite &&
              !isLandlordViewActive && (
                <button
                  type="button"
                  onClick={() => setShowUserLoginScreen(true)}
                  className="min-h-[38px] px-2 text-[#4A445E] hover:text-[#1E1B2E] underline-offset-2 hover:underline transition-colors cursor-pointer"
                >
                  Iniciar sesión como usuario registrado
                </button>
              )}
          </div>
        </div>
      </footer>

      <NewOrderModal
        isOpen={isNewOrderOpen && Boolean(activeUser)}
        exchangeRate={state.exchangeRate}
        onClose={() => setIsNewOrderOpen(false)}
        onSaveOrder={handleSaveOrder}
      />

      <UserNotificationsModal
        isOpen={isNotificationsOpen && Boolean(activeUser)}
        notifications={activeUserNotifications}
        onClose={() => setIsNotificationsOpen(false)}
        onMarkAsRead={handleMarkNotificationRead}
        onMarkAllAsRead={handleMarkAllNotificationsRead}
      />

      <LandlordLoginModal
        isOpen={isLandlordLoginOpen}
        onClose={() => setIsLandlordLoginOpen(false)}
        onSuccess={handleLandlordLoginSuccess}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 z-50 sm:max-w-md bg-[#1E1B2E] text-[#FCFBF8] px-4 py-3 rounded-[var(--app-radius-card)] shadow-lg flex items-center gap-3 text-xs font-medium"
        >
          <CheckCircle2
            className="w-4 h-4 text-[#6EE7B7] shrink-0"
            aria-hidden="true"
          />
          <span className="flex-1">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Cerrar notificación"
            className="min-w-[32px] min-h-[32px] flex items-center justify-center text-[#A79EC0] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
