import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  CloudOff,
  Lock,
  LogOut,
  RefreshCw,
  Shield,
  Trash2,
  WifiOff,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { cloudSyncService } from '@/services/cloud/cloud-sync.service';
import { firebaseService } from '@/services/cloud/firebase.service';
import { useCloudSyncStore, type CloudPrivacyConsent } from '@/stores/cloud-sync.store';
import { formatTimestamp } from '@/utils/date.utils';

interface CloudSyncScreenProps {
  onBack: () => void;
}

export function CloudSyncScreen({ onBack }: CloudSyncScreenProps): React.JSX.Element {
  const firebaseConfigured = useCloudSyncStore((s) => s.firebaseConfigured);
  const authUser = useCloudSyncStore((s) => s.authUser);
  const authLoading = useCloudSyncStore((s) => s.authLoading);
  const authError = useCloudSyncStore((s) => s.authError);
  const syncStatus = useCloudSyncStore((s) => s.syncStatus);
  const lastSuccessfulSyncAt = useCloudSyncStore((s) => s.lastSuccessfulSyncAt);
  const lastError = useCloudSyncStore((s) => s.lastError);
  const isOnline = useCloudSyncStore((s) => s.isOnline);
  const queue = useCloudSyncStore((s) => s.queue);
  const consent = useCloudSyncStore((s) => s.consent);
  const setConsent = useCloudSyncStore((s) => s.setConsent);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [confirmDeleteAcct, setConfirmDeleteAcct] = useState(false);

  useEffect(() => {
    cloudSyncService.init();
  }, []);

  const pendingCount = queue.filter((q) => q.syncStatus === 'PENDING_SYNC').length;
  const failedCount = queue.filter((q) => q.syncStatus === 'FAILED').length;

  const getStatusBanner = (): string => {
    if (!firebaseConfigured) {
      return 'Firebase is NOT CONFIGURED. Your data is saved locally.';
    }
    if (!isOnline) {
      return 'Waiting for Internet connection. Your data is saved locally.';
    }
    if (syncStatus === 'SYNCED') {
      return 'Cloud synchronization completed.';
    }
    if (syncStatus === 'FAILED') {
      return 'Synchronization failed. Your local data is safe.';
    }
    if (syncStatus === 'SYNCING') {
      return 'Synchronizing consented records...';
    }
    return 'Your data is saved locally.';
  };

  const handleAuthSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setInfoMsg(null);
    try {
      if (mode === 'register') {
        await firebaseService.register(email, password, displayName);
        setInfoMsg('Account created and signed in.');
      } else {
        await firebaseService.login(email, password);
        setInfoMsg('Signed in successfully.');
      }
      setPassword('');
    } catch {
      // authError is set in store
    }
  };

  const handlePasswordReset = async (): Promise<void> => {
    setInfoMsg(null);
    if (!email.trim()) {
      setInfoMsg('Enter your email address first to receive a password reset link.');
      return;
    }
    try {
      await firebaseService.sendPasswordReset(email);
      setInfoMsg('Password reset email sent.');
    } catch (err) {
      setInfoMsg(err instanceof Error ? err.message : 'Unable to send password reset email.');
    }
  };

  const handleManualSync = async (): Promise<void> => {
    cloudSyncService.stageConsentedLocalData();
    await cloudSyncService.flushQueue({ forceRetryFailed: false });
  };

  const handleRetryFailed = async (): Promise<void> => {
    await cloudSyncService.flushQueue({ forceRetryFailed: true });
  };

  const consentItems: Array<{ key: keyof CloudPrivacyConsent; label: string; desc: string }> = [
    { key: 'safetySettings', label: 'Safety & Voice Settings', desc: 'Sync preferences across devices' },
    { key: 'emergencyContacts', label: 'Emergency Contacts', desc: 'Private backup of personal contacts' },
    { key: 'journeySummaries', label: 'Safe Journey Summaries', desc: 'Start/end summaries (never live GPS stream)' },
    { key: 'safetyAlerts', label: 'Safety Alert History', desc: 'SOS and check-in alert timestamps' },
    { key: 'locationSharing', label: 'Location Sharing', desc: 'Off by default unless explicitly enabled' },
    { key: 'audioRecordingBackup', label: 'Audio Recording Backup', desc: 'Private encrypted storage; no public URLs' },
    { key: 'diagnosticReports', label: 'Diagnostic Reports', desc: 'Redacted health logs (manual only)' },
  ];

  return (
    <div className="space-y-5 pb-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl border border-stone/20 bg-white p-2 dark:border-dark-border dark:bg-charcoal cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-xl font-extrabold text-ink dark:text-off-white">Cloud Sync &amp; Privacy</h1>
          <p className="text-xs text-stone dark:text-dark-text-secondary">
            Offline-first Firebase Authentication &amp; selective sync
          </p>
        </div>
      </div>

      {/* Honest Status Banner */}
      <div className="flex items-center gap-3 rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal">
        {!firebaseConfigured ? (
          <CloudOff className="h-5 w-5 shrink-0 text-stone" />
        ) : !isOnline ? (
          <WifiOff className="h-5 w-5 shrink-0 text-saffron" />
        ) : syncStatus === 'SYNCED' ? (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-forest-green" />
        ) : (
          <Cloud className="h-5 w-5 shrink-0 text-shakti-purple" />
        )}
        <div>
          <p className="text-xs font-bold text-ink dark:text-off-white">{getStatusBanner()}</p>
          {lastError && <p className="mt-0.5 text-[11px] text-error-red">{lastError}</p>}
        </div>
      </div>

      {/* Authentication Card */}
      <div className="rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink dark:text-off-white">
            <Lock className="h-4 w-4 text-shakti-purple" />
            Firebase Authentication
          </h2>
          <span className="rounded-md bg-stone/10 px-2 py-0.5 text-[10px] font-bold text-stone">
            {firebaseConfigured ? (authUser ? 'SIGNED IN' : 'SIGNED OUT') : 'NOT CONFIGURED'}
          </span>
        </div>

        {authUser ? (
          <div className="mt-4 space-y-3">
            <div className="rounded-2xl bg-off-white p-3 text-xs dark:bg-near-black">
              <p className="font-bold text-ink dark:text-off-white">{authUser.displayName || 'Surakshak User'}</p>
              <p className="text-stone">{authUser.email}</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void firebaseService.logout()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone/20 py-2.5 text-xs font-bold text-ink dark:border-dark-border dark:text-off-white cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteAcct(true)}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-error-red/10 px-3 py-2.5 text-xs font-bold text-error-red cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Account
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleAuthSubmit(e)} className="mt-4 space-y-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`flex-1 rounded-xl py-2 text-xs font-bold cursor-pointer ${
                  mode === 'login' ? 'bg-shakti-purple text-white' : 'bg-off-white text-stone dark:bg-near-black'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`flex-1 rounded-xl py-2 text-xs font-bold cursor-pointer ${
                  mode === 'register' ? 'bg-shakti-purple text-white' : 'bg-off-white text-stone dark:bg-near-black'
                }`}
              >
                Register
              </button>
            </div>

            {mode === 'register' && (
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Display Name"
                className="w-full rounded-xl border border-stone/20 bg-off-white px-3 py-2 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
              />
            )}
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="w-full rounded-xl border border-stone/20 bg-off-white px-3 py-2 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 characters)"
              className="w-full rounded-xl border border-stone/20 bg-off-white px-3 py-2 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
            />

            {authError && <p className="text-xs font-medium text-error-red">{authError}</p>}
            {infoMsg && <p className="text-xs font-medium text-forest-green">{infoMsg}</p>}

            <button
              type="submit"
              disabled={authLoading || !firebaseConfigured}
              className="w-full rounded-xl bg-shakti-purple py-2.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              {authLoading ? 'Please wait...' : mode === 'register' ? 'Create Account' : 'Sign In'}
            </button>
            {mode === 'login' && (
              <button
                type="button"
                onClick={() => void handlePasswordReset()}
                className="w-full text-center text-[11px] font-semibold text-shakti-purple cursor-pointer"
              >
                Forgot Password? Send Reset Email
              </button>
            )}
          </form>
        )}
      </div>

      {/* Sync Queue & Controls */}
      <div className="space-y-3 rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal">
        <h2 className="text-sm font-extrabold text-ink dark:text-off-white">Synchronization Status</h2>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-off-white p-2.5 dark:bg-near-black">
            <p className="text-base font-black text-ink dark:text-off-white">{pendingCount}</p>
            <p className="text-[10px] font-semibold text-stone">Pending</p>
          </div>
          <div className="rounded-2xl bg-off-white p-2.5 dark:bg-near-black">
            <p className="text-base font-black text-error-red">{failedCount}</p>
            <p className="text-[10px] font-semibold text-stone">Failed</p>
          </div>
          <div className="rounded-2xl bg-off-white p-2.5 dark:bg-near-black">
            <p className="text-[11px] font-bold text-ink dark:text-off-white">
              {lastSuccessfulSyncAt ? formatTimestamp(new Date(lastSuccessfulSyncAt)) : 'Never'}
            </p>
            <p className="text-[10px] font-semibold text-stone">Last Sync</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!authUser || !firebaseConfigured || syncStatus === 'SYNCING'}
            onClick={() => void handleManualSync()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-shakti-purple py-2.5 text-xs font-bold text-white disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncStatus === 'SYNCING' ? 'animate-spin' : ''}`} />
            Manual Sync
          </button>
          {failedCount > 0 && (
            <button
              type="button"
              onClick={() => void handleRetryFailed()}
              className="rounded-xl border border-error-red/30 px-3 py-2.5 text-xs font-bold text-error-red cursor-pointer"
            >
              Retry Failed
            </button>
          )}
        </div>
      </div>

      {/* Granular Privacy Consent */}
      <div className="space-y-3 rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-shakti-purple" />
          <h2 className="text-sm font-extrabold text-ink dark:text-off-white">
            Cloud Privacy Controls (Opt-In)
          </h2>
        </div>
        <p className="text-[11px] text-stone">
          All sensitive data stays local by default. Only categories you explicitly enable below are queued for Firebase sync.
        </p>
        <div className="divide-y divide-stone/10 dark:divide-dark-border">
          {consentItems.map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between gap-3 py-2.5 cursor-pointer"
            >
              <div>
                <p className="text-xs font-bold text-ink dark:text-off-white">{item.label}</p>
                <p className="text-[11px] text-stone">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={consent[item.key]}
                onChange={(e) => setConsent(item.key, e.target.checked)}
                className="h-5 w-5 accent-shakti-purple"
              />
            </label>
          ))}
        </div>
      </div>

      {confirmDeleteAcct && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl dark:bg-charcoal">
            <h3 className="text-base font-extrabold text-error-red">Delete Firebase Account?</h3>
            <p className="mt-2 text-xs text-stone">
              This permanently deletes your Firebase authentication account. Local data on your phone remains intact unless deleted separately.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteAcct(false)}
                className="flex-1 rounded-xl border border-stone/20 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  void firebaseService.deleteAccount();
                  setConfirmDeleteAcct(false);
                }}
                className="flex-1 rounded-xl bg-error-red py-2 text-xs font-bold text-white cursor-pointer"
              >
                Delete Account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
