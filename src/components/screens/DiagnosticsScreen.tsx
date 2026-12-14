import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  HelpCircle,
  RefreshCw,
  Share2,
  Trash2,
  Volume2,
  XCircle,
} from 'lucide-react';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import {
  clearDiagnosticLogs,
  diagnosticsService,
  loadDiagnosticLogs,
  type DiagnosticItem,
  type DiagnosticLogEntry,
  type DiagnosticsReport,
  type DiagnosticStatus,
} from '@/services/diagnostics/diagnostics.service';
import { voiceNotificationService } from '@/services/notifications/voice-notification.service';
import { useCloudSyncStore } from '@/stores/cloud-sync.store';
import { formatTimestamp } from '@/utils/date.utils';

interface DiagnosticsScreenProps {
  onBack: () => void;
}

const STATUS_META: Record<
  DiagnosticStatus,
  { label: string; badgeClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  PASS: {
    label: 'PASS',
    badgeClass: 'bg-forest-green/15 text-forest-green',
    Icon: CheckCircle2,
  },
  WARNING: {
    label: 'WARNING',
    badgeClass: 'bg-saffron/15 text-saffron',
    Icon: AlertTriangle,
  },
  FAIL: {
    label: 'FAIL',
    badgeClass: 'bg-error-red/15 text-error-red',
    Icon: XCircle,
  },
  NOT_TESTED: {
    label: 'NOT TESTED',
    badgeClass: 'bg-stone/15 text-stone',
    Icon: HelpCircle,
  },
  NOT_APPLICABLE: {
    label: 'N/A',
    badgeClass: 'bg-stone/10 text-stone',
    Icon: HelpCircle,
  },
};

