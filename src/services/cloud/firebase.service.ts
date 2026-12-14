import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type Auth,
  type User as FirebaseUser,
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import appletConfig from '../../../firebase-applet-config.json';
import { useCloudSyncStore } from '@/stores/cloud-sync.store';

export interface FirebaseRuntimeConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  firestoreDatabaseId?: string;
}

export function resolveFirebaseConfig(): FirebaseRuntimeConfig | null {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const apiKey = env.VITE_FIREBASE_API_KEY?.trim() || appletConfig.apiKey?.trim() || '';
  const authDomain = env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || appletConfig.authDomain?.trim() || '';
  const projectId = env.VITE_FIREBASE_PROJECT_ID?.trim() || appletConfig.projectId?.trim() || '';
  const appId = env.VITE_FIREBASE_APP_ID?.trim() || appletConfig.appId?.trim() || '';
  const storageBucket =
    env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || appletConfig.storageBucket?.trim() || undefined;
  const messagingSenderId =
    env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() ||
    appletConfig.messagingSenderId?.trim() ||
    undefined;
  const firestoreDatabaseId =
    env.VITE_FIREBASE_DATABASE_ID?.trim() || appletConfig.firestoreDatabaseId?.trim() || undefined;

  if (!apiKey || !projectId || !appId || !authDomain || apiKey.startsWith('MY_')) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
    firestoreDatabaseId,
  };
}

class FirebaseService {
  private app: FirebaseApp | null = null;
  private auth: Auth | null = null;
  private db: Firestore | null = null;
  private storage: FirebaseStorage | null = null;
  private unsubscribeAuth: (() => void) | null = null;

  initialize(): boolean {
    const config = resolveFirebaseConfig();
    if (!config) {
      useCloudSyncStore.getState().setFirebaseConfigured(false);
      return false;
    }

    try {
      this.app = getApps().length > 0 ? getApp() : initializeApp(config);
      this.auth = getAuth(this.app);
      this.db = config.firestoreDatabaseId
        ? getFirestore(this.app, config.firestoreDatabaseId)
        : getFirestore(this.app);
      this.storage = getStorage(this.app);
      useCloudSyncStore.getState().setFirebaseConfigured(true);

      if (!this.unsubscribeAuth && this.auth) {
        this.unsubscribeAuth = onAuthStateChanged(this.auth, (user) => {
          useCloudSyncStore.getState().setAuthUser(
            user
              ? {
                  uid: user.uid,
                  email: user.email,
                  displayName: user.displayName,
                }
              : null,
          );
        });
      }
      return true;
    } catch {
      useCloudSyncStore.getState().setFirebaseConfigured(false);
      return false;
    }
  }

  isConfigured(): boolean {
    return this.app !== null && this.auth !== null && this.db !== null;
  }

  getAuthInstance(): Auth | null {
    if (!this.auth) this.initialize();
    return this.auth;
  }

  getFirestoreInstance(): Firestore | null {
    if (!this.db) this.initialize();
    return this.db;
  }

  getStorageInstance(): FirebaseStorage | null {
    if (!this.storage) this.initialize();
    return this.storage;
  }

  async register(email: string, password: string, displayName: string): Promise<FirebaseUser> {
    const auth = this.getAuthInstance();
    if (!auth) throw new Error('Firebase is NOT CONFIGURED.');
    useCloudSyncStore.getState().setAuthLoading(true);
    useCloudSyncStore.getState().setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (displayName.trim()) {
        await updateProfile(cred.user, { displayName: displayName.trim() });
      }
      useCloudSyncStore.getState().setAuthUser({
        uid: cred.user.uid,
        email: cred.user.email,
        displayName: displayName.trim() || cred.user.displayName,
      });
      return cred.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed';
      useCloudSyncStore.getState().setAuthError(msg);
      throw err;
    } finally {
      useCloudSyncStore.getState().setAuthLoading(false);
    }
  }

  async login(email: string, password: string): Promise<FirebaseUser> {
    const auth = this.getAuthInstance();
    if (!auth) throw new Error('Firebase is NOT CONFIGURED.');
    useCloudSyncStore.getState().setAuthLoading(true);
    useCloudSyncStore.getState().setAuthError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      useCloudSyncStore.getState().setAuthUser({
        uid: cred.user.uid,
        email: cred.user.email,
        displayName: cred.user.displayName,
      });
      return cred.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed';
      useCloudSyncStore.getState().setAuthError(msg);
      throw err;
    } finally {
      useCloudSyncStore.getState().setAuthLoading(false);
    }
  }

  async logout(): Promise<void> {
    const auth = this.getAuthInstance();
    if (auth) {
      await signOut(auth);
    }
    useCloudSyncStore.getState().setAuthUser(null);
  }

  async sendPasswordReset(email: string): Promise<void> {
    const auth = this.getAuthInstance();
    if (!auth) throw new Error('Firebase is NOT CONFIGURED.');
    await sendPasswordResetEmail(auth, email.trim());
  }

  async deleteAccount(): Promise<void> {
    const auth = this.getAuthInstance();
    if (!auth?.currentUser) throw new Error('No authenticated user to delete.');
    await deleteUser(auth.currentUser);
    useCloudSyncStore.getState().setAuthUser(null);
  }

  async getIdToken(forceRefresh = false): Promise<string | null> {
    const auth = this.getAuthInstance();
    if (!auth?.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  }
}

export const firebaseService = new FirebaseService();
