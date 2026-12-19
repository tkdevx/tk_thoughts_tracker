import { SOURCES, kindById, statusById, urgencyById, sourceById } from './useThoughts.js';

function cell(value) {
  if (value == null) return '';
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * One row per thought, with flat columns that are easy to chart or pivot
 * (Excel, Google Sheets, pandas). Reason counts per source make it easy to
 * see what drives your thoughts; the history column keeps every check-in.
 */
export function thoughtsToCsv(thoughts) {
  const header = [
    'id',
    'title',
    'description',
    'status',
    'type',
    'urgency',
    'strength_current',
    'strength_initial',
    'strength_change',
    'checkins',
    ...SOURCES.map((s) => `reasons_${s.id}`),
    'reasons_total',
    'main_driver',
    'reasons',
    'strength_history',
    'created_at',
    'updated_at',
    'last_strength_at',
    'days_open',
  ];

  const rows = thoughts.map((t) => {
    const h = t.strengthHistory;
    const first = h[0]?.value ?? null;
    const counts = Object.fromEntries(SOURCES.map((s) => [s.id, 0]));
    t.reasons.forEach((r) => counts[r.source]++);
    const top = Math.max(0, ...Object.values(counts));
    const drivers = top ? SOURCES.filter((s) => counts[s.id] === top).map((s) => s.label) : [];
    const days = Math.floor((Date.now() - new Date(t.createdAt).getTime()) / 86400000);

    return [
      t.id,
      t.title,
      t.description,
      statusById[t.status]?.label,
      kindById[t.kind]?.label ?? '',
      urgencyById[t.urgency]?.label ?? '',
      t.strength ?? '',
      first ?? '',
      t.strength != null && first != null ? t.strength - first : '',
      Math.max(0, h.length - 1),
      ...SOURCES.map((s) => counts[s.id]),
      t.reasons.length,
      drivers.join(' / '),
      t.reasons.map((r) => `${sourceById[r.source].label}: ${r.text}`).join(' | '),
      h.map((x) => `${x.value}@${x.at}`).join('; '),
      t.createdAt,
      t.updatedAt,
      h.length ? h[h.length - 1].at : '',
      days,
    ];
  });

  return [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}

export function downloadCsv(thoughts) {
  // BOM so Excel reads UTF-8 (e.g. Tamil text) correctly.
  const blob = new Blob(['\ufeff' + thoughtsToCsv(thoughts)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `thoughts-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
