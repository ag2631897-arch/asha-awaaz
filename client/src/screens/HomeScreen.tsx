// S1: Home screen — "आज की विज़िट", due/overdue visits, giant 120px Mic button & sample-phrase shortcut.

import { useState } from 'react';
import type { Lang, VisitRecord } from '../core/types';
import { COPY, formatShortDate, visitTypeShort } from '../app/i18n';
import { formatDueBadge, isCreatedToday, isDueToday, isOverdue } from '../core/schedule';
import { MicButton, StatusBadge } from '../components/Common';
import { AlertIcon, CheckIcon, SpeakerIcon } from '../components/Icons';
import { speak } from '../speech/synthesis';
import samples from '../data/samples.json';
import ashaQuestions from '../data/asha-questions.json';

interface AshaQuestionItem {
  id: string;
  badge_hi: string;
  badge_en: string;
  q_hi: string;
  q_mr: string;
  q_bn: string;
  q_en: string;
  cue_hi: string;
  cue_en: string;
  say_example: string;
}

const QUESTION_BANK = ashaQuestions as unknown as Record<'ANC' | 'HBNC' | 'HBYC', AshaQuestionItem[]>;

interface SampleItem {
  id: string;
  tag_hi: string;
  tag_en: string;
  transcript: string;
  confidence: number;
}

