// S7 & S8: Records list, record detail (with edit/delete), Register table view,
// App-form view, CSV export and print (SRS FR-42, FR-52, FR-53).

import { useEffect, useState } from 'react';
import type { Lang, PatientProfile, VisitRecord } from '../core/types';
import { getPatientHistory } from '../core/patients';
import {
  ALL_MEDICINES,
  COPY,
  FIELD_LABELS,
  formatDangerTags,
  formatMedicines,
  formatShortDate,
  medicineLabel,
  visitTypeLabel,
  visitTypeShort,
} from '../app/i18n';
import { formatDueBadge, isCreatedToday, isDueToday, isOverdue, nextDue, recordIncentiveProgress } from '../core/schedule';
import { prepareTokens } from '../core/parser/extract';
import { canonicalText } from '../core/parser/normalise';
import { validateRanges } from '../core/rules/ranges';
import { evaluateDanger } from '../core/rules/danger';
import { BigButton, DangerBanner, StatusBadge } from '../components/Common';
import { AlertIcon, BackIcon, DownloadIcon, PrintIcon, TrashIcon } from '../components/Icons';

type Filter = 'all' | 'today' | 'due' | 'danger';
type ViewMode = 'list' | 'patients' | 'register' | 'form';

export function RecordsScreen({
  lang,
  today,
  records,
  patients,
  selectedId,
  initialView = 'list',
  isOnline,
  onSelect,
  onDelete,
  onUpdate,
  onExportCsv,
  onExportRchCsv,
  onExportEkavachJson,
  onExportEncryptedBundle,
  onSyncPending,
}: {
  lang: Lang;
  today: string;
  records: VisitRecord[];
  patients: PatientProfile[];
  selectedId: string | null;
  initialView?: ViewMode;
  isOnline: boolean;
  onSelect: (id: string | null) => void;
  onDelete: (id: string) => void;
  onUpdate: (id: string, patch: Partial<VisitRecord>) => void;
  onExportCsv: (subset: VisitRecord[]) => void;
  onExportRchCsv: (subset: VisitRecord[]) => void;
  onExportEkavachJson: (subset: VisitRecord[]) => void;
  onExportEncryptedBundle: () => Promise<void>;
  onSyncPending: () => void;
}) {
  const c = COPY[lang];
  const [filter, setFilter] = useState<Filter>('all');
  const [view, setView] = useState<ViewMode>(initialView);
  const [encToast, setEncToast] = useState(false);
  useEffect(() => {
    setView(initialView);
  }, [initialView, selectedId]);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBpSys, setEditBpSys] = useState('');
  const [editBpDia, setEditBpDia] = useState('');
  const [editWeight, setEditWeight] = useState('');
  const [editTemp, setEditTemp] = useState('');
  const [editMeds, setEditMeds] = useState<string[]>([]);
  const [editNext, setEditNext] = useState('');
  const [editAdvice, setEditAdvice] = useState('');
  const pendingCount = records.filter((r) => r.sync_status === 'pending').length;

  const filtered = records.filter((r) => {
    if (filter === 'today') return isCreatedToday(r, today);
    if (filter === 'due') return isOverdue(r, today) || isDueToday(r, today);
    if (filter === 'danger') return r.danger_flags.length > 0;
    return true;
  });

  const selected = selectedId ? records.find((r) => r.id === selectedId) ?? null : null;

  const stageText = (r: VisitRecord): string => {
    if (r.pregnancy_month != null) return lang === 'hi' ? `${r.pregnancy_month}वाँ माह` : `Mo ${r.pregnancy_month}`;
    if (r.hbnc_day != null) return lang === 'hi' ? `दिन ${r.hbnc_day}` : `Day ${r.hbnc_day}`;
    if (r.child_age_months != null) return lang === 'hi' ? `${r.child_age_months} माह` : `${r.child_age_months}m`;
    return '—';
  };

  // Single-record detail / App-form view
  if (selected) {
    const step =
      selected.visit_type === 'HBNC'
        ? nextDue('HBNC', selected.hbnc_day, selected.created_at.slice(0, 10))
        : selected.visit_type === 'HBYC'
          ? nextDue('HBYC', selected.child_age_months, selected.created_at.slice(0, 10))
          : null;

    const incentive = recordIncentiveProgress(selected);

    const startEdit = () => {
      setEditName(selected.patient_name ?? '');
      setEditBpSys(selected.bp_systolic != null ? String(selected.bp_systolic) : '');
      setEditBpDia(selected.bp_diastolic != null ? String(selected.bp_diastolic) : '');
      setEditWeight(selected.weight_kg != null ? String(selected.weight_kg) : '');
      setEditTemp(selected.temperature_c != null ? String(selected.temperature_c) : '');
      setEditMeds([...selected.medicines_given]);
      setEditNext(selected.next_visit_date ?? '');
      setEditAdvice(selected.advice ?? '');
      setEditing(true);
    };

    const saveEdits = () => {
      const candidate = {
        ...selected,
        patient_name: editName.trim() || null,
        bp_systolic: editBpSys.trim() ? Number(editBpSys) : null,
        bp_diastolic: editBpDia.trim() ? Number(editBpDia) : null,
        weight_kg: editWeight.trim() ? Number(editWeight) : null,
        temperature_c: editTemp.trim() ? Number(editTemp) : null,
        medicines_given: editMeds,
        next_visit_date: editNext || null,
        advice: editAdvice.trim() || null,
      };
      const { fields: validated } = validateRanges(candidate);
      const danger = evaluateDanger(validated, canonicalText(prepareTokens(selected.transcript || '')));
      onUpdate(selected.id, {
        ...validated,
        danger_flags: danger.flags,
      });
      setEditing(false);
    };

    return (
      <div className="space-y-4 pb-8">
        <div className="no-print flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setEditing(false);
              onSelect(null);
            }}
            className="min-h-[48px] px-3 rounded-xl text-primary font-bold inline-flex items-center gap-1"
          >
            <BackIcon className="w-5 h-5" /> {c.back}
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setView(view === 'form' ? 'list' : 'form')}
              className="min-h-[44px] px-3 rounded-xl bg-surface border border-line font-bold text-[14px] text-primary"
            >
              {view === 'form' ? c.view_list : c.view_form}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] px-3 rounded-xl bg-surface border border-line font-bold text-[14px] inline-flex items-center gap-1"
            >
              <PrintIcon className="w-4 h-4" /> {c.print_btn}
            </button>
          </div>
        </div>

        <DangerBanner flags={selected.danger_flags} lang={lang} />

        {view === 'form' ? (
          /* S8b: Generic App-form view (printable) */
          <div className="rounded-2xl bg-white border-2 border-ink p-5 space-y-4">
            <div className="border-b-2 border-ink pb-2 flex items-center justify-between">
              <h2 className="text-[20px] font-bold">
                {c.view_form} · {visitTypeShort(selected.visit_type, lang)}
              </h2>
              <span className="text-[13px] font-semibold">{selected.created_at.slice(0, 10)}</span>
            </div>
            <p className="text-[13px] bg-warnbg text-warntext px-3 py-1.5 rounded border border-amber-400">
              {c.example_layout_note}
            </p>
            <div className="grid grid-cols-2 gap-3 text-[16px]">
              <FormBox label={FIELD_LABELS[lang].patient_name} value={selected.patient_name ?? '—'} />
              <FormBox label={FIELD_LABELS[lang].visit_type} value={visitTypeLabel(selected.visit_type, lang)} />
              <FormBox label={lang === 'hi' ? 'महीना / दिन / उम्र' : 'Month / Day / Age'} value={stageText(selected)} />
              <FormBox
                label="BP"
                value={selected.bp_systolic != null && selected.bp_diastolic != null ? `${selected.bp_systolic}/${selected.bp_diastolic}` : '—'}
              />
              <FormBox label={FIELD_LABELS[lang].temperature_c} value={selected.temperature_c != null ? `${selected.temperature_c} °C` : '—'} />
              <FormBox label={FIELD_LABELS[lang].weight_kg} value={selected.weight_kg != null ? `${selected.weight_kg} kg` : '—'} />
              <FormBox label={FIELD_LABELS[lang].medicines_given} value={formatMedicines(selected.medicines_given, lang)} wide />
              <FormBox label={FIELD_LABELS[lang].advice} value={selected.advice ?? '—'} wide />
              <FormBox label={FIELD_LABELS[lang].next_visit_date} value={formatShortDate(selected.next_visit_date, lang)} />
              <FormBox label={lang === 'hi' ? 'ख़तरे के संकेत' : 'Danger flags'} value={selected.danger_flags.length ? formatDangerTags(selected.danger_flags, lang).join(', ') : '—'} />
            </div>
          </div>
        ) : (
          /* Standard record detail */
          <div className="rounded-2xl bg-white border border-line p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[24px] font-bold">{selected.patient_name ?? '—'}</h2>
                <p className="text-[15px] text-muted">
                  {visitTypeLabel(selected.visit_type, lang)} · {stageText(selected)} · {selected.worker_id}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <StatusBadge tone={selected.sync_status === 'pending' ? 'warn' : 'success'}>
                  {selected.sync_status === 'pending' ? c.sync_pending : c.synced_sim}
                </StatusBadge>
                {incentive && (
                  <StatusBadge tone={incentive.completed >= incentive.total ? 'success' : 'neutral'}>
                    {selected.visit_type} {incentive.completed}/{incentive.total}
                  </StatusBadge>
                )}
              </div>
            </div>

            {editing ? (
              <div className="space-y-3 pt-2 border-t border-line">
                <div>
                  <label className="text-[14px] font-bold text-muted">{FIELD_LABELS[lang].patient_name}</label>
                  <input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full min-h-[48px] px-3 rounded-xl border border-line text-[18px]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[14px] font-bold text-muted">BP (Sys)</label>
                    <input
                      type="number"
                      value={editBpSys}
                      onChange={(e) => setEditBpSys(e.target.value)}
                      placeholder="120"
                      className="w-full min-h-[48px] px-3 rounded-xl border border-line text-[18px]"
                    />
                  </div>
                  <div>
                    <label className="text-[14px] font-bold text-muted">BP (Dia)</label>
                    <input
                      type="number"
                      value={editBpDia}
                      onChange={(e) => setEditBpDia(e.target.value)}
                      placeholder="80"
                      className="w-full min-h-[48px] px-3 rounded-xl border border-line text-[18px]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[14px] font-bold text-muted">{FIELD_LABELS[lang].weight_kg} (kg)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={editWeight}
                      onChange={(e) => setEditWeight(e.target.value)}
                      className="w-full min-h-[48px] px-3 rounded-xl border border-line text-[18px]"
                    />
                  </div>
                  <div>
                    <label className="text-[14px] font-bold text-muted">{FIELD_LABELS[lang].temperature_c} (°C)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={editTemp}
                      onChange={(e) => setEditTemp(e.target.value)}
                      className="w-full min-h-[48px] px-3 rounded-xl border border-line text-[18px]"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[14px] font-bold text-muted block mb-1.5">{FIELD_LABELS[lang].medicines_given}</label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_MEDICINES.map((med) => {
                      const active = editMeds.includes(med);
                      return (
                        <button
                          key={med}
                          type="button"
                          onClick={() =>
                            setEditMeds((prev) => (prev.includes(med) ? prev.filter((x) => x !== med) : [...prev, med]))
                          }
                          className={`min-h-[42px] px-3 py-1 rounded-xl border text-[14px] font-bold ${
                            active ? 'bg-primary text-white border-primary' : 'bg-surface text-ink border-line'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {medicineLabel(med, lang)}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label className="text-[14px] font-bold text-muted">{FIELD_LABELS[lang].next_visit_date}</label>
                  <input
                    type="date"
                    value={editNext}
                    onChange={(e) => setEditNext(e.target.value)}
                    className="w-full min-h-[48px] px-3 rounded-xl border border-line text-[18px]"
                  />
                </div>
                <div>
                  <label className="text-[14px] font-bold text-muted">{FIELD_LABELS[lang].advice}</label>
                  <input
                    value={editAdvice}
                    onChange={(e) => setEditAdvice(e.target.value)}
                    className="w-full min-h-[48px] px-3 rounded-xl border border-line text-[18px]"
                  />
                </div>
                <div className="flex gap-2">
                  <BigButton className="flex-1" onClick={saveEdits}>
                    {c.save}
                  </BigButton>
                  <BigButton variant="ghost" onClick={() => setEditing(false)}>
                    {c.cancel}
                  </BigButton>
                </div>
              </div>
            ) : (
              <dl className="grid grid-cols-2 gap-3 pt-2 border-t border-line text-[16px]">
                <DetailPair
                  label="BP"
                  value={selected.bp_systolic != null && selected.bp_diastolic != null ? `${selected.bp_systolic} / ${selected.bp_diastolic}` : '—'}
                />
                <DetailPair label={FIELD_LABELS[lang].next_visit_date} value={formatShortDate(selected.next_visit_date, lang)} />
                <DetailPair label={FIELD_LABELS[lang].weight_kg} value={selected.weight_kg != null ? `${selected.weight_kg} kg` : '—'} />
                <DetailPair label={FIELD_LABELS[lang].temperature_c} value={selected.temperature_c != null ? `${selected.temperature_c} °C` : '—'} />
                <DetailPair label={FIELD_LABELS[lang].medicines_given} value={formatMedicines(selected.medicines_given, lang)} />
                <DetailPair label={FIELD_LABELS[lang].advice} value={selected.advice ?? '—'} />
                {step && (
                  <DetailPair
                    label={c.next_scheduled}
                    value={`${lang === 'hi' ? step.label_hi : step.label_en}${step.suggested_date ? ` (${formatShortDate(step.suggested_date, lang)})` : ''}`}
                  />
                )}
              </dl>
            )}

            <div className="pt-3 border-t border-line">
              <div className="text-[13px] font-bold text-muted">{c.original_transcript}</div>
              <p className="text-[15px] text-ink mt-0.5">“{selected.transcript}”</p>
            </div>
          </div>
        )}

        <div className="no-print grid grid-cols-2 gap-2">
          <BigButton variant="secondary" onClick={startEdit}>
            {c.edit_btn}
          </BigButton>
          <BigButton
            variant="danger"
            onClick={() => {
              if (window.confirm(c.confirm_delete)) {
                onDelete(selected.id);
                onSelect(null);
              }
            }}
          >
            <TrashIcon className="w-5 h-5" /> {c.delete_btn}
          </BigButton>
        </div>

        <p className="no-print text-[13px] text-muted">{c.sync_sim_note}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-8">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[24px] font-bold">{c.records_title}</h2>
        <div className="flex flex-wrap gap-2">
          {pendingCount > 0 && (
            <button
              type="button"
              disabled={!isOnline}
              onClick={onSyncPending}
              className="min-h-[44px] px-3 rounded-xl bg-warnbg text-warntext border border-amber-400 font-bold text-[14px] disabled:opacity-50"
            >
              {c.sync_now_btn} ({pendingCount})
            </button>
          )}
          <button
            type="button"
            onClick={() => onExportCsv(filtered)}
            className="min-h-[44px] px-3 rounded-xl bg-primary text-white font-bold text-[14px] inline-flex items-center gap-1.5"
          >
            <DownloadIcon className="w-4 h-4" /> {c.export_csv}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] px-3 rounded-xl bg-surface border border-line font-bold text-[14px] inline-flex items-center gap-1.5"
          >
            <PrintIcon className="w-4 h-4" /> {c.print_btn}
          </button>
        </div>
      </div>

      {/* State RCH / ANMOL / e-Kavach & AES-256-GCM Encrypted Sync Bar */}
      <div className="no-print rounded-2xl bg-surface border border-line p-3 space-y-2">
        <div className="text-[12px] font-bold text-muted uppercase">
          {lang === 'en'
            ? 'State Exports [VERIFY] & Encrypted Sync Bundle'
            : 'राज्य पोर्टल एक्सपोर्ट [VERIFY] व एन्क्रिप्टेड सिंक'}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onExportRchCsv(filtered)}
            className="min-h-[42px] px-3 rounded-xl bg-white border border-line hover:bg-teal-50 font-bold text-[13px] text-primary"
          >
            RCH / ANMOL CSV
          </button>
          <button
            type="button"
            onClick={() => onExportEkavachJson(filtered)}
            className="min-h-[42px] px-3 rounded-xl bg-white border border-line hover:bg-teal-50 font-bold text-[13px] text-primary"
          >
            e-Kavach JSON
          </button>
          <button
            type="button"
            onClick={async () => {
              await onExportEncryptedBundle();
              setEncToast(true);
              setTimeout(() => setEncToast(false), 3000);
            }}
            className="min-h-[42px] px-3 rounded-xl bg-teal-900 text-white font-bold text-[13px]"
          >
            🔒 AES-256-GCM Sync
          </button>
        </div>
        {encToast && (
          <div className="text-[13px] font-bold text-success">
            ✓ {lang === 'en' ? 'Encrypted AES-256-GCM (PBKDF2-SHA256) sync bundle downloaded.' : 'AES-256-GCM एन्क्रिप्टेड सिंक फ़ाइल डाउनलोड हो गई।'}
          </div>
        )}
      </div>

      {/* Filters + view switcher */}
      <div className="no-print flex flex-wrap gap-2">
        {(['all', 'today', 'due', 'danger'] as Filter[]).map((fl) => (
          <button
            key={fl}
            type="button"
            onClick={() => setFilter(fl)}
            className={`min-h-[44px] px-3.5 rounded-full text-[15px] font-bold border ${
              filter === fl ? 'bg-primary text-white border-primary' : 'bg-white text-ink border-line'
            }`}
          >
            {fl === 'all' ? c.filter_all : fl === 'today' ? c.filter_today : fl === 'due' ? c.filter_due : c.filter_danger}
          </button>
        ))}
        <div className="ml-auto flex rounded-xl border border-line overflow-hidden">
          <button
            type="button"
            onClick={() => setView('list')}
            className={`min-h-[44px] px-3 text-[13px] font-bold ${view === 'list' ? 'bg-primary text-white' : 'bg-white text-ink'}`}
          >
            {c.view_list}
          </button>
          <button
            type="button"
            onClick={() => setView('patients')}
            className={`min-h-[44px] px-3 text-[13px] font-bold border-x border-line ${view === 'patients' ? 'bg-primary text-white' : 'bg-white text-ink'}`}
          >
            {lang === 'en' ? 'Patients' : lang === 'bn' ? 'রোগী' : 'मरीज़'}
          </button>
          <button
            type="button"
            onClick={() => setView('register')}
            className={`min-h-[44px] px-3 text-[13px] font-bold ${view === 'register' ? 'bg-primary text-white' : 'bg-white text-ink'}`}
          >
            {c.view_register}
          </button>
        </div>
      </div>

      {view === 'patients' ? (
        /* Longitudinal Patient Cards (MCP Timeline + BP Trend) */
        <div className="space-y-3">
          {patients.map((p) => {
            const { visits, latestBpTrend } = getPatientHistory(p, records);
            return (
              <div key={p.id} className="rounded-2xl bg-white border-2 border-line p-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-[19px] text-ink">
                      {p.name}{' '}
                      <span className="text-[15px] font-normal text-muted">({p.husband_or_guardian})</span>
                    </div>
                    <div className="text-[13px] text-muted">
                      {p.hamlet} · {p.rch_id ?? 'No RCH ID'} · {p.worker_id}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <StatusBadge tone="neutral">{p.active_program}</StatusBadge>
                    <StatusBadge tone={p.verification_status === 'verified' ? 'success' : 'warn'}>
                      {p.verification_status === 'verified' ? '✓ ANM' : 'Pending ANM'}
                    </StatusBadge>
                  </div>
                </div>

                {latestBpTrend && (
                  <div
                    className={`rounded-xl px-3 py-1.5 text-[14px] font-bold border ${
                      latestBpTrend.direction === 'rising'
                        ? 'bg-dangerbg text-dangertext border-red-300'
                        : 'bg-surface text-ink border-line'
                    }`}
                  >
                    {lang === 'en' ? 'BP Trend' : 'BP बदलाव'}: {latestBpTrend.prevSys}/{latestBpTrend.prevDia} ({latestBpTrend.prevDate}) →{' '}
                    {visits[0]?.bp_systolic}/{visits[0]?.bp_diastolic}{' '}
                    {latestBpTrend.direction === 'rising' ? `(+${latestBpTrend.deltaSys} ↗)` : latestBpTrend.direction === 'falling' ? `(${latestBpTrend.deltaSys} ↘)` : '(→)'}
                  </div>
                )}

                {visits.length === 0 ? (
                  <p className="text-[14px] text-muted italic">
                    {lang === 'en' ? 'No visits recorded yet' : 'अभी कोई विज़िट दर्ज नहीं'}
                  </p>
                ) : (
                  <div className="space-y-1.5 pt-1 border-t border-line">
                    {visits.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => onSelect(v.id)}
                        className="w-full text-left rounded-xl bg-surface hover:bg-teal-50 px-3 py-2 flex items-center justify-between gap-2 text-[14px]"
                      >
                        <span className="font-semibold">
                          {v.created_at.slice(0, 10)} · {stageText(v)}
                          {v.bp_systolic != null && v.bp_diastolic != null ? ` · BP ${v.bp_systolic}/${v.bp_diastolic}` : ''}
                          {v.weight_kg != null ? ` · ${v.weight_kg}kg` : ''}
                        </span>
                        {v.danger_flags.length > 0 && <StatusBadge tone="danger">⚠</StatusBadge>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : view === 'register' ? (
        /* S8a: Printable Register table */
        <div className="space-y-2">
          <p className="text-[13px] bg-warnbg text-warntext px-3 py-1.5 rounded border border-amber-400">
            {c.example_layout_note}
          </p>
          <div className="overflow-x-auto rounded-xl border border-line bg-white">
            <table className="w-full text-left border-collapse text-[14px]">
              <thead className="bg-surface border-b border-line">
                <tr>
                  <th className="p-2.5 border-r border-line">#</th>
                  <th className="p-2.5 border-r border-line">{FIELD_LABELS[lang].patient_name}</th>
                  <th className="p-2.5 border-r border-line">{FIELD_LABELS[lang].visit_type}</th>
                  <th className="p-2.5 border-r border-line">{lang === 'hi' ? 'माह/दिन' : 'Stage'}</th>
                  <th className="p-2.5 border-r border-line">BP</th>
                  <th className="p-2.5 border-r border-line">{FIELD_LABELS[lang].medicines_given}</th>
                  <th className="p-2.5 border-r border-line">{FIELD_LABELS[lang].next_visit_date}</th>
                  <th className="p-2.5">{lang === 'hi' ? 'ख़तरा' : 'Danger'}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r, i) => (
                  <tr
                    key={r.id}
                    onClick={() => onSelect(r.id)}
                    className="border-b border-line hover:bg-surface cursor-pointer"
                  >
                    <td className="p-2.5 border-r border-line">{i + 1}</td>
                    <td className="p-2.5 border-r border-line font-bold">{r.patient_name ?? '—'}</td>
                    <td className="p-2.5 border-r border-line">{r.visit_type ?? '—'}</td>
                    <td className="p-2.5 border-r border-line">{stageText(r)}</td>
                    <td className="p-2.5 border-r border-line">
                      {r.bp_systolic != null && r.bp_diastolic != null ? `${r.bp_systolic}/${r.bp_diastolic}` : '—'}
                    </td>
                    <td className="p-2.5 border-r border-line">{formatMedicines(r.medicines_given, lang)}</td>
                    <td className="p-2.5 border-r border-line">{formatShortDate(r.next_visit_date, lang)}</td>
                    <td className="p-2.5 font-bold text-dangertext">
                      {r.danger_flags.length ? formatDangerTags(r.danger_flags, lang).join(', ') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* S7: Card list */
        <div className="space-y-2.5">
          {filtered.length === 0 ? (
            <div className="rounded-2xl bg-surface border border-line p-6 text-center text-muted">{c.none_found}</div>
          ) : (
            filtered.map((r) => {
              const dueBadge = formatDueBadge(r, today, lang);
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onSelect(r.id)}
                  className="w-full text-left rounded-2xl bg-white hover:bg-surface border-2 border-line p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[19px] truncate">
                      {r.patient_name ?? '—'} · {visitTypeShort(r.visit_type, lang)} · {stageText(r)}
                    </span>
                    {r.danger_flags.length > 0 && (
                      <StatusBadge tone="danger">
                        <AlertIcon className="w-3.5 h-3.5" /> {lang === 'hi' ? 'ख़तरा' : 'Danger'}
                      </StatusBadge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[14px] text-muted">
                    {r.bp_systolic != null && r.bp_diastolic != null && (
                      <span className="font-semibold text-ink">BP {r.bp_systolic}/{r.bp_diastolic}</span>
                    )}
                    {r.next_visit_date && (
                      <span>
                        {lang === 'hi' ? 'अगली:' : 'Next:'} {formatShortDate(r.next_visit_date, lang)}
                      </span>
                    )}
                    {dueBadge && <StatusBadge tone="danger">{dueBadge}</StatusBadge>}
                    {r.sync_status === 'pending' && <StatusBadge tone="warn">{c.sync_pending}</StatusBadge>}
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

function FormBox({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={`border border-line rounded-lg p-2.5 ${wide ? 'col-span-2' : ''}`}>
      <div className="text-[12px] font-bold text-muted">{label}</div>
      <div className="text-[17px] font-bold text-ink mt-0.5">{value}</div>
    </div>
  );
}

function DetailPair({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[13px] font-bold text-muted">{label}</dt>
      <dd className="text-[17px] font-bold text-ink">{value}</dd>
    </div>
  );
}
