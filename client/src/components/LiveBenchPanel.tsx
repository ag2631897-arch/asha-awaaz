// Interactive Live Human Audio & WER Benchmark Kit (Settings).
// Lets real volunteers speak reference visit notes into Chrome (or DPDP Server STT)
// with regional accents / background noise, measuring real WER %, field accuracy, and
// end-to-end time (< 30 s target), then exports results as JSON for your pitch deck.

import { useEffect, useRef, useState } from 'react';
import type { Lang } from '../core/types';
import { computeWer } from '../core/wer';
import { parseTranscript } from '../core/parser/extract';
import { langToBcp47, startSpeechAdapter, type SpeechProviderMode } from '../speech/adapter';
import type { RecognitionHandle } from '../speech/recognition';
import { todayISO } from '../db/repo';
import { BigButton, StatusBadge } from './Common';
import { DownloadIcon, MicIcon, StopIcon } from './Icons';

interface BenchPrompt {
  id: string;
  label: string;
  reference: string;
  expectedVisitType: string;
  expectedDanger: boolean;
}

const PROMPTS: BenchPrompt[] = [
  {
    id: 'H1',
    label: 'Hinglish ANC + High BP',
    reference: 'Sunita ben saatvaan mahina BP 150 by 95 iron ki goli di agli visit 15 tarikh',
    expectedVisitType: 'ANC',
    expectedDanger: true,
  },
  {
    id: 'H2',
    label: 'Hindi Numbers (Dedh Sau)',
    reference: 'कविता दीदी पांचवां महीना बीपी डेढ़ सौ बाय नब्बे कैल्शियम की गोली दी अगली विज़िट 20 तारीख',
    expectedVisitType: 'ANC',
    expectedDanger: true,
  },
  {
    id: 'H3',
    label: 'Newborn HBNC + Weight',
    reference: 'Rita ben navjaat bachcha din 7 vajan 3.1 kilo agli visit 7 din baad',
    expectedVisitType: 'HBNC',
    expectedDanger: false,
  },
  {
    id: 'H4',
    label: 'Marathi ANC',
    reference: 'सुनीता ताई सातवा महिना बीपी दीडशे बाय नव्वद आयर्नची गोळी दिली पुढची भेट 15 तारीख',
    expectedVisitType: 'ANC',
    expectedDanger: true,
  },
  {
    id: 'H5',
    label: 'Bengali HBNC',
    reference: 'রীতা দিদি নবজাতক শিশু দিন ৭ ওজন ৩.২ কেজি পরের ভিজিট আগামী সপ্তাহে',
    expectedVisitType: 'HBNC',
    expectedDanger: false,
  },
];

interface TrialRun {
  promptId: string;
  speaker: string;
  environment: string;
  reference: string;
  hypothesis: string;
  werPct: number;
  visitTypeMatch: boolean;
  dangerMatch: boolean;
  durationSec: number;
}