export function DiagnosticsScreen({ onBack }: DiagnosticsScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const firebaseConfigured = useCloudSyncStore((s) => s.firebaseConfigured);
  const authUser = useCloudSyncStore((s) => s.authUser);
  const lastSyncError = useCloudSyncStore((s) => s.lastError);

  const [report, setReport] = useState<DiagnosticsReport | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 8 });
  const [logs, setLogs] = useState<DiagnosticLogEntry[]>(() => loadDiagnosticLogs());
  const [exportPreview, setExportPreview] = useState<string | null>(null);

  const handleRunAll = async (): Promise<void> => {
    setRunning(true);
    setProgress({ done: 0, total: 8 });
    const res = await diagnosticsService.runAll({
      firebaseConfigured,
      firebaseSignedIn: Boolean(authUser),
      cloudSyncError: lastSyncError,
      onProgress: (done, total) => setProgress({ done, total }),
    });
    setReport(res);
    setLogs(loadDiagnosticLogs());
    setRunning(false);
  };

  const handleRetryOne = async (item: DiagnosticItem): Promise<void> => {
    const updated = await diagnosticsService.runCheck(item.category, {
      firebaseConfigured,
      firebaseSignedIn: Boolean(authUser),
      cloudSyncError: lastSyncError,
    });
    setReport((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((x) => (x.id === updated.id ? updated : x));
      return { ...prev, items };
    });
    setLogs(loadDiagnosticLogs());
  };

  const handleShareReport = async (): Promise<void> => {
    if (!exportPreview) return;
    if (isAndroidNativeApp()) {
      await SurakshakNative.shareText({
        title: 'Surakshak Diagnostics Report',
        text: exportPreview,
      });
    } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(exportPreview);
    }
  };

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
          <h1 className="text-xl font-extrabold text-ink dark:text-off-white">{t('ui.systemDiagnostics')}</h1>
          <p className="text-xs text-stone dark:text-dark-text-secondary">
            Real device, permission, GPS, TTS, storage &amp; cloud health checks
          </p>
        </div>
      </div>

      {/* Run Diagnostics Card */}
      <div className="rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-shakti-purple/10 text-shakti-purple">
              <Activity className="h-6 w-6" />
            </span>
            <div>
              <p className="text-sm font-extrabold text-ink dark:text-off-white">
                {report
                  ? `${report.summary.pass} Pass • ${report.summary.warning} Warning • ${report.summary.fail} Fail`
                  : 'Run System Health Check'}
              </p>
              <p className="text-xs text-stone dark:text-dark-text-secondary">
                {running
                  ? `Checking services (${progress.done}/${progress.total})...`
                  : report
                    ? `Last checked: ${formatTimestamp(new Date(report.generatedAt))}`
                    : 'Checks permissions, GPS freshness, TTS, mic, network & storage'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={() => void handleRunAll()}
            className="flex items-center gap-2 rounded-xl bg-shakti-purple px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${running ? 'animate-spin' : ''}`} />
            {running ? 'Running...' : 'Run Diagnostics'}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              voiceNotificationService.announceEvent('test_voice', {
                dedupeKey: `diag_tts_${Date.now()}`,
                category: 'emergency',
                priority: 'high',
                bypassDedupe: true,
              })
            }
            className="flex items-center gap-1.5 rounded-xl border border-stone/20 px-3 py-1.5 text-xs font-bold text-ink dark:border-dark-border dark:text-off-white cursor-pointer"
          >
            <Volume2 className="h-3.5 w-3.5 text-shakti-purple" />
            {t('ui.testVoiceNotification')}
          </button>
          {report && (
            <button
              type="button"
              onClick={() => setExportPreview(diagnosticsService.buildExportReportText(report))}
              className="flex items-center gap-1.5 rounded-xl border border-stone/20 px-3 py-1.5 text-xs font-bold text-ink dark:border-dark-border dark:text-off-white cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-shakti-purple" />
              {t('ui.exportReport')}
            </button>
          )}
        </div>
      </div>

      {/* Diagnostic Items */}
      {report && (
        <div className="space-y-2.5">
          {report.items.map((item) => {
            const meta = STATUS_META[item.status];
            const Icon = meta.Icon;
            return (
              <div
                key={item.id}
                className="rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-ink dark:text-off-white">{item.featureName}</p>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                      >
                        <Icon className="h-3 w-3" />
                        {meta.label}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink/80 dark:text-off-white/80">{item.explanation}</p>
                    <p className="mt-0.5 text-[11px] text-stone dark:text-dark-text-secondary">
                      Action: {item.suggestedAction}
                    </p>
                    {item.errorDetails && (
                      <p className="mt-1 font-mono text-[11px] text-error-red">{item.errorDetails}</p>
                    )}
                  </div>
                  {(item.status === 'FAIL' || item.status === 'WARNING') && (
                    <button
                      type="button"
                      onClick={() => void handleRetryOne(item)}
                      className="shrink-0 rounded-xl bg-stone/10 px-2.5 py-1.5 text-[11px] font-bold text-ink dark:text-off-white cursor-pointer"
                    >
                      Rerun
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Diagnostic Logs */}
      <div className="space-y-2 rounded-3xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone">
            Sanitized Diagnostic Logs ({logs.length})
          </h2>
          {logs.length > 0 && (
            <button
              type="button"
              onClick={() => {
                clearDiagnosticLogs();
                setLogs([]);
              }}
              className="flex items-center gap-1 text-[11px] font-bold text-error-red cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>
        {logs.length === 0 ? (
          <p className="text-xs text-stone">{t('ui.noDiagnosticErrors')}</p>
        ) : (
          <div className="max-h-48 space-y-1.5 overflow-auto">
            {logs.map((l) => (
              <div key={l.id} className="rounded-xl bg-off-white p-2.5 text-[11px] dark:bg-near-black">
                <p className="font-bold text-ink dark:text-off-white">
                  [{l.severity.toUpperCase()}] {l.featureName}
                </p>
                <p className="text-stone">{l.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Export Preview Modal */}
      {exportPreview && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl dark:bg-charcoal">
            <h3 className="text-base font-extrabold text-ink dark:text-off-white">
              Sanitized Diagnostics Report Preview
            </h3>
            <p className="mt-1 text-[11px] text-stone">
              Tokens, phone numbers, emails, and exact coordinates are redacted. Nothing is uploaded automatically.
            </p>
            <pre className="mt-2 max-h-60 overflow-auto rounded-xl bg-off-white p-3 text-[11px] dark:bg-near-black">
              {exportPreview}
            </pre>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setExportPreview(null)}
                className="flex-1 rounded-xl border border-stone/20 py-2 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => void handleShareReport()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-shakti-purple py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                {isAndroidNativeApp() ? 'Share Report' : 'Copy Report'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
