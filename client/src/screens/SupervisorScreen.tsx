// S9: Supervisor (ANM) dashboard — overdue visits, danger cases, counts per ASHA (SRS FR-54).

import { useState } from 'react';
import type { Lang, PatientProfile, VisitRecord, VisitType } from '../core/types';
import { COPY, formatDangerTags, formatShortDate, visitTypeLabel, visitTypeShort } from '../app/i18n';
import { computeDashboard, overdueDays } from '../core/schedule';
import { BigButton, StatusBadge } from '../components/Common';
import { AlertIcon, DownloadIcon } from '../components/Icons';

export function SupervisorScreen({
  lang,
  today,
  records,
  patients,
  onOpenRecord,
  onExportCsv,
  onAddPatient,
  onUpdatePatient,
}: {
  lang: Lang;
  today: string;
  records: VisitRecord[];
  patients: PatientProfile[];
  onOpenRecord: (id: string) => void;
  onExportCsv: (all: VisitRecord[]) => void;
  onAddPatient: (p: Omit<PatientProfile, 'id' | 'created_at'>) => void;
  onUpdatePatient: (id: string, patch: Partial<PatientProfile>) => void;
}) {
  const c = COPY[lang];
  const dash = computeDashboard(records, today);
  const maxWorker = Math.max(1, ...dash.byWorker.map((w) => w.count));

  const [showAdd, setShowAdd] = useState(false);
  const [pName, setPName] = useState('');
  const [pHusband, setPHusband] = useState('');
  const [pHamlet, setPHamlet] = useState('');
  const [pRch, setPRch] = useState('');
  const [pProg, setPProg] = useState<VisitType>('ANC');

  const submitNewPatient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    onAddPatient({
      name: pName.trim(),
      husband_or_guardian: pHusband.trim() || '—',
      hamlet: pHamlet.trim() || '—',
      rch_id: pRch.trim() || null,
      active_program: pProg,
      worker_id: 'कमला (Kamla)',
      status: 'active',
      verification_status: 'verified',
    });
    setPName('');
    setPHusband('');
    setPHamlet('');
    setPRch('');
    setShowAdd(false);
  };

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[24px] font-bold">{c.supervisor_title}</h2>
          <StatusBadge tone="warn">{c.demo_data_badge}</StatusBadge>
        </div>
        <button
          type="button"
          onClick={() => onExportCsv(records)}
          className="min-h-[44px] px-3 rounded-xl bg-primary text-white font-bold text-[14px] inline-flex items-center gap-1.5"
        >
          <DownloadIcon className="w-4 h-4" /> {c.export_csv}
        </button>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-3 gap-3">
        <StatCard value={dash.totalVisits} label={c.stat_visits} tone="neutral" />
        <StatCard value={dash.overdueVisits.length} label={c.stat_overdue} tone="warn" />
        <StatCard value={dash.dangerVisits.length} label={c.stat_danger} tone="danger" />
      </div>

      {/* Visits by ASHA */}
      <section className="rounded-2xl bg-white border border-line p-4 space-y-3">
        <h3 className="text-[19px] font-bold">{c.by_worker}</h3>
        <div className="space-y-2.5">
          {dash.byWorker.map((w) => (
            <div key={w.worker_id} className="space-y-1">
              <div className="flex justify-between text-[16px] font-semibold">
                <span>{w.worker_id}</span>
                <span className="font-bold">{w.count}</span>
              </div>
              <div className="h-3.5 w-full rounded-full bg-surface overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${Math.round((w.count / maxWorker) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Danger cases */}
      <section className="rounded-2xl bg-white border-2 border-red-300 p-4 space-y-2.5">
        <h3 className="text-[19px] font-bold text-dangertext flex items-center gap-2">
          <AlertIcon className="w-5 h-5" /> {c.danger_cases} ({dash.dangerVisits.length})
        </h3>
        {dash.dangerVisits.length === 0 ? (
          <p className="text-muted text-[15px]">{c.none_found}</p>
        ) : (
          <div className="space-y-2">
            {dash.dangerVisits.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onOpenRecord(r.id)}
                className="w-full text-left rounded-xl bg-dangerbg/70 hover:bg-dangerbg border border-red-300 p-3 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="font-bold text-[18px] text-dangertext">
                    {r.patient_name ?? '—'} · {visitTypeShort(r.visit_type, lang)}
                  </div>
                  <div className="text-[14px] text-dangertext">
                    {formatDangerTags(r.danger_flags, lang).join(', ')}
                    {r.bp_systolic != null && r.bp_diastolic != null ? ` · BP ${r.bp_systolic}/${r.bp_diastolic}` : ''}
                    {r.temperature_c != null ? ` · ${r.temperature_c}°C` : ''}
                  </div>
                </div>
                <span className="text-[13px] font-bold text-dangertext shrink-0">{r.worker_id}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* HBNC / HBYC Incentive progress tracker (NHM 6 HBNC / 5 HBYC visits) */}
      <section className="rounded-2xl bg-white border border-line p-4 space-y-3">
        <div>
          <h3 className="text-[19px] font-bold">{c.incentive_title}</h3>
          <p className="text-[13px] text-muted">{c.incentive_note}</p>
        </div>
        {dash.incentives.length === 0 ? (
          <p className="text-muted text-[15px]">{c.none_found}</p>
        ) : (
          <div className="space-y-2.5">
            {dash.incentives.map((item) => {
              const pct = Math.round((item.completed / item.total) * 100);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onOpenRecord(item.latest_record_id)}
                  className="w-full text-left rounded-xl bg-surface hover:bg-teal-50 border border-line p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[16px]">
                    <span className="font-bold">
                      {item.patient_name} · {item.visit_type} ({lang === 'hi' ? item.latest_step_hi : item.latest_step_en})
                    </span>
                    <StatusBadge tone={item.completed >= item.total ? 'success' : 'neutral'}>
                      {item.completed} / {item.total}
                    </StatusBadge>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-white border border-line overflow-hidden">
                    <div
                      className={`h-full rounded-full ${item.completed >= item.total ? 'bg-success' : 'bg-primary'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[13px] text-muted">{item.worker_id}</div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* ANM Village Roster Manager (Local Admin: Add / Verify / Close beneficiaries) */}
      <section className="rounded-2xl bg-white border border-line p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[19px] font-bold">
              {lang === 'en' ? 'ANM Beneficiary Roster (Admin)' : 'ANM मरीज़ रजिस्टर (रोस्टर प्रबंधन)'} ({patients.length})
            </h3>
            <p className="text-[13px] text-muted">
              {lang === 'en'
                ? 'ANMs add/verify pregnant women & newborns; ASHAs can also voice-add new mothers (pending ANM verify).'
                : 'ANM गर्भवती महिलाओं व नवजात को जोड़/सत्यापित कर सकती हैं; आशा आवाज़ से नए नाम जोड़ सकती हैं।'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="min-h-[44px] px-3.5 rounded-xl bg-primary text-white font-bold text-[14px]"
          >
            {showAdd ? '✕' : lang === 'en' ? '+ Add Beneficiary' : '+ नया मरीज़ जोड़ें'}
          </button>
        </div>

        {showAdd && (
          <form onSubmit={submitNewPatient} className="rounded-xl bg-surface border border-line p-3.5 space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <input
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                required
                placeholder={lang === 'en' ? 'Beneficiary name *' : 'मरीज़ का नाम *'}
                className="min-h-[46px] px-3 rounded-xl bg-white border border-line text-[15px]"
              />
              <input
                value={pHusband}
                onChange={(e) => setPHusband(e.target.value)}
                placeholder={lang === 'en' ? 'Husband / Guardian' : 'पति / अभिभावक'}
                className="min-h-[46px] px-3 rounded-xl bg-white border border-line text-[15px]"
              />
              <input
                value={pHamlet}
                onChange={(e) => setPHamlet(e.target.value)}
                placeholder={lang === 'en' ? 'Hamlet / Mohalla' : 'टोला / मोहल्ला'}
                className="min-h-[46px] px-3 rounded-xl bg-white border border-line text-[15px]"
              />
              <input
                value={pRch}
                onChange={(e) => setPRch(e.target.value)}
                placeholder="RCH ID (demo)"
                className="min-h-[46px] px-3 rounded-xl bg-white border border-line text-[15px]"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['ANC', 'HBNC', 'HBYC', 'OTHER'] as VisitType[]).map((vt) => (
                <button
                  key={vt}
                  type="button"
                  onClick={() => setPProg(vt)}
                  className={`min-h-[40px] px-3 rounded-xl border text-[13px] font-bold ${
                    pProg === vt ? 'bg-primary text-white border-primary' : 'bg-white text-ink border-line'
                  }`}
                >
                  {visitTypeLabel(vt, lang)}
                </button>
              ))}
            </div>
            <BigButton type="submit" className="w-full">
              {c.save}
            </BigButton>
          </form>
        )}

        <div className="space-y-2 max-h-72 overflow-y-auto">
          {patients.map((p) => (
            <div
              key={p.id}
              className="rounded-xl bg-surface border border-line px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
            >
              <div>
                <div className="font-bold text-[16px] flex flex-wrap items-center gap-1.5">
                  <span>{p.name}</span>
                  <span className="text-muted font-normal text-[14px]">({p.husband_or_guardian})</span>
                  <StatusBadge tone={p.status === 'active' ? 'neutral' : 'warn'}>{p.active_program}</StatusBadge>
                  {p.verification_status === 'pending_anm' && (
                    <StatusBadge tone="warn">{lang === 'en' ? 'Pending ANM' : 'सत्यापन बाकी'}</StatusBadge>
                  )}
                </div>
                <div className="text-[13px] text-muted">
                  {p.hamlet} · {p.rch_id ?? 'No RCH ID'} · {p.worker_id}
                </div>
              </div>
              <div className="flex gap-1.5">
                {p.verification_status === 'pending_anm' && (
                  <button
                    type="button"
                    onClick={() => onUpdatePatient(p.id, { verification_status: 'verified' })}
                    className="min-h-[38px] px-2.5 rounded-lg bg-success text-white font-bold text-[13px]"
                  >
                    ✓ {lang === 'en' ? 'Verify' : 'सत्यापित'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onUpdatePatient(p.id, { status: p.status === 'active' ? 'closed' : 'active' })}
                  className="min-h-[38px] px-2.5 rounded-lg bg-white border border-line font-bold text-[13px] text-muted"
                >
                  {p.status === 'active' ? (lang === 'en' ? 'Close' : 'बंद करें') : lang === 'en' ? 'Re-open' : 'फिर खोलें'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Overdue visits */}
      <section className="rounded-2xl bg-white border border-line p-4 space-y-2.5">
        <h3 className="text-[19px] font-bold">{c.overdue_visits} ({dash.overdueVisits.length})</h3>
        {dash.overdueVisits.length === 0 ? (
          <p className="text-muted text-[15px]">{c.none_found}</p>
        ) : (
          <div className="space-y-2">
            {dash.overdueVisits.map((r) => {
              const days = overdueDays(r, today) ?? 0;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onOpenRecord(r.id)}
                  className="w-full text-left rounded-xl bg-warnbg/60 hover:bg-warnbg border border-amber-300 p-3 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-[18px]">
                      {r.patient_name ?? '—'} ({visitTypeShort(r.visit_type, lang)}
                      {r.hbnc_day != null ? `, ${lang === 'hi' ? `दिन ${r.hbnc_day}` : `Day ${r.hbnc_day}`}` : ''}
                      {r.pregnancy_month != null ? `, ${lang === 'hi' ? `माह ${r.pregnancy_month}` : `Mo ${r.pregnancy_month}`}` : ''}
                      {r.child_age_months != null ? `, ${lang === 'hi' ? `${r.child_age_months} माह` : `${r.child_age_months}m`}` : ''})
                    </div>
                    <div className="text-[14px] text-warntext">
                      {r.worker_id} · {formatShortDate(r.next_visit_date, lang)}
                    </div>
                  </div>
                  <StatusBadge tone="danger">
                    {lang === 'hi' ? `${days} दिन देर` : `${days}d late`}
                  </StatusBadge>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function StatCard({ value, label, tone }: { value: number; label: string; tone: 'neutral' | 'warn' | 'danger' }) {
  const cls =
    tone === 'danger'
      ? 'bg-dangerbg text-dangertext border-red-300'
      : tone === 'warn'
        ? 'bg-warnbg text-warntext border-amber-300'
        : 'bg-surface text-ink border-line';
  return (
    <div className={`rounded-2xl border-2 p-4 text-center ${cls}`}>
      <div className="text-[30px] font-extrabold leading-tight">{value}</div>
      <div className="text-[15px] font-bold mt-0.5">{label}</div>
    </div>
  );
}