export function LiveBenchPanel({
  lang,
  speechMode,
  sttConfigured,
}: {
  lang: Lang;
  speechMode: SpeechProviderMode;
  sttConfigured: boolean;
}) {
  const [idx, setIdx] = useState(0);
  const [speaker, setSpeaker] = useState('Volunteer 1');
  const [envLabel, setEnvLabel] = useState('Room + fan noise');
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [interim, setInterim] = useState('');
  const [manualHyp, setManualHyp] = useState('');
  const [runs, setRuns] = useState<TrialRun[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const recRef = useRef<RecognitionHandle | null>(null);
  const t0Ref = useRef<number>(0);

  // Release microphone cleanly if user leaves Settings mid-trial
  useEffect(() => {
    return () => {
      recRef.current?.abort();
      recRef.current = null;
    };
  }, []);

  const prompt = PROMPTS[idx];

  const recordOutcome = (hypothesis: string, durationSec: number) => {
    const wer = computeWer(prompt.reference, hypothesis);
    const parsed = parseTranscript(hypothesis, todayISO());
    const visitTypeMatch = parsed.fields.visit_type === prompt.expectedVisitType;
    const dangerMatch = (parsed.danger_flags.length > 0) === prompt.expectedDanger;
    setRuns((prev) => [
      {
        promptId: prompt.id,
        speaker: speaker.trim() || 'Volunteer',
        environment: envLabel.trim() || 'Quiet',
        reference: prompt.reference,
        hypothesis,
        werPct: wer.werPct,
        visitTypeMatch,
        dangerMatch,
        durationSec: Math.round(durationSec * 10) / 10,
      },
      ...prev,
    ]);
    setInterim('');
    setManualHyp('');
    setErr(null);
  };

  const toggleMic = () => {
    if (transcribing) return;
    if (recording) {
      recRef.current?.stop();
      return;
    }
    setErr(null);
    setInterim('');
    setTranscribing(false);
    setRecording(true);
    t0Ref.current = performance.now();
    recRef.current = startSpeechAdapter({
      mode: speechMode,
      sttConfigured,
      bcp47: prompt.id === 'H4' ? 'mr-IN' : prompt.id === 'H5' ? 'bn-IN' : langToBcp47(lang),
      continuous: true,
      silenceMs: 8000,
      trailingSilenceMs: 2200,
      onActivity: (a) => {
        if (a === 'transcribing') setTranscribing(true);
      },
      onInterim: setInterim,
      onFinal: (text) => {
        setRecording(false);
        setTranscribing(false);
        recordOutcome(text, (performance.now() - t0Ref.current) / 1000);
      },
      onSilence: () => {
        setRecording(false);
        setTranscribing(false);
        setErr(lang === 'hi' ? 'कुछ सुनाई नहीं दिया' : 'No speech detected');
      },
      onError: (code) => {
        setRecording(false);
        setTranscribing(false);
        if (code === 'stt_busy') {
          setErr(
            lang === 'hi'
              ? 'सर्वर STT व्यस्त था — अब ब्राउज़र माइक चालू है, फिर दबाकर बोलिए'
              : 'Server STT was busy — switched to keyless Browser Mic. Tap again to speak.',
          );
          return;
        }
        if (code === 'mic_silent') {
          setErr(lang === 'hi' ? 'माइक से कोई आवाज़ नहीं आई — माइक म्यूट/गलत माइक चुना है?' : 'Mic picked up no sound — muted or wrong mic selected?');
          return;
        }
        if (code === 'mic_denied') {
          setErr(lang === 'hi' ? 'माइक की अनुमति दें (एड्रेस बार 🎤)' : 'Allow microphone access (🎤 in address bar)');
          return;
        }
        setErr(lang === 'hi' ? 'लाइव माइक के लिए Chrome/Edge या Server STT चुनें' : 'Open in Chrome/Edge or enable Server STT for live mic');
      },
    });
  };

  const avgWer = runs.length ? (runs.reduce((a, r) => a + r.werPct, 0) / runs.length).toFixed(1) : '—';
  const avgSec = runs.length ? (runs.reduce((a, r) => a + r.durationSec, 0) / runs.length).toFixed(1) : '—';
  const parsePass = runs.length
    ? `${runs.filter((r) => r.visitTypeMatch && r.dangerMatch).length}/${runs.length}`
    : '—';

  const exportJson = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            benchmark: 'ASHA_AWAAZ_HUMAN_AUDIO_TRIAL',
            date: todayISO(),
            summary: { trials: runs.length, avg_wer_pct: avgWer, avg_seconds: avgSec, parse_pass: parsePass },
            runs,
          },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `asha-awaaz-live-wer-benchmark-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <input
          value={speaker}
          onChange={(e) => setSpeaker(e.target.value)}
          placeholder="Speaker / accent"
          className="min-h-[44px] px-3 rounded-xl border border-line text-[14px]"
        />
        <input
          value={envLabel}
          onChange={(e) => setEnvLabel(e.target.value)}
          placeholder="Noise condition"
          className="min-h-[44px] px-3 rounded-xl border border-line text-[14px]"
        />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {PROMPTS.map((p, i) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setIdx(i)}
            className={`min-h-[40px] px-3 rounded-xl border text-[13px] font-bold ${
              idx === i ? 'bg-primary text-white border-primary' : 'bg-surface text-ink border-line'
            }`}
          >
            {p.id} · {p.label}
          </button>
        ))}
      </div>

      <div className="rounded-xl bg-surface border border-line p-3 space-y-1">
        <div className="text-[12px] font-bold text-muted uppercase">Reference script to speak aloud</div>
        <div className="text-[16px] font-bold text-ink">“{prompt.reference}”</div>
      </div>

      <BigButton
        variant={recording ? 'danger' : 'primary'}
        className="w-full"
        disabled={transcribing}
        onClick={toggleMic}
      >
        {recording ? <StopIcon className="w-5 h-5" /> : <MicIcon className="w-5 h-5" />}
        {transcribing ? '⏳ Transcribing & scoring…' : recording ? 'Stop & Score WER' : 'Speak Reference Aloud'}
      </BigButton>

      {interim && <div className="text-[14px] text-primary font-semibold">Live: “{interim}”</div>}
      {err && <div className="text-[14px] text-warntext bg-warnbg px-3 py-2 rounded-xl border border-amber-400">{err}</div>}

      {/* Also allow pasting raw STT output captured on another phone */}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!manualHyp.trim()) return;
          recordOutcome(manualHyp.trim(), 12.0);
        }}
      >
        <input
          value={manualHyp}
          onChange={(e) => setManualHyp(e.target.value)}
          placeholder="Or paste phone STT transcript to compute WER..."
          className="flex-1 min-h-[44px] px-3 rounded-xl border border-line text-[14px]"
        />
        <button type="submit" className="min-h-[44px] px-3 rounded-xl bg-surface border border-line font-bold text-[14px]">
          Score
        </button>
      </form>

      {runs.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-line">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[14px] font-bold">
            <span>Avg WER: {avgWer}% · Avg Time: {avgSec}s · Parsed: {parsePass}</span>
            <button
              type="button"
              onClick={exportJson}
              className="min-h-[38px] px-3 rounded-lg bg-primary text-white text-[13px] inline-flex items-center gap-1"
            >
              <DownloadIcon className="w-4 h-4" /> Export JSON
            </button>
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {runs.map((r, i) => (
              <div key={i} className="rounded-lg bg-surface border border-line p-2.5 text-[13px] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">
                    {r.promptId} · {r.speaker} ({r.environment})
                  </span>
                  <div className="flex gap-1">
                    <StatusBadge tone={r.werPct <= 15 ? 'success' : 'warn'}>WER {r.werPct}%</StatusBadge>
                    <StatusBadge tone={r.durationSec < 30 ? 'success' : 'warn'}>{r.durationSec}s</StatusBadge>
                  </div>
                </div>
                <div className="text-muted">Heard: “{r.hypothesis}”</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
