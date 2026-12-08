import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';

function cleanEnv(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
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

const apiKey = cleanEnv(import.meta.env.VITE_FIREBASE_API_KEY);
const authDomain = cleanEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN);
const projectId = normalizeFirebaseProjectId(import.meta.env.VITE_FIREBASE_PROJECT_ID || '');
const storageBucket = cleanEnv(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET);
const messagingSenderId = cleanEnv(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID);
const appId = cleanEnv(import.meta.env.VITE_FIREBASE_APP_ID);
const vapidKey = cleanEnv(import.meta.env.VITE_FIREBASE_VAPID_KEY);
const { databaseURL, firestoreDatabaseId } = parseFirebaseDatabaseEnv(
  import.meta.env.VITE_FIREBASE_DATABASE_ID || ''
);

const effectiveApiKey = apiKey || 'AIzaSyDemoPlaceholderKeyForEgoOleMarket';
const effectiveAuthDomain = authDomain || 'ego-ole-app.firebaseapp.com';
const effectiveProjectId = projectId || 'ego-ole-app';

const firebaseConfig = {
  apiKey: effectiveApiKey,
  authDomain: effectiveAuthDomain,
  projectId: effectiveProjectId,
  ...(storageBucket ? { storageBucket } : {}),
  ...(messagingSenderId ? { messagingSenderId } : {}),
  ...(appId ? { appId } : {}),
  ...(databaseURL ? { databaseURL } : {}),
};

export const firebaseVapidKey = vapidKey;

let initializedApp: FirebaseApp | null = null;
let initializedDb: Firestore | null = null;
let initializedAuth: Auth | null = null;

try {
  initializedApp = initializeApp(firebaseConfig);
  initializedDb = firestoreDatabaseId
    ? getFirestore(initializedApp, firestoreDatabaseId)
    : getFirestore(initializedApp);
  initializedAuth = getAuth(initializedApp);
} catch (err) {
  console.warn('Firebase safe initialization notice (running with local fallbacks):', err);
  initializedApp = null;
  initializedDb = null;
  initializedAuth = null;
}

export const firebaseConfigError: string | null = null;
export const firebaseInitialized = Boolean(initializedApp && initializedDb && initializedAuth && apiKey && projectId);
export const db: Firestore = initializedDb as Firestore;
export const auth: Auth = initializedAuth as Auth;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