export function HomeScreen({
  lang,
  today,
  records,
  notice,
  micSupported,
  isOnline,
  showSamplesDrawer,
  onToggleSamples,
  onMicTap,
  onSampleSelect,
  onOpenRecord,
  onSpeakReminders,
  onSyncPending,
  syncToast,
}: {
  lang: Lang;
  today: string;
  records: VisitRecord[];
  notice: string | null;
  micSupported: boolean;
  isOnline: boolean;
  showSamplesDrawer: boolean;
  onToggleSamples: () => void;
  onMicTap: () => void;
  onSampleSelect: (transcript: string, confidence: number) => void;
  onOpenRecord: (id: string) => void;
  onSpeakReminders: (dueRecords: VisitRecord[]) => void;
  onSyncPending: () => void;
  syncToast: string | null;
}) {
  const c = COPY[lang];
  const [customPhrase, setCustomPhrase] = useState('');
  const [sampleGroup, setSampleGroup] = useState<'core' | 'regional' | 'edge' | 'all'>('core');
  const [showQuestionsGuide, setShowQuestionsGuide] = useState(false);
  const [guideTab, setGuideTab] = useState<'ANC' | 'HBNC' | 'HBYC'>('ANC');
  const todayRecords = records.filter((r) => isCreatedToday(r, today));
  const pendingCount = records.filter((r) => r.sync_status === 'pending').length;

  const filteredSamples = (samples as SampleItem[]).filter((s) => {
    if (sampleGroup === 'all') return true;
    const n = Number(s.id.replace(/\D/g, ''));
    if (sampleGroup === 'core') return (n >= 1 && n <= 5) || n >= 15;
    if (sampleGroup === 'edge') return n >= 6 && n <= 8;
    return n >= 9 && n <= 14;
  });

  const activeQuestions = QUESTION_BANK[guideTab] ?? [];
  const questionText = (q: AshaQuestionItem) =>
    lang === 'mr' ? q.q_mr : lang === 'bn' ? q.q_bn : lang === 'en' ? q.q_en : q.q_hi;
  const speakQuestionsList = () => {
    const text = activeQuestions.map((q, idx) => `${idx + 1}. ${questionText(q)}`).join(' ');
    void speak(text, lang, 0.92);
  };
  const dueRecords = records
    .filter((r) => isOverdue(r, today) || isDueToday(r, today))
    .slice(0, 4);

  const stageLabel = (r: VisitRecord): string => {
    if (r.pregnancy_month != null) return lang === 'hi' ? `${r.pregnancy_month}वाँ माह` : `Mo ${r.pregnancy_month}`;
    if (r.hbnc_day != null) return lang === 'hi' ? `दिन ${r.hbnc_day}` : `Day ${r.hbnc_day}`;
    if (r.child_age_months != null) return lang === 'hi' ? `${r.child_age_months} माह` : `${r.child_age_months}m`;
    return '';
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Notice toast if returning from silence/error */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl bg-warnbg text-warntext border border-amber-400 px-4 py-3 text-[16px] font-semibold"
        >
          {notice}
        </div>
      )}

      {!micSupported && (
        <div className="rounded-xl bg-warnbg text-warntext border border-amber-400 px-4 py-3 text-[16px]">
          <p className="font-bold">{c.unsupported}</p>
          <p className="text-[14px] mt-1">{lang === 'hi' ? COPY.en.unsupported : COPY.hi.unsupported}</p>
        </div>
      )}

      {/* Primary action: Giant Mic button */}
      <section className="rounded-3xl bg-surface border border-line p-6 flex flex-col items-center text-center gap-3">
        <MicButton
          state={micSupported && isOnline ? 'idle' : 'disabled'}
          onClick={onMicTap}
          label={c.mic_hint}
          size={120}
        />
        <p className="text-[20px] font-bold text-ink">{c.mic_hint}</p>
        {!isOnline && (
          <p className="text-[14px] font-semibold text-warntext bg-warnbg px-3 py-1 rounded-full border border-amber-400">
            {c.offline_note}
          </p>
        )}
        <button
          type="button"
          onClick={onToggleSamples}
          className="min-h-[48px] px-4 py-2 rounded-xl bg-white border-2 border-primary text-primary font-bold text-[16px] hover:bg-teal-50"
        >
          {c.sample_phrases_btn} {showSamplesDrawer ? '▲' : '▼'}
        </button>

        {showSamplesDrawer && (
          <div className="w-full pt-2 space-y-2 text-left">
            <form
              className="flex gap-2 pb-1"
              onSubmit={(e) => {
                e.preventDefault();
                if (!customPhrase.trim()) return;
                onSampleSelect(customPhrase.trim(), 0.95);
                setCustomPhrase('');
              }}
            >
              <input
                type="text"
                value={customPhrase}
                onChange={(e) => setCustomPhrase(e.target.value)}
                placeholder={
                  lang === 'hi'
                    ? 'या कोई भी वाक्य लिखें (जैसे: राधा बेन, 6वां महीना, BP 145/90...)'
                    : 'Or type any Hinglish/Hindi visit note to test...'
                }
                className="flex-1 min-h-[48px] px-3 rounded-xl bg-white border border-line text-[15px]"
              />
              <button
                type="submit"
                className="min-h-[48px] px-4 rounded-xl bg-primary text-white font-bold text-[15px] shrink-0"
              >
                {c.send}
              </button>
            </form>
            <div className="flex flex-wrap gap-1.5 pb-1">
              {(
                [
                  ['core', lang === 'en' ? 'Core & MCP (7)' : 'मुख्य व MCP (7)'],
                  ['regional', lang === 'en' ? 'Regional & Code-Mix (6)' : 'बोली / कोड-मिक्स (6)'],
                  ['edge', lang === 'en' ? 'Safety & Errors (3)' : 'सुरक्षा / त्रुटि (3)'],
                  ['all', lang === 'en' ? 'All (16)' : 'सभी (16)'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSampleGroup(key)}
                  className={`min-h-[38px] px-3 rounded-full text-[13px] font-bold border ${
                    sampleGroup === key ? 'bg-primary text-white border-primary' : 'bg-white text-ink border-line'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {filteredSamples.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSampleSelect(s.transcript, s.confidence)}
                className="w-full min-h-[56px] p-3 rounded-xl bg-white hover:bg-teal-50 border border-line text-left transition-colors"
              >
                <div className="text-[14px] font-bold text-primary">
                  {s.id} · {lang === 'en' ? s.tag_en : s.tag_hi}
                </div>
                <div className="text-[15px] text-ink leading-snug mt-0.5">“{s.transcript}”</div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Guided MoHFW ASHA Visit Questions Checklist (what ASHAs ask mothers during home visits) */}
      <section className="rounded-2xl bg-white border border-line overflow-hidden">
        <button
          type="button"
          onClick={() => setShowQuestionsGuide((v) => !v)}
          className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-surface"
        >
          <div>
            <div className="font-bold text-[16px] text-ink">
              📋{' '}
              {lang === 'en'
                ? 'ASHA Home-Visit Questions Guide (ANC · HBNC · HBYC)'
                : lang === 'mr'
                  ? 'आशा भेटीचे महत्त्वाचे प्रश्न (ANC · HBNC · HBYC)'
                  : lang === 'bn'
                    ? 'আশা কর্মীর জরুরি প্রশ্ন তালিকা (ANC · HBNC · HBYC)'
                    : 'ASHA के ज़रूरी सवाल (ANC · HBNC · HBYC)'}
            </div>
            <div className="text-[13px] text-muted">
              {lang === 'en'
                ? '18 MoHFW MCP Card questions — hear aloud or record answers by voice'
                : 'MCP कार्ड के 18 ज़रूरी सवाल — सुनें और सीधे आवाज़ से दर्ज करें'}
            </div>
          </div>
          <span className="font-bold text-primary text-[15px] shrink-0">{showQuestionsGuide ? '▲' : '▼'}</span>
        </button>

        {showQuestionsGuide && (
          <div className="px-4 pb-4 pt-1 border-t border-line space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['ANC', lang === 'en' ? 'ANC Pregnant (6)' : 'गर्भवती ANC (6)'],
                  ['HBNC', lang === 'en' ? 'HBNC Newborn (7)' : 'नवजात HBNC (7)'],
                  ['HBYC', lang === 'en' ? 'HBYC Child (5)' : 'बच्चा HBYC (5)'],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setGuideTab(tab)}
                  className={`min-h-[38px] px-3 rounded-full text-[13px] font-bold border ${
                    guideTab === tab ? 'bg-primary text-white border-primary' : 'bg-surface text-ink border-line'
                  }`}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={speakQuestionsList}
                className="ml-auto min-h-[38px] px-3 rounded-full bg-teal-50 border border-primary/40 text-primary text-[13px] font-bold inline-flex items-center gap-1"
              >
                <SpeakerIcon className="w-4 h-4" /> {lang === 'en' ? 'Read aloud' : 'बोलकर सुनें'}
              </button>
            </div>

            <div className="space-y-2">
              {activeQuestions.map((q, idx) => (
                <div key={q.id} className="rounded-xl bg-surface border border-line p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-bold px-2 py-0.5 rounded-full bg-white border border-line text-primary">
                      {idx + 1}. {lang === 'en' ? q.badge_en : q.badge_hi}
                    </span>
                    <button
                      type="button"
                      onClick={() => void speak(questionText(q), lang, 0.92)}
                      aria-label="Speak question"
                      className="text-primary p-1 rounded hover:bg-teal-50"
                    >
                      <SpeakerIcon className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-[15px] font-bold text-ink leading-snug">{questionText(q)}</p>
                  <p className="text-[12.5px] text-muted">{lang === 'en' ? q.cue_en : q.cue_hi}</p>
                  <div className="text-[12.5px] font-semibold text-primary">
                    🎤 {lang === 'en' ? 'Say:' : 'ऐसे बोलें:'} “{q.say_example}”
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={onMicTap}
              className="w-full min-h-[48px] rounded-xl bg-primary text-white font-bold text-[16px] hover:bg-primary-dark"
            >
              🎤 {lang === 'en' ? 'Record answers by voice now' : 'अब आवाज़ से जवाब रिकॉर्ड करें'}
            </button>
          </div>
        )}
      </section>

      {/* Simulated sync status bar (v1 offline → online demo flow) */}
      {syncToast && (
        <div role="status" className="rounded-xl bg-emerald-50 text-success border border-emerald-300 px-4 py-2.5 text-[15px] font-bold">
          ✓ {syncToast}
        </div>
      )}
      {pendingCount > 0 && (
        <div className="rounded-2xl bg-warnbg/70 border border-amber-400 px-4 py-3 flex items-center justify-between gap-2">
          <div className="text-[15px] font-bold text-warntext">
            {c.sync_pending} ({pendingCount})
          </div>
          <button
            type="button"
            disabled={!isOnline}
            onClick={onSyncPending}
            className="min-h-[44px] px-3.5 rounded-xl bg-primary text-white font-bold text-[14px] hover:bg-primary-dark disabled:opacity-50"
          >
            {c.sync_now_btn}
          </button>
        </div>
      )}

      {/* Today's visits */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[22px] font-bold text-ink">
            {c.home_title} <span className="text-muted font-semibold">({todayRecords.length})</span>
          </h2>
        </div>

        {todayRecords.length === 0 ? (
          <div className="rounded-2xl bg-surface border border-line p-5 text-center text-muted text-[17px]">
            {c.empty_today}
          </div>
        ) : (
          <div className="space-y-2.5">
            {todayRecords.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onOpenRecord(r.id)}
                className="w-full text-left rounded-2xl bg-white hover:bg-surface border-2 border-line p-4 space-y-1.5 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-success text-white flex items-center justify-center shrink-0">
                      <CheckIcon className="w-4 h-4" />
                    </span>
                    <span className="font-bold text-[19px] leading-snug">
                      {r.patient_name ?? '—'} · {visitTypeShort(r.visit_type, lang)}
                      {stageLabel(r) ? ` · ${stageLabel(r)}` : ''}
                    </span>
                  </div>
                  {r.danger_flags.length > 0 && (
                    <StatusBadge tone="danger">
                      <AlertIcon className="w-3.5 h-3.5" />
                      {lang === 'hi' ? 'ख़तरा' : 'Danger'}
                    </StatusBadge>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[15px] text-muted pl-8">
                  {r.bp_systolic != null && r.bp_diastolic != null && (
                    <span className="font-semibold text-ink">
                      BP {r.bp_systolic}/{r.bp_diastolic}
                    </span>
                  )}
                  {r.next_visit_date && (
                    <span>
                      {lang === 'hi' ? 'अगली:' : 'Next:'} {formatShortDate(r.next_visit_date, lang)}
                    </span>
                  )}
                  {r.sync_status === 'pending' && <StatusBadge tone="warn">{c.sync_pending}</StatusBadge>}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Due & overdue visits (US-11 + stretch US-15 spoken reminders) */}
      {dueRecords.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[20px] font-bold text-ink">
              {c.due_title} <span className="text-muted">({dueRecords.length})</span>
            </h2>
            <button
              type="button"
              onClick={() => onSpeakReminders(dueRecords)}
              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-surface border border-line text-[14px] font-bold text-primary inline-flex items-center gap-1.5 hover:bg-teal-50"
            >
              <SpeakerIcon className="w-4 h-4" />
              {c.speak_reminders}
            </button>
          </div>
          <div className="space-y-2">
            {dueRecords.map((r) => {
              const dueText = formatDueBadge(r, today, lang);
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onOpenRecord(r.id)}
                  className="w-full text-left rounded-xl bg-warnbg/60 hover:bg-warnbg border border-amber-400 px-4 py-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[18px] text-ink truncate">
                      {r.patient_name ?? '—'} · {visitTypeShort(r.visit_type, lang)} {stageLabel(r)}
                    </div>
                    <div className="text-[14px] text-warntext">
                      {lang === 'hi' ? 'तय तारीख़:' : 'Due:'} {formatShortDate(r.next_visit_date, lang)}
                    </div>
                  </div>
                  {dueText && <StatusBadge tone="danger">{dueText}</StatusBadge>}
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
