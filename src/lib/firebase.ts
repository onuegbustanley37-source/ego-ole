import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  type Auth,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';

function cleanEnv(value: string | undefined): string {
  if (typeof value !== 'string') return '';
  return value
    .trim()
    .replace(/^[`"'(\s]+|[`"'),;\s]+$/g, '')
    .trim();
}

function isValidFirebaseApiKey(key: string): boolean {
  return /^AIza[0-9A-Za-z_-]{20,}$/.test(key);
}

function normalizeFirebaseProjectId(raw: string): string {
  let clean = cleanEnv(raw);
  if (!clean) return '';
  clean = clean.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  clean = clean.replace(
    /\.(firebasestorage\.app|firebaseapp\.com|appspot\.com|web\.app|firebaseio\.com)$/i,
    ''
  );
  if (clean.includes('/')) {
    clean = clean.split('/')[0];
  }
  return clean.trim();
}

function parseFirebaseDatabaseEnv(raw: string): {
  databaseURL?: string;
  firestoreDatabaseId?: string;
} {
  const clean = cleanEnv(raw);
  if (!clean) return {};
  if (/^https?:\/\//i.test(clean) || clean.includes('.') || clean.includes('/')) {
    const normalizedUrl = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
    return {
      databaseURL: normalizedUrl.replace(/\/+$/, ''),
      firestoreDatabaseId: undefined,
    };
  }
  if (clean === '(default)') {
    return {};
  }
  if (/^[a-z0-9()-]+$/i.test(clean)) {
    return { firestoreDatabaseId: clean };
  }
  return {};
}

const rawProcessEnv =
  typeof process !== 'undefined' && process && typeof process.env === 'object'
    ? (process.env as Record<string, string | undefined>)
    : undefined;

const apiKey = cleanEnv(
  import.meta.env?.VITE_FIREBASE_API_KEY || rawProcessEnv?.VITE_FIREBASE_API_KEY || ''
);
const authDomain = cleanEnv(
  import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN || rawProcessEnv?.VITE_FIREBASE_AUTH_DOMAIN || ''
);
const projectId = normalizeFirebaseProjectId(
  import.meta.env?.VITE_FIREBASE_PROJECT_ID || rawProcessEnv?.VITE_FIREBASE_PROJECT_ID || ''
);
const storageBucket = cleanEnv(
  import.meta.env?.VITE_FIREBASE_STORAGE_BUCKET || rawProcessEnv?.VITE_FIREBASE_STORAGE_BUCKET || ''
);
const messagingSenderId = cleanEnv(
  import.meta.env?.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    rawProcessEnv?.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    ''
);
const appId = cleanEnv(
  import.meta.env?.VITE_FIREBASE_APP_ID || rawProcessEnv?.VITE_FIREBASE_APP_ID || ''
);
const vapidKey = cleanEnv(
  import.meta.env?.VITE_FIREBASE_VAPID_KEY || rawProcessEnv?.VITE_FIREBASE_VAPID_KEY || ''
);
const { databaseURL, firestoreDatabaseId } = parseFirebaseDatabaseEnv(
  import.meta.env?.VITE_FIREBASE_DATABASE_ID || rawProcessEnv?.VITE_FIREBASE_DATABASE_ID || ''
);

const isFirebaseConfigured = Boolean(
  isValidFirebaseApiKey(apiKey) && authDomain && projectId
);

export const firebaseVapidKey = vapidKey;

let initializedApp: FirebaseApp | null = null;
let initializedDb: Firestore | null = null;
let initializedAuth: Auth | null = null;
let initializedGoogleProvider: GoogleAuthProvider | null = null;

if (isFirebaseConfigured) {
  const firebaseConfig = {
    apiKey,
    authDomain,
    projectId,
    ...(storageBucket ? { storageBucket } : {}),
    ...(messagingSenderId ? { messagingSenderId } : {}),
    ...(appId ? { appId } : {}),
    ...(databaseURL ? { databaseURL } : {}),
  };

  try {
    initializedApp = initializeApp(firebaseConfig);
    initializedDb = firestoreDatabaseId
      ? getFirestore(initializedApp, firestoreDatabaseId)
      : getFirestore(initializedApp);
    initializedAuth = getAuth(initializedApp);
    void setPersistence(initializedAuth, browserLocalPersistence).catch(() => {});
    initializedGoogleProvider = new GoogleAuthProvider();
    initializedGoogleProvider.setCustomParameters({ prompt: 'select_account' });
  } catch (err) {
    console.warn('Firebase initialization skipped (running in local mode):', err);
    initializedApp = null;
    initializedDb = null;
    initializedAuth = null;
    initializedGoogleProvider = null;
  }
}

export async function waitForAuthenticatedUser(): Promise<User | null> {
  if (!initializedAuth) return null;
  try {
    if (typeof initializedAuth.authStateReady === 'function') {
      await initializedAuth.authStateReady();
    }
  } catch {
    // ignore
  }
  return initializedAuth.currentUser;
}

export const firebaseConfigError: string | null = null;
export const firebaseInitialized = Boolean(
  isFirebaseConfigured && initializedApp && initializedDb && initializedAuth
);
export const db: Firestore = initializedDb as unknown as Firestore;
export const auth: Auth = initializedAuth as unknown as Auth;
export const googleProvider: GoogleAuthProvider =
  initializedGoogleProvider as unknown as GoogleAuthProvider;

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

function buildErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const currentUser = initializedAuth?.currentUser;
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function logFirestoreListenerError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): void {
  const errInfo = buildErrorInfo(error, operationType, path);
  console.warn(`Firestore Listener Warning (${path || operationType}):`, errInfo.error);
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  if (!initializedDb) return false;
  try {
    await getDocFromServer(doc(initializedDb, 'test', 'connection'));
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('offline') || msg.includes('Failed to fetch')) {
      console.warn('Firestore offline or temporarily unreachable:', msg);
      return false;
    }
    return true;
  }
}
