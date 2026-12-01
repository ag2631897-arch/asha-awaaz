// Root application shell — orchestrates tabs, offline/demo banners, voice session effects,
// pluggable DPDP SpeechAdapter, 4-language i18n, longitudinal Patient Profiles, Dexie persistence,
// state RCH/e-Kavach exports, AES-256-GCM encrypted sync bundle, and optional LLM assist.

import { Suspense, lazy, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { Lang, PatientProfile, VisitRecord } from './core/types';
import { buildReadbackText } from './core/parser/extract';
import { findMatchingPatients, matchPatientDisambiguationByVoice } from './core/patients';
import { buildVisitRecord, initialSessionState, sessionReducer } from './core/session';
import {
  deleteVisit,
  getSetting,
  isStorageFallback,
  listAllPatients,
  listAllVisits,
  recordsToCsv,
  resetDemoData,
  savePatient,
  saveVisit,
  setSetting,
  syncAllPendingVisits,
  todayISO,
  updatePatient,
  updateVisit,
} from './db/repo';
import { decryptSyncBundle, encryptSyncBundle, recordsToEkavachJson, recordsToRchAnmolCsv } from './db/exports';
import { type RecognitionActivity, type RecognitionHandle } from './speech/recognition';
import {
  isAnySpeechInputSupported,
  langToBcp47,
  startSpeechAdapter,
  type SpeechProviderMode,
} from './speech/adapter';
import {
  cancelSpeech,
  getVoiceStatus,
  initVoices,
  playChime,
  speak,
  vibrateDanger,
  type VoiceStatus,
} from './speech/synthesis';
import { fetchHealth, requestLlmExtract, type HealthInfo } from './services/extractClient';
import { COPY, LANG_OPTIONS, MISSING_QUESTIONS } from './app/i18n';
import { HomeScreen } from './screens/HomeScreen';
import { VoiceFlowOverlay } from './screens/VoiceFlowOverlay';
import { ChartIcon, HomeIcon, RegisterIcon, SettingsIcon } from './components/Icons';

const RecordsScreen = lazy(() => import('./screens/RecordsScreen').then((m) => ({ default: m.RecordsScreen })));
const SupervisorScreen = lazy(() =>
  import('./screens/SupervisorScreen').then((m) => ({ default: m.SupervisorScreen })),
);
const SettingsScreen = lazy(() => import('./screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen })));

type Tab = 'home' | 'records' | 'supervisor' | 'settings';

function downloadFile(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function App() {
  const [lang, setLang] = useState<Lang>('hi');
  const [tab, setTab] = useState<Tab>('home');
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [recordsInitialView, setRecordsInitialView] = useState<'list' | 'patients' | 'register' | 'form'>('list');
  const [records, setRecords] = useState<VisitRecord[]>([]);
  const [patients, setPatients] = useState<PatientProfile[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [showDebug, setShowDebug] = useState(false);
  const [handsFree, setHandsFree] = useState(true);
  const [speechMode, setSpeechMode] = useState<SpeechProviderMode>('auto');
  const [useLlm, setUseLlm] = useState(true);
  const [showSamplesDrawer, setShowSamplesDrawer] = useState(() => !isAnySpeechInputSupported(false));
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>(() => getVoiceStatus());
  const [health, setHealth] = useState<HealthInfo>({
    status: 'offline',
    llm_configured: false,
    stt_configured: false,
    stt_provider: null,
    stt_residency: null,
  });
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListeningSub, setIsListeningSub] = useState(false);
  const [isTranscribingSub, setIsTranscribingSub] = useState(false);
  const [subMicHint, setSubMicHint] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [micStatus, setMicStatus] = useState<'starting' | 'on' | 'hearing' | 'quiet' | 'transcribing'>('starting');
  const [noisyRoom, setNoisyRoom] = useState(false);
  const [listenSeconds, setListenSeconds] = useState(0);
  const [syncToast, setSyncToast] = useState<string | null>(null);

  const [session, dispatch] = useReducer(sessionReducer, undefined, initialSessionState);

  const recHandleRef = useRef<RecognitionHandle | null>(null);
  const subRecRef = useRef<RecognitionHandle | null>(null);
  const savedLockRef = useRef(false);
  const lastSavedIdRef = useRef<string | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoVoiceRef = useRef(false);
  const llmTriedRef = useRef<string | null>(null);

  const today = todayISO();
  const micSupported = isAnySpeechInputSupported(health.stt_configured);
  const bcp47 = langToBcp47(lang);
  const c = COPY[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Initial load: records, patient roster, persisted settings, voices, health & online listeners
  useEffect(() => {
    let active = true;
    (async () => {
      const [allVisits, allPatients, savedLang, savedDebug, savedHandsFree, savedSpeech] = await Promise.all([
        listAllVisits(),
        listAllPatients(),
        getSetting('lang'),
        getSetting('debug'),
        getSetting('hands_free'),
        getSetting('speech_mode'),
      ]);
      if (!active) return;
      setRecords(allVisits);
      setPatients(allPatients);
      if (savedLang === 'hi' || savedLang === 'mr' || savedLang === 'bn' || savedLang === 'en') setLang(savedLang);
      if (savedDebug === 'true') setShowDebug(true);
      if (savedHandsFree === 'false') setHandsFree(false);
      if (savedSpeech === 'auto' || savedSpeech === 'web-speech' || savedSpeech === 'server-stt') {
        setSpeechMode(savedSpeech);
      }
    })();

    fetchHealth().then((h) => active && setHealth(h));
    const stopVoices = initVoices((st) => active && setVoiceStatus(st));

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      active = false;
      stopVoices();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      recHandleRef.current?.abort();
      subRecRef.current?.abort();
      cancelSpeech();
    };
  }, []);

  const changeLang = useCallback((next: Lang) => {
    setLang(next);
    void setSetting('lang', next);
  }, []);

  const cycleLang = useCallback(() => {
    const order: Lang[] = ['hi', 'mr', 'bn', 'en'];
    const next = order[(order.indexOf(lang) + 1) % order.length];
    changeLang(next);
  }, [lang, changeLang]);

  const toggleDebug = useCallback((v: boolean) => {
    setShowDebug(v);
    void setSetting('debug', String(v));
  }, []);

  const toggleHandsFree = useCallback((v: boolean) => {
    setHandsFree(v);
    void setSetting('hands_free', String(v));
  }, []);

  const changeSpeechMode = useCallback((m: SpeechProviderMode) => {
    setSpeechMode(m);
    void setSetting('speech_mode', m);
  }, []);

  // Reset disambiguation selection whenever a new draft's patient name changes
  useEffect(() => {
    const name = session.draft?.fields.patient_name;
    if (!name) {
      setSelectedPatientId(null);
      return;
    }
    const matches = findMatchingPatients(name, patients);
    if (matches.length === 1) setSelectedPatientId(matches[0].id);
    else if (matches.length >= 2) setSelectedPatientId((prev) => (prev && (prev === '__new__' || matches.some((m) => m.id === prev)) ? prev : matches[0].id));
    else setSelectedPatientId(null);
  }, [session.draft?.fields.patient_name, patients]);

  const readbackText = useMemo(() => {
    if (!session.draft) return '';
    return buildReadbackText(session.draft.fields, lang, {
      onlyField: session.lastChangedField ?? undefined,
      onlyFields: session.lastChangedFields.length > 0 ? session.lastChangedFields : undefined,
      dangerFlags: session.lastChangedField ? [] : session.draft.danger_flags,
      includeQuestion: true,
    });
  }, [session.draft, session.lastChangedField, session.lastChangedFields, lang]);

  // Effect 1: Primary listening phase (S2) via pluggable SpeechAdapter
  useEffect(() => {
    if (session.phase !== 'listening') {
      recHandleRef.current?.abort();
      recHandleRef.current = null;
      setAudioLevel(0);
      setNoisyRoom(false);
      setListenSeconds(0);
      return;
    }

    cancelSpeech();
    playChime('start');
    // In Server STT mode, real Web Audio RMS feeds onLevel directly (zero mic conflict).
    // In Web Speech mode, the engine's audio/sound/speech events drive a gentle visual pulse.
    let activity: RecognitionActivity = 'starting';
    let hasRealLevel = false;
    let heardAnyVoice = false;
    let quietSince = 0;
    const listenStartedAt = Date.now();
    setMicStatus('starting');
    setNoisyRoom(false);
    setListenSeconds(0);

    const pulse = setInterval(() => {
      if (activity === 'transcribing') {
        setAudioLevel(0);
        return;
      }
      setListenSeconds(Math.floor((Date.now() - listenStartedAt) / 1000));
      if (!hasRealLevel) {
        if (activity === 'sound' || activity === 'speech') {
          setAudioLevel(0.35 + Math.random() * 0.6);
        } else if (activity === 'audio') {
          setAudioLevel(0.05 + Math.random() * 0.06);
        } else {
          setAudioLevel(0);
        }
      }
      if (activity === 'audio' && !heardAnyVoice && quietSince && Date.now() - quietSince > 4500) {
        setMicStatus('quiet');
      }
    }, 140);
    let meterStopped = false;
    const stopMeter = () => {
      if (meterStopped) return;
      meterStopped = true;
      clearInterval(pulse);
      setAudioLevel(0);
    };

    const handle = startSpeechAdapter({
      mode: speechMode,
      sttConfigured: health.stt_configured,
      bcp47,
      continuous: true,
      silenceMs: 8000,
      trailingSilenceMs: 2000,
      onLevel: (lvl) => {
        hasRealLevel = true;
        if (activity !== 'transcribing') setAudioLevel(lvl);
      },
      onNoisyEnvironment: (noisy) => setNoisyRoom(noisy),
      onActivity: (a) => {
        activity = a;
        if (a === 'transcribing') {
          setMicStatus('transcribing');
          setAudioLevel(0);
        } else if (a === 'audio') {
          if (!quietSince) quietSince = Date.now();
          setMicStatus((prev) => (prev === 'transcribing' || prev === 'quiet' ? prev : 'on'));
        } else if (a === 'sound' || a === 'speech') {
          quietSince = 0;
          heardAnyVoice = true;
          setMicStatus((prev) => (prev === 'transcribing' ? prev : 'hearing'));
        }
      },
      onInterim: (text) => dispatch({ type: 'INTERIM_RESULT', text }),
      onFinal: (transcript, confidence) => {
        stopMeter();
        playChime('stop');
        dispatch({ type: 'FINAL_RESULT', transcript, confidence, today: todayISO() });
      },
      onSilence: () => {
        stopMeter();
        playChime('stop');
        dispatch({ type: 'SILENCE_TIMEOUT' });
        void speak(COPY[lang].silence, lang);
      },
      onError: (code) => {
        stopMeter();
        if (
          code === 'network_error' ||
          code === 'unsupported' ||
          code === 'mic_denied' ||
          code === 'mic_silent' ||
          code === 'stt_busy'
        ) {
          setShowSamplesDrawer(true);
        }
        dispatch({ type: 'SPEECH_ERROR', code });
      },
    });
    recHandleRef.current = handle;

    return () => {
      stopMeter();
      handle.abort();
      if (recHandleRef.current === handle) recHandleRef.current = null;
    };
  }, [session.phase, lang, bcp47, speechMode, health.stt_configured]);

  // Effect 2: Retry / Fallback spoken guidance
  useEffect(() => {
    if (session.phase === 'retry') {
      const msg = session.notice === 'nothing_parsed' ? COPY[lang].nothing_parsed : COPY[lang].low_conf;
      void speak(msg, lang);
    } else if (session.phase === 'fallback_input') {
      void speak(COPY[lang].quiet_spot, lang);
    }
  }, [session.phase, session.notice, lang]);

  const draftPatientNameRef = useRef<string | null>(null);
  const patientsRef = useRef<PatientProfile[]>(patients);
  draftPatientNameRef.current = session.draft?.fields.patient_name ?? null;
  patientsRef.current = patients;

  const startSubListenNow = useCallback(
    (mode: 'missing' | 'confirm', isAuto = false) => {
      subRecRef.current?.abort();
      cancelSpeech();
      setIsSpeaking(false);
      setSubMicHint(null);
      setIsTranscribingSub(false);
      playChime('start');
      setIsListeningSub(true);
      const handle = startSpeechAdapter({
        mode: speechMode,
        sttConfigured: health.stt_configured,
        bcp47,
        continuous: false,
        silenceMs: 7000,
        onActivity: (a) => {
          if (a === 'transcribing') setIsTranscribingSub(true);
        },
        onFinal: (transcript) => {
          setIsListeningSub(false);
          setIsTranscribingSub(false);
          setSubMicHint(null);
          playChime('stop');
          if (mode === 'missing') {
            dispatch({ type: 'MISSING_ANSWER', transcript, today: todayISO() });
          } else {
            // Check hands-free duplicate-name disambiguation before normal confirm parsing
            const matches = findMatchingPatients(draftPatientNameRef.current, patientsRef.current);
            if (matches.length >= 2) {
              const picked = matchPatientDisambiguationByVoice(transcript, matches);
              if (picked) {
                setSelectedPatientId(picked === '__new__' ? '__new__' : picked.id);
                const msg =
                  picked === '__new__'
                    ? lang === 'en'
                      ? 'Adding as new patient. Is this correct?'
                      : 'नया मरीज़ चुना गया। सही है?'
                    : lang === 'en'
                      ? `Selected ${picked.name}, ${picked.husband_or_guardian}. Is this correct?`
                      : `${picked.name}, पति ${picked.husband_or_guardian} चुना गया। सही है?`;
                void speak(msg, lang, 0.92);
                return;
              }
            }
            dispatch({ type: 'CONFIRM_VOICE_RESPONSE', transcript, today: todayISO() });
          }
        },
        onSilence: () => {
          setIsListeningSub(false);
          setIsTranscribingSub(false);
          if (!isAuto) setSubMicHint(COPY[lang].silence);
        },
        onError: (code) => {
          setIsListeningSub(false);
          setIsTranscribingSub(false);
          if (code === 'stt_busy') setSubMicHint(COPY[lang].stt_busy);
          else if (code === 'mic_denied') setSubMicHint(COPY[lang].mic_denied);
          else if (code === 'mic_silent') setSubMicHint(COPY[lang].mic_silent);
          else if (!isAuto) setSubMicHint(COPY[lang].network_err);
          if (isAuto && (code === 'mic_denied' || code === 'unsupported')) {
            autoVoiceRef.current = false;
          }
        },
      });
      subRecRef.current = handle;
    },
    [speechMode, health.stt_configured, bcp47, lang],
  );

  // Effect 3: Missing-field targeted question read aloud (+ hands-free auto-listen)
  useEffect(() => {
    if (session.phase !== 'asking_missing' || !session.activeQuestion) return;
    const q = MISSING_QUESTIONS[lang][session.activeQuestion].q;
    let cancelled = false;
    let autoTimer: ReturnType<typeof setTimeout> | null = null;
    setIsSpeaking(true);
    speak(q, lang).finally(() => {
      if (cancelled) return;
      setIsSpeaking(false);
      if (handsFree && autoVoiceRef.current && micSupported && isOnline) {
        autoTimer = setTimeout(() => {
          if (!cancelled) startSubListenNow('missing', true);
        }, 250);
      }
    });
    return () => {
      cancelled = true;
      if (autoTimer) clearTimeout(autoTimer);
      cancelSpeech();
    };
  }, [session.phase, session.activeQuestion, lang, handsFree, micSupported, isOnline, startSubListenNow]);

  // Effect 4: Confirming phase — danger vibration + spoken read-back → READBACK_DONE
  useEffect(() => {
    if (session.phase !== 'confirming' || !session.draft) return;
    if (session.draft.danger_flags.length > 0 && !session.lastChangedField) {
      vibrateDanger();
    }
    let cancelled = false;
    setIsSpeaking(true);
    speak(readbackText, lang, 0.9).finally(() => {
      if (cancelled) return;
      setIsSpeaking(false);
      dispatch({ type: 'READBACK_DONE' });
    });
    return () => {
      cancelled = true;
      cancelSpeech();
    };
  }, [session.phase, session.draft, session.lastChangedField, readbackText, lang]);

  // Effect 4b: Hands-free auto-listen right after "Sahi hai?" read-back OR "What should I change?" prompt
  useEffect(() => {
    if (session.phase !== 'awaiting_answer') return;
    if (session.focusedField) {
      subRecRef.current?.abort();
      setIsListeningSub(false);
      return;
    }
    let cancelled = false;
    let t: ReturnType<typeof setTimeout> | null = null;

    if (session.notice === 'ask_correction') {
      subRecRef.current?.abort();
      setIsListeningSub(false);
      setIsSpeaking(true);
      speak(COPY[lang].ask_correction_spoken, lang, 0.92).finally(() => {
        if (cancelled) return;
        setIsSpeaking(false);
        if (handsFree && autoVoiceRef.current && micSupported && isOnline) {
          t = setTimeout(() => {
            if (!cancelled) startSubListenNow('confirm', true);
          }, 250);
        }
      });
      return () => {
        cancelled = true;
        if (t) clearTimeout(t);
        cancelSpeech();
      };
    }

    if (!handsFree || !autoVoiceRef.current || !micSupported || !isOnline) return;
    t = setTimeout(() => {
      if (!cancelled) startSubListenNow('confirm', true);
    }, 250);
    return () => {
      cancelled = true;
      if (t) clearTimeout(t);
    };
  }, [session.phase, session.notice, session.focusedField, lang, handsFree, micSupported, isOnline, startSubListenNow]);

  // Effect 5: Optional server LLM extraction
  useEffect(() => {
    if (!useLlm || !health.llm_configured || !isOnline) return;
    if (!session.draft || session.draft.parser_source !== 'rules') return;
    if (!session.transcript || llmTriedRef.current === session.transcript) return;
    if (session.phase !== 'confirming' && session.phase !== 'asking_missing') return;

    llmTriedRef.current = session.transcript;
    let cancelled = false;
    requestLlmExtract(session.transcript, bcp47, today).then((res) => {
      if (cancelled || !res.ok) return;
      dispatch({ type: 'LLM_MERGED', llmFields: res.fields, today });
    });
    return () => {
      cancelled = true;
    };
  }, [useLlm, health.llm_configured, isOnline, session.draft, session.transcript, session.phase, today, bcp47]);

  // Effect 6: Save confirmed record + link or auto-create longitudinal PatientProfile (pending_anm)
  useEffect(() => {
    if (session.phase !== 'saved') {
      savedLockRef.current = false;
      return;
    }
    if (savedLockRef.current) return;
    savedLockRef.current = true;
    autoVoiceRef.current = false;
    subRecRef.current?.abort();
    setIsListeningSub(false);

    const record = buildVisitRecord(session, {
      workerId: 'कमला (Kamla)',
      lang,
    });
    lastSavedIdRef.current = record.id;

    playChime('saved');
    void speak(COPY[lang].saved, lang);

    (async () => {
      let patientId: string | null =
        selectedPatientId && selectedPatientId !== '__new__' ? selectedPatientId : null;

      if (!patientId && record.patient_name) {
        const matches = findMatchingPatients(record.patient_name, patients);
        if (matches.length === 1 && selectedPatientId !== '__new__') {
          patientId = matches[0].id;
        } else {
          // ASHA voice quick-add: create a new profile marked pending_anm for ANM verification
          const newProfile: PatientProfile = {
            id: `pat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: record.patient_name,
            husband_or_guardian: '—',
            hamlet: '—',
            rch_id: null,
            active_program: record.visit_type ?? 'OTHER',
            worker_id: record.worker_id,
            status: 'active',
            verification_status: 'pending_anm',
            created_at: new Date().toISOString(),
          };
          await savePatient(newProfile);
          patientId = newProfile.id;
          setPatients(await listAllPatients());
        }
      }

      record.patient_id = patientId;
      await saveVisit(record);
      setRecords(await listAllVisits());
    })();

    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => {
      dispatch({ type: 'RESET' });
      setTab('home');
    }, 3500);
    return () => {
      if (savedTimerRef.current) {
        clearTimeout(savedTimerRef.current);
        savedTimerRef.current = null;
      }
    };
  }, [session, lang, selectedPatientId, patients]);

  useEffect(() => {
    setSubMicHint(null);
    if (session.phase !== 'asking_missing' && session.phase !== 'awaiting_answer' && session.phase !== 'confirming') {
      subRecRef.current?.abort();
      subRecRef.current = null;
      setIsListeningSub(false);
      setIsTranscribingSub(false);
    }
  }, [session.phase, session.activeQuestion]);

  const handleStopListening = useCallback(() => {
    recHandleRef.current?.stop();
  }, []);

  const handleStartSubListen = useCallback(
    (mode: 'missing' | 'confirm') => {
      if (isListeningSub) {
        subRecRef.current?.stop();
        setIsListeningSub(false);
        return;
      }
      startSubListenNow(mode, false);
    },
    [isListeningSub, startSubListenNow],
  );

  const handleOpenOutput = useCallback((target: 'home' | 'register' | 'form' | 'supervisor') => {
    if (savedTimerRef.current) {
      clearTimeout(savedTimerRef.current);
      savedTimerRef.current = null;
    }
    dispatch({ type: 'RESET' });
    if (target === 'register') {
      setSelectedRecordId(null);
      setRecordsInitialView('register');
      setTab('records');
    } else if (target === 'form') {
      setSelectedRecordId(lastSavedIdRef.current);
      setRecordsInitialView('form');
      setTab('records');
    } else if (target === 'supervisor') {
      setTab('supervisor');
    } else {
      setTab('home');
    }
  }, []);

  const handleReplayReadback = useCallback(() => {
    if (!readbackText) return;
    subRecRef.current?.abort();
    setIsListeningSub(false);
    setIsSpeaking(true);
    speak(readbackText, lang, 0.9).finally(() => setIsSpeaking(false));
  }, [readbackText, lang]);

  const handleSampleSelect = useCallback((transcript: string, confidence: number) => {
    autoVoiceRef.current = false;
    llmTriedRef.current = null;
    setTab('home');
    dispatch({ type: 'SAMPLE_PHRASE', transcript, confidence, today: todayISO() });
  }, []);

  const handleExportCsv = useCallback((subset: VisitRecord[]) => {
    downloadFile(recordsToCsv(subset), `asha-awaaz-visits-${todayISO()}.csv`, 'text/csv;charset=utf-8');
  }, []);

  const handleExportRchCsv = useCallback(
    (subset: VisitRecord[]) => {
      downloadFile(
        recordsToRchAnmolCsv(subset, patients),
        `asha-awaaz-rch-anmol-${todayISO()}.csv`,
        'text/csv;charset=utf-8',
      );
    },
    [patients],
  );

  const handleExportEkavachJson = useCallback(
    (subset: VisitRecord[]) => {
      downloadFile(
        recordsToEkavachJson(subset, patients),
        `asha-awaaz-ekavach-${todayISO()}.json`,
        'application/json;charset=utf-8',
      );
    },
    [patients],
  );

  const handleExportEncryptedBundle = useCallback(
    async (passphrase: string): Promise<{ verified: boolean; count: number }> => {
      const bundle = await encryptSyncBundle(records, patients, passphrase);
      let verified = false;
      try {
        const dec = await decryptSyncBundle(bundle, passphrase);
        verified = dec.visits.length === records.length && dec.patients.length === patients.length;
      } catch {
        verified = false;
      }
      downloadFile(
        JSON.stringify(bundle, null, 2),
        `asha-awaaz-encrypted-sync-${todayISO()}.json`,
        'application/json;charset=utf-8',
      );
      return { verified, count: records.length };
    },
    [records, patients],
  );

  const handleDeleteRecord = useCallback(async (id: string) => {
    await deleteVisit(id);
    setRecords(await listAllVisits());
  }, []);

  const handleUpdateRecord = useCallback(async (id: string, patch: Partial<VisitRecord>) => {
    await updateVisit(id, patch);
    setRecords(await listAllVisits());
  }, []);

  const handleAddPatient = useCallback(async (p: Omit<PatientProfile, 'id' | 'created_at'>) => {
    const profile: PatientProfile = {
      ...p,
      id: `pat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      created_at: new Date().toISOString(),
    };
    await savePatient(profile);
    setPatients(await listAllPatients());
  }, []);

  const handleUpdatePatient = useCallback(async (id: string, patch: Partial<PatientProfile>) => {
    await updatePatient(id, patch);
    setPatients(await listAllPatients());
  }, []);

  const handleResetDemo = useCallback(async () => {
    const { visits, patients: freshPatients } = await resetDemoData();
    setRecords(visits);
    setPatients(freshPatients);
  }, []);

  const handleSyncPending = useCallback(async () => {
    const count = await syncAllPendingVisits();
    if (count > 0) {
      setRecords(await listAllVisits());
      setSyncToast(`${count} ${COPY[lang].sync_done_toast}`);
      setTimeout(() => setSyncToast(null), 3500);
    }
  }, [lang]);

  const handleSpeakReminders = useCallback(
    (dueList: VisitRecord[]) => {
      if (!dueList.length) return;
      const text =
        lang === 'en'
          ? `Reminder. ${dueList.length} visits are due. ` +
            dueList.map((r) => `${r.patient_name ?? 'Patient'}, ${r.visit_type ?? ''}`).join('. ')
          : `ध्यान दें। ${dueList.length} विज़िट बाकी हैं। ` +
            dueList.map((r) => `${r.patient_name ?? 'मरीज़'}, ${r.visit_type ?? ''}`).join('। ');
      void speak(text, lang, 0.92);
    },
    [lang],
  );

  const homeNotice = useMemo(() => {
    if (session.phase !== 'idle' || !session.notice) return null;
    if (session.notice === 'silence') return c.silence;
    if (session.notice === 'mic_denied') return c.mic_denied;
    if (session.notice === 'unsupported') return c.unsupported;
    if (session.notice === 'network_error') return c.network_err;
    if (session.notice === 'mic_silent') return c.mic_silent;
    if (session.notice === 'stt_busy') return c.stt_busy;
    return null;
  }, [session.phase, session.notice, c]);

  const inOverlay = session.phase !== 'idle';
  const containerWidth = tab === 'supervisor' || tab === 'records' ? 'max-w-[720px]' : 'max-w-[480px]';
  const currentLangShort = LANG_OPTIONS.find((o) => o.code === lang)?.short ?? 'हिं';

  return (
    <div className="min-h-screen flex flex-col bg-bg text-ink">
      {/* Persistent Print-safe Demo Banner (FR-23) */}
      <div className="print-only-demo bg-amber-900 text-amber-50 text-center text-[13px] font-bold py-1.5 px-3 tracking-wide">
        ⚠ {c.demo_banner}
      </div>

      {/* Offline Banner (FR-41) */}
      {!isOnline && (
        <div role="status" className="no-print bg-slate-800 text-white text-center text-[14px] font-semibold py-1.5 px-3">
          {c.offline_banner} · {c.offline_note}
        </div>
      )}

      {/* Top App Bar */}
      <header className="no-print sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-line">
        <div className={`mx-auto w-full ${containerWidth} px-4 h-16 flex items-center justify-between gap-2`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/icon.svg" alt="" className="w-9 h-9 rounded-xl shrink-0" />
            <h1 className="text-[22px] font-extrabold text-primary truncate">{c.app_name}</h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={cycleLang}
              aria-label="Switch language"
              className="min-h-[44px] px-3 rounded-xl bg-surface border border-line font-bold text-[15px] text-ink hover:bg-teal-50"
            >
              {currentLangShort} ↻
            </button>
            <button
              type="button"
              onClick={() => {
                if (inOverlay) dispatch({ type: 'CANCEL' });
                setTab('settings');
              }}
              aria-label={c.tab_settings}
              className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center ${
                tab === 'settings' && !inOverlay
                  ? 'bg-primary text-white border-primary'
                  : 'bg-surface text-ink border-line hover:bg-teal-50'
              }`}
            >
              <SettingsIcon className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className={`flex-1 mx-auto w-full ${containerWidth} px-4 pt-4 pb-24`}>
        {inOverlay ? (
          <VoiceFlowOverlay
            lang={lang}
            today={today}
            state={session}
            readbackText={readbackText}
            audioLevel={audioLevel}
            micStatus={micStatus}
            noisyRoom={noisyRoom}
            listenSeconds={listenSeconds}
            isSpeaking={isSpeaking}
            isListeningSub={isListeningSub}
            isTranscribingSub={isTranscribingSub}
            subMicHint={subMicHint}
            hasHindiVoice={voiceStatus.hasHindiVoice}
            micSupported={micSupported}
            isOnline={isOnline}
            showDebug={showDebug}
            patients={patients}
            allVisits={records}
            selectedPatientId={selectedPatientId}
            onSelectPatient={setSelectedPatientId}
            dispatch={dispatch}
            onStopListening={handleStopListening}
            onStartSubListen={handleStartSubListen}
            onReplayReadback={handleReplayReadback}
            onOpenOutput={handleOpenOutput}
          />
        ) : tab === 'home' ? (
          <HomeScreen
            lang={lang}
            today={today}
            records={records}
            notice={homeNotice}
            micSupported={micSupported}
            isOnline={isOnline}
            showSamplesDrawer={showSamplesDrawer}
            onToggleSamples={() => setShowSamplesDrawer((v) => !v)}
            onMicTap={() => {
              autoVoiceRef.current = true;
              llmTriedRef.current = null;
              dispatch({ type: 'MIC_TAP' });
            }}
            onSampleSelect={handleSampleSelect}
            onOpenRecord={(id) => {
              setRecordsInitialView('list');
              setSelectedRecordId(id);
              setTab('records');
            }}
            onSpeakReminders={handleSpeakReminders}
            onSyncPending={handleSyncPending}
            syncToast={syncToast}
          />
        ) : tab === 'records' ? (
          <Suspense fallback={<div className="py-12 text-center text-muted font-semibold">…</div>}>
            <RecordsScreen
              lang={lang}
              today={today}
              records={records}
              patients={patients}
              selectedId={selectedRecordId}
              initialView={recordsInitialView}
              isOnline={isOnline}
              onSelect={setSelectedRecordId}
              onDelete={handleDeleteRecord}
              onUpdate={handleUpdateRecord}
              onExportCsv={handleExportCsv}
              onExportRchCsv={handleExportRchCsv}
              onExportEkavachJson={handleExportEkavachJson}
              onExportEncryptedBundle={handleExportEncryptedBundle}
              onSyncPending={handleSyncPending}
            />
          </Suspense>
        ) : tab === 'supervisor' ? (
          <Suspense fallback={<div className="py-12 text-center text-muted font-semibold">…</div>}>
            <SupervisorScreen
              lang={lang}
              today={today}
              records={records}
              patients={patients}
              onOpenRecord={(id) => {
                setRecordsInitialView('list');
                setSelectedRecordId(id);
                setTab('records');
              }}
              onExportCsv={handleExportCsv}
              onAddPatient={handleAddPatient}
              onUpdatePatient={handleUpdatePatient}
            />
          </Suspense>
        ) : (
          <Suspense fallback={<div className="py-12 text-center text-muted font-semibold">…</div>}>
            <SettingsScreen
              lang={lang}
              onLangChange={changeLang}
              voiceStatus={voiceStatus}
              health={health}
              speechMode={speechMode}
              onSpeechModeChange={changeSpeechMode}
              useLlm={useLlm}
              onToggleLlm={setUseLlm}
              showDebug={showDebug}
              onToggleDebug={toggleDebug}
              handsFree={handsFree}
              onToggleHandsFree={toggleHandsFree}
              storageFallback={isStorageFallback()}
              onVoiceTest={() => void speak(c.voice_test_sentence, lang, 0.9)}
              onSampleSelect={handleSampleSelect}
              onResetDemo={handleResetDemo}
            />
          </Suspense>
        )}
      </main>

      {/* Bottom Tab Navigation */}
      {!inOverlay && (
        <nav
          aria-label="Primary navigation"
          className="no-print fixed bottom-0 inset-x-0 z-20 bg-white border-t-2 border-line"
        >
          <div className="mx-auto max-w-[720px] grid grid-cols-4">
            <NavTab active={tab === 'home'} label={c.tab_home} onClick={() => setTab('home')}>
              <HomeIcon className="w-6 h-6" />
            </NavTab>
            <NavTab
              active={tab === 'records'}
              label={c.tab_records}
              onClick={() => {
                setSelectedRecordId(null);
                setTab('records');
              }}
            >
              <RegisterIcon className="w-6 h-6" />
            </NavTab>
            <NavTab active={tab === 'supervisor'} label={c.tab_supervisor} onClick={() => setTab('supervisor')}>
              <ChartIcon className="w-6 h-6" />
            </NavTab>
            <NavTab active={tab === 'settings'} label={c.tab_settings} onClick={() => setTab('settings')}>
              <SettingsIcon className="w-6 h-6" />
            </NavTab>
          </div>
        </nav>
      )}
    </div>
  );
}

function NavTab({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`min-h-[64px] py-2 flex flex-col items-center justify-center gap-0.5 text-[13px] font-bold transition-colors ${
        active ? 'text-primary bg-teal-50 border-t-4 border-primary' : 'text-muted hover:text-ink'
      }`}
    >
      {children}
      <span>{label}</span>
    </button>
  );
}

export default App;
