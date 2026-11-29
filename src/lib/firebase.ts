import { initializeApp } from 'firebase/app';
import type { FirebaseApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import type { Auth } from 'firebase/auth';
import {
  doc,
  getDoc,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore/lite';
import type { Firestore } from 'firebase/firestore/lite';
import appletFirebaseConfig from '../../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
}

function readEnv(key: string): string {
  const env = import.meta.env as Record<string, unknown>;
  const val = env[key];
  return typeof val === 'string' ? val.trim() : '';
}

function resolveFirebaseConfig(): FirebaseClientConfig | null {
  const hasAppletConfig = Boolean(
    appletFirebaseConfig?.apiKey &&
      appletFirebaseConfig?.projectId &&
      appletFirebaseConfig?.appId,
  );

  const apiKey = hasAppletConfig
    ? appletFirebaseConfig.apiKey
    : readEnv('VITE_FIREBASE_API_KEY');
  const authDomain = hasAppletConfig
    ? appletFirebaseConfig.authDomain || ''
    : readEnv('VITE_FIREBASE_AUTH_DOMAIN');
  const projectId = hasAppletConfig
    ? appletFirebaseConfig.projectId
    : readEnv('VITE_FIREBASE_PROJECT_ID');
  const storageBucket = hasAppletConfig
    ? appletFirebaseConfig.storageBucket || ''
    : readEnv('VITE_FIREBASE_STORAGE_BUCKET');
  const messagingSenderId = hasAppletConfig
    ? appletFirebaseConfig.messagingSenderId || ''
    : readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID');
  const appId = hasAppletConfig
    ? appletFirebaseConfig.appId
    : readEnv('VITE_FIREBASE_APP_ID');
  const firestoreDatabaseId = hasAppletConfig
    ? appletFirebaseConfig.firestoreDatabaseId || ''
    : readEnv('VITE_FIREBASE_DATABASE_ID');

  if (!apiKey || !projectId || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
    firestoreDatabaseId: firestoreDatabaseId || undefined,
  };
}

const resolvedConfig = resolveFirebaseConfig();

export const isFirebaseConfigured = Boolean(resolvedConfig);

export const firebaseProjectId = resolvedConfig?.projectId ?? '';
export const firebaseDatabaseId = resolvedConfig?.firestoreDatabaseId ?? '(default)';

let appInstance: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;

if (resolvedConfig) {
  appInstance = initializeApp(resolvedConfig);
  dbInstance = resolvedConfig.firestoreDatabaseId
    ? getFirestore(appInstance, resolvedConfig.firestoreDatabaseId)
    : getFirestore(appInstance);
  authInstance = getAuth(appInstance);
}

export let firebaseApp = appInstance;
export let db = dbInstance;
export let auth = authInstance;

let cachedFallbackClient: {
  app: FirebaseApp;
  db: Firestore;
  auth: Auth;
} | null = null;

function getSameOriginFallbackClient(): {
  app: FirebaseApp;
  db: Firestore;
  auth: Auth;
} | null {
  if (!resolvedConfig || typeof window === 'undefined' || !window.location?.host) {
    return null;
  }
  if (cachedFallbackClient) {
    return cachedFallbackClient;
  }
  const fallbackName = 'rb-same-origin-proxy';
  let proxyApp: FirebaseApp;
  try {
    proxyApp = initializeApp(resolvedConfig, fallbackName);
  } catch {
    return null;
  }
  const useSsl = window.location.protocol === 'https:';
  let proxyDb: Firestore;
  try {
    proxyDb = initializeFirestore(
      proxyApp,
      {
        host: window.location.host,
        ssl: useSsl,
      },
      resolvedConfig.firestoreDatabaseId,
    );
  } catch {
    proxyDb = resolvedConfig.firestoreDatabaseId
      ? getFirestore(proxyApp, resolvedConfig.firestoreDatabaseId)
      : getFirestore(proxyApp);
  }
  const proxyAuth = getAuth(proxyApp);
  cachedFallbackClient = { app: proxyApp, db: proxyDb, auth: proxyAuth };
  return cachedFallbackClient;
}

export function isOfflineFirestoreError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const lower = raw.toLowerCase();
  if (
    lower.includes('client is offline') ||
    lower.includes('could not reach cloud firestore backend') ||
    lower.includes('failed to get document because the client is offline') ||
    lower.includes('network-request-failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('load failed') ||
    lower.includes('networkerror') ||
    lower.includes('unavailable')
  ) {
    return true;
  }
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '').toLowerCase()
      : '';
  return code === 'unavailable';
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const currentUser = authInstance?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function pingServerDoc(targetDb: Firestore, timeoutMs = 3000): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      getDoc(doc(targetDb, 'test', 'connection')),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('Failed to get document because the client is offline.'));
        }, timeoutMs);
      }),
    ]);
    return true;
  } catch (error) {
    if (isOfflineFirestoreError(error)) {
      return false;
    }
    return true;
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function testConnection(): Promise<boolean> {
  if (!dbInstance) {
    return false;
  }

  const primaryOk = await pingServerDoc(dbInstance, 3000);
  if (primaryOk) {
    return true;
  }

  // Fallback to same-origin REST proxy if direct firestore.googleapis.com is blocked or stalled
  const fallback = getSameOriginFallbackClient();
  if (fallback && fallback.db !== dbInstance) {
    const proxyOk = await pingServerDoc(fallback.db, 4000);
    if (proxyOk) {
      appInstance = fallback.app;
      dbInstance = fallback.db;
      authInstance = fallback.auth;
      firebaseApp = fallback.app;
      db = fallback.db;
      auth = fallback.auth;
      return true;
    }
  }

  console.error('Please check your Firebase configuration (the client is offline).');
  return false;
}
