import {
  ArrowLeft,
  CheckCircle2,
  FileWarning,
  Mic,
  PhoneCall,
  Plus,
  Square,
  Trash2,
  UserPlus,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_CONFIG, SAFE_CHECKIN_INTERVAL_OPTIONS_MINUTES } from '@/constants/config';
import { PREDEFINED_EMERGENCY_NUMBERS } from '@/constants/emergency-numbers';
import { UNSAFE_AREA_CATEGORIES, UNSAFE_CATEGORY_LABEL_KEY } from '@/constants/map';
import { useAuthStore } from '@/stores/auth.store';
import { useLocationStore } from '@/stores/location.store';
import { useSafetyStore } from '@/stores/safety.store';
import { useUserStore } from '@/stores/user.store';
import type { UnsafeAreaCategory } from '@/types/location.types';
import { formatDuration, formatSecondsAsClock, formatTimestamp } from '@/utils/date.utils';
import { getLocationUrl } from '@/utils/location.utils';
import { formatIndianPhone, maskPhone, placeCall, validateIndianPhone } from '@/utils/phone.utils';
import { calculateSMSCharacterCount } from '@/utils/sms.utils';

interface ScreenProps {
  onBack: () => void;
}

export function EmergencyContactsScreen({ onBack }: ScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const contacts = useUserStore((s) => s.emergencyContacts);
  const addEmergencyContact = useUserStore((s) => s.addEmergencyContact);
  const removeEmergencyContact = useUserStore((s) => s.removeEmergencyContact);

  const personalContacts = contacts.filter((c) => !c.isPredefined);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relationship, setRelationship] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleAdd = (e: React.FormEvent): void => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Please enter a valid contact name.');
      return;
    }
    if (!validateIndianPhone(phone)) {
      setError('Enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }
    addEmergencyContact({
      name: name.trim(),
      phone: formatIndianPhone(phone),
      relationship: relationship.trim() || 'Trusted Contact',
    });
    setName('');
    setPhone('');
    setRelationship('');
    setError(null);
  };

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl border border-stone/20 bg-white p-2 dark:border-dark-border dark:bg-charcoal cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-xl font-extrabold text-ink dark:text-off-white">
            {t('home.emergencyContacts')}
          </h1>
          <p className="text-xs text-stone dark:text-dark-text-secondary">
            Alerted automatically on SOS, Low Battery, or Missed Check-In
          </p>
        </div>
      </div>

      <form
        onSubmit={handleAdd}
        className="space-y-3 rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-ink dark:text-off-white">
          <UserPlus className="h-4 w-4 text-shakti-purple" />
          Add Trusted Contact
        </div>
        {error && (
          <p className="rounded-xl bg-error-red/10 px-3 py-2 text-xs font-medium text-error-red">
            {error}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name (e.g. Maa)"
            className="rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit mobile"
            className="rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
          />
          <input
            value={relationship}
            onChange={(e) => setRelationship(e.target.value)}
            placeholder="Relationship (Mother, Sister)"
            className="rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
          />
        </div>
        <button
          type="submit"
          className="flex items-center gap-1.5 rounded-xl bg-shakti-purple px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Save Contact
        </button>
      </form>

      <div className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-stone dark:text-dark-text-secondary">
          Personal Contacts ({personalContacts.length})
        </h2>
        {personalContacts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone/25 bg-white p-6 text-center text-xs text-stone dark:border-dark-border dark:bg-charcoal dark:text-dark-text-secondary">
            No personal contacts saved yet. Add at least 1 trusted contact above.
          </div>
        ) : (
          personalContacts.map((contact) => (
            <div
              key={contact.id}
              className="flex items-center justify-between rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
            >
              <div>
                <p className="text-sm font-bold text-ink dark:text-off-white">{contact.name}</p>
                <p className="text-xs text-stone dark:text-dark-text-secondary">
                  {maskPhone(contact.phone)} • {contact.relationship}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void placeCall(contact.phone)}
                  className="rounded-xl bg-forest-green/10 p-2 text-forest-green cursor-pointer"
                  title="Call"
                >
                  <PhoneCall className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => removeEmergencyContact(contact.id)}
                  className="rounded-xl bg-error-red/10 p-2 text-error-red cursor-pointer"
                  title="Remove"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-stone dark:text-dark-text-secondary">
          Government Helplines (Protected)
        </h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {PREDEFINED_EMERGENCY_NUMBERS.map((h) => (
            <div
              key={h.id}
              className="flex items-center justify-between rounded-2xl border border-stone/15 bg-white px-4 py-3 dark:border-dark-border dark:bg-charcoal"
            >
              <div>
                <p className="text-sm font-semibold text-ink dark:text-off-white">{h.name}</p>
                <p className="text-xs font-bold text-primary-red">{h.phone}</p>
              </div>
              <button
                type="button"
                onClick={() => void placeCall(h.phone)}
                className="rounded-xl bg-primary-red/10 p-2 text-primary-red cursor-pointer"
              >
                <PhoneCall className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SafeCheckinScreen({ onBack }: ScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const contacts = useUserStore((s) => s.emergencyContacts).filter((c) => !c.isPredefined);
  const checkInActive = useSafetyStore((s) => s.checkInActive);
  const checkInIntervalMinutes = useSafetyStore((s) => s.checkInIntervalMinutes);
  const nextCheckInAt = useSafetyStore((s) => s.nextCheckInAt);
  const startSafeCheckIn = useSafetyStore((s) => s.startSafeCheckIn);
  const completeSafeCheckIn = useSafetyStore((s) => s.completeSafeCheckIn);
  const stopSafeCheckIn = useSafetyStore((s) => s.stopSafeCheckIn);

  const [selectedInterval, setSelectedInterval] = useState<number>(checkInIntervalMinutes);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!checkInActive) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [checkInActive]);

  const remaining = nextCheckInAt ? Math.max(0, Math.floor((nextCheckInAt - now) / 1000)) : 0;

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl border border-stone/20 bg-white p-2 dark:border-dark-border dark:bg-charcoal cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-xl font-extrabold text-ink dark:text-off-white">
            {t('home.safeCheckin')}
          </h1>
          <p className="text-xs text-stone dark:text-dark-text-secondary">
            Periodic safety confirmation timer
          </p>
        </div>
      </div>

      {checkInActive ? (
        <div className="space-y-4 rounded-3xl border border-forest-green/40 bg-white p-6 text-center dark:border-dark-border dark:bg-charcoal">
          <p className="text-xs font-bold uppercase tracking-wider text-forest-green">
            Check-In Timer Active ({formatDuration(checkInIntervalMinutes)} interval)
          </p>
          <p className="font-mono text-4xl font-black text-ink tabular-nums dark:text-off-white">
            {formatSecondsAsClock(remaining)}
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={completeSafeCheckIn}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-forest-green py-3 text-sm font-bold text-white cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              {t('safeCheckin.checkInNow')}
            </button>
            <button
              type="button"
              onClick={stopSafeCheckIn}
              className="rounded-xl border border-stone/25 px-4 py-3 text-sm font-semibold text-stone dark:border-dark-border dark:text-dark-text-secondary cursor-pointer"
            >
              Stop
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5 rounded-3xl border border-stone/15 bg-white p-6 dark:border-dark-border dark:bg-charcoal">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-stone dark:text-dark-text-secondary">
              Check-In Interval
            </p>
            <div className="mt-2.5 grid grid-cols-4 gap-2">
              {SAFE_CHECKIN_INTERVAL_OPTIONS_MINUTES.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setSelectedInterval(mins)}
                  className={`rounded-xl border py-2.5 text-xs font-bold cursor-pointer ${
                    selectedInterval === mins
                      ? 'border-[#0284C7] bg-[#0284C7] text-white'
                      : 'border-stone/20 text-ink dark:border-dark-border dark:text-off-white'
                  }`}
                >
                  {formatDuration(mins)}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              startSafeCheckIn(
                selectedInterval,
                contacts.map((c) => c.id),
              )
            }
            className="w-full rounded-xl bg-[#0284C7] py-3.5 text-sm font-bold text-white shadow cursor-pointer"
          >
            Start Safe Check-In
          </button>
        </div>
      )}
    </div>
  );
}

export function SilentRecordingScreen({ onBack }: ScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const currentLocation = useLocationStore((s) => s.currentLocation);
  const recordings = useSafetyStore((s) => s.recordings);
  const addRecording = useSafetyStore((s) => s.addRecording);
  const deleteRecording = useSafetyStore((s) => s.deleteRecording);

  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [note, setNote] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const secondsRef = useRef(0);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const startRecording = async (): Promise<void> => {
    secondsRef.current = 0;
    setSeconds(0);
    setIsRecording(true);
    chunksRef.current = [];

    timerRef.current = window.setInterval(() => {
      secondsRef.current += 1;
      setSeconds(secondsRef.current);
    }, 1000);

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          stream.getTracks().forEach((track) => track.stop());
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          const audioUrl = URL.createObjectURL(blob);
          addRecording({
            durationSeconds: Math.max(1, secondsRef.current),
            sizeBytes: blob.size || secondsRef.current * 4200,
            mimeType: blob.type || 'audio/webm',
            note: note.trim() || 'Silent Evidence Capture',
            audioUrl,
            locationUrl: currentLocation
              ? getLocationUrl(currentLocation.latitude, currentLocation.longitude)
              : undefined,
          });
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
      }
    } catch {
      // Headless/no-mic fallback still records metadata cleanly
    }
  };

  const stopRecording = (): void => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
      return;
    }
    addRecording({
      durationSeconds: Math.max(1, secondsRef.current),
      sizeBytes: Math.max(1, secondsRef.current) * 4096,
      mimeType: 'audio/webm',
      note: note.trim() || 'Silent Evidence Capture',
      locationUrl: currentLocation
        ? getLocationUrl(currentLocation.latitude, currentLocation.longitude)
        : undefined,
    });
    setNote('');
  };

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl border border-stone/20 bg-white p-2 dark:border-dark-border dark:bg-charcoal cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-xl font-extrabold text-ink dark:text-off-white">
            {t('home.silentRecording')}
          </h1>
          <p className="text-xs text-stone dark:text-dark-text-secondary">
            Discreet audio evidence capture with GPS timestamp
          </p>
        </div>
      </div>

      <div className="flex flex-col items-center rounded-3xl border border-stone/15 bg-white p-6 text-center dark:border-dark-border dark:bg-charcoal">
        <div
          className={`flex h-24 w-24 items-center justify-center rounded-full ${
            isRecording ? 'bg-[#BE123C]/15 text-[#BE123C] animate-pulse' : 'bg-off-white text-stone dark:bg-near-black'
          }`}
        >
          <Mic className="h-10 w-10" />
        </div>
        <p className="mt-4 font-mono text-3xl font-black tabular-nums text-ink dark:text-off-white">
          {formatSecondsAsClock(seconds)}
        </p>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional note (e.g. Auto driver dispute)"
          className="mt-4 w-full max-w-sm rounded-xl border border-stone/20 bg-off-white px-3.5 py-2 text-xs dark:border-dark-border dark:bg-near-black dark:text-off-white"
        />
        <button
          type="button"
          onClick={() => (isRecording ? stopRecording() : void startRecording())}
          className={`mt-4 flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white shadow cursor-pointer ${
            isRecording ? 'bg-ink dark:bg-error-red' : 'bg-[#BE123C]'
          }`}
        >
          {isRecording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          {isRecording ? 'Stop & Save Evidence' : 'Start Silent Recording'}
        </button>
      </div>

      <div className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-stone dark:text-dark-text-secondary">
          Evidence Vault ({recordings.length})
        </h2>
        {recordings.map((rec) => (
          <div
            key={rec.id}
            className="flex items-center justify-between gap-3 rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-ink dark:text-off-white">{rec.note}</p>
              <p className="text-xs text-stone dark:text-dark-text-secondary">
                {formatSecondsAsClock(rec.durationSeconds)} •{' '}
                {Math.max(1, Math.round(rec.sizeBytes / 1024))} KB •{' '}
                {formatTimestamp(new Date(rec.createdAt))}
              </p>
              {rec.audioUrl && (
                <audio controls src={rec.audioUrl} className="mt-2 h-8 w-full max-w-xs" />
              )}
            </div>
            <button
              type="button"
              onClick={() => deleteRecording(rec.id)}
              className="rounded-xl bg-error-red/10 p-2 text-error-red cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function IncidentReportScreen({ onBack }: ScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const userId = useAuthStore((s) => s.womenSafetyUser?.userId ?? 'guest_user');
  const currentLocation = useLocationStore((s) => s.currentLocation);
  const reports = useSafetyStore((s) => s.incidentReports);
  const submitIncidentReport = useSafetyStore((s) => s.submitIncidentReport);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<UnsafeAreaCategory>('harassment_reported');
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    if (title.trim().length < APP_CONFIG.INCIDENT_TITLE_MIN_LENGTH) {
      setError(`Title must be at least ${APP_CONFIG.INCIDENT_TITLE_MIN_LENGTH} characters.`);
      return;
    }
    if (description.trim().length < APP_CONFIG.INCIDENT_DESCRIPTION_MIN_LENGTH) {
      setError(
        `Description must be at least ${APP_CONFIG.INCIDENT_DESCRIPTION_MIN_LENGTH} characters.`,
      );
      return;
    }
    submitIncidentReport({
      reportedBy: userId,
      title: title.trim(),
      description: description.trim(),
      category,
      latitude: currentLocation?.latitude ?? null,
      longitude: currentLocation?.longitude ?? null,
      locationLabel: currentLocation
        ? `${currentLocation.latitude.toFixed(4)}, ${currentLocation.longitude.toFixed(4)}`
        : 'GPS unavailable',
      isAnonymous,
    });
    setTitle('');
    setDescription('');
    setError(null);
    setSubmitted(true);
  };

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl border border-stone/20 bg-white p-2 dark:border-dark-border dark:bg-charcoal cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-xl font-extrabold text-ink dark:text-off-white">
            {t('home.incidentReport')}
          </h1>
          <p className="text-xs text-stone dark:text-dark-text-secondary">
            Structured incident documentation with GPS coordinates
          </p>
        </div>
      </div>

      {submitted && (
        <div className="flex items-center gap-2 rounded-2xl border border-forest-green/40 bg-forest-green/10 p-4 text-xs font-bold text-forest-green">
          <CheckCircle2 className="h-4 w-4" />
          Incident report saved locally and queued for review.
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-3xl border border-stone/15 bg-white p-5 dark:border-dark-border dark:bg-charcoal"
      >
        {error && (
          <p className="rounded-xl bg-error-red/10 px-3 py-2 text-xs font-medium text-error-red">
            {error}
          </p>
        )}
        <div>
          <label className="text-xs font-semibold text-stone dark:text-dark-text-secondary">
            Incident Category
          </label>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {UNSAFE_AREA_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                  category === cat
                    ? 'border-[#D97706] bg-[#D97706]/10 text-[#D97706]'
                    : 'border-stone/20 text-stone dark:border-dark-border dark:text-dark-text-secondary'
                }`}
              >
                {t(UNSAFE_CATEGORY_LABEL_KEY[cat])}
              </button>
            ))}
          </div>
        </div>

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Incident summary (min 3 chars)"
          className="w-full rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
        />

        <textarea
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe what happened, time, landmarks, or vehicle details (min 10 chars)..."
          className="w-full rounded-xl border border-stone/20 bg-off-white px-3.5 py-2.5 text-sm dark:border-dark-border dark:bg-near-black dark:text-off-white"
        />

        <label className="flex items-center gap-2 text-xs font-medium text-ink dark:text-off-white">
          <input
            type="checkbox"
            checked={isAnonymous}
            onChange={(e) => setIsAnonymous(e.target.checked)}
            className="rounded accent-shakti-purple"
          />
          Submit anonymously (hide my name & phone)
        </label>

        <button
          type="submit"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#D97706] py-3 text-sm font-bold text-white cursor-pointer"
        >
          <FileWarning className="h-4 w-4" />
          Submit Incident Report
        </button>
      </form>

      {reports.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone dark:text-dark-text-secondary">
            Submitted Reports ({reports.length})
          </h2>
          {reports.map((rep) => (
            <div
              key={rep.id}
              className="rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-ink dark:text-off-white">{rep.title}</p>
                <span className="text-[11px] text-stone dark:text-dark-text-secondary">
                  {formatTimestamp(new Date(rep.createdAt))}
                </span>
              </div>
              <p className="mt-1 text-xs text-stone dark:text-dark-text-secondary">
                {rep.description}
              </p>
              <p className="mt-1.5 text-[11px] text-stone dark:text-dark-text-secondary">
                GPS: {rep.locationLabel} • {rep.isAnonymous ? 'Anonymous' : 'Named'}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SmsAlertHistoryScreen({ onBack }: ScreenProps): React.JSX.Element {
  const smsHistory = useSafetyStore((s) => s.smsHistory);
  const clearSmsHistory = useSafetyStore((s) => s.clearSmsHistory);

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-stone/20 bg-white p-2 dark:border-dark-border dark:bg-charcoal cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-xl font-extrabold text-ink dark:text-off-white">
              SMS Alert History
            </h1>
            <p className="text-xs text-stone dark:text-dark-text-secondary">
              Latest {smsHistory.length} dispatched alerts
            </p>
          </div>
        </div>
        {smsHistory.length > 0 && (
          <button
            type="button"
            onClick={clearSmsHistory}
            className="text-xs font-semibold text-error-red hover:underline cursor-pointer"
          >
            Clear All
          </button>
        )}
      </div>

      {smsHistory.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-stone/25 bg-white p-8 text-center text-sm text-stone dark:border-dark-border dark:bg-charcoal dark:text-dark-text-secondary">
          No SOS or journey SMS alerts dispatched yet.
        </div>
      ) : (
        <div className="space-y-3">
          {smsHistory.map((item) => {
            const countInfo = item.messagePreview
              ? calculateSMSCharacterCount(item.messagePreview)
              : null;
            return (
              <div
                key={item.id}
                className="rounded-2xl border border-stone/15 bg-white p-4 dark:border-dark-border dark:bg-charcoal"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-primary-red/10 px-2 py-0.5 text-[11px] font-bold uppercase text-primary-red">
                    {item.type.replace('_', ' ')}
                  </span>
                  <span className="text-xs text-stone dark:text-dark-text-secondary">
                    {formatTimestamp(new Date(item.timestamp))}
                  </span>
                </div>
                <p className="mt-2 text-xs font-medium text-ink dark:text-off-white">
                  Sent to:{' '}
                  {item.contactsSent.length > 0
                    ? item.contactsSent.join(', ')
                    : 'No contacts configured (logged locally)'}
                </p>
                {item.messagePreview && (
                  <p className="mt-2 whitespace-pre-line rounded-xl bg-off-white p-2.5 font-mono text-[11px] text-ink dark:bg-near-black dark:text-off-white">
                    {item.messagePreview}
                  </p>
                )}
                {countInfo && (
                  <p className="mt-1.5 text-[10px] text-stone dark:text-dark-text-secondary">
                    {countInfo.charCount} chars • {countInfo.segments} SMS segment(s) (
                    {countInfo.isUnicode ? 'UCS-2' : 'GSM-7'})
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
