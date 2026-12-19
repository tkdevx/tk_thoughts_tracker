import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'thoughts-tracker:v1';

export const STATUSES = [
  { id: 'incoming', label: 'Incoming', short: 'Incoming' },
  { id: 'action', label: 'Action Taken', short: 'Action' },
  { id: 'pending', label: 'Pending', short: 'Pending' },
  { id: 'completed', label: 'Completed', short: 'Done' },
  // The thought faded away or was consciously dropped.
  { id: 'eliminated', label: 'Eliminated', short: 'Eliminated' },
];

/** What kind of thought it is. */
export const KINDS = [
  { id: 'need', label: 'Need', hint: 'I actually require this' },
  { id: 'want', label: 'Want', hint: 'Nice to have, not required' },
  { id: 'idea', label: 'Idea', hint: 'Something to explore' },
  { id: 'worry', label: 'Worry', hint: 'Something bothering me' },
];

/** When it actually matters. */
export const URGENCIES = [
  { id: 'now', label: 'Now' },
  { id: 'soon', label: 'Soon' },
  { id: 'someday', label: 'Someday' },
];

/** Where a reason behind a thought comes from. */
export const SOURCES = [
  { id: 'people', label: 'People', hint: 'Friends, family, others have it or said it' },
  { id: 'experience', label: 'Experience', hint: 'Something I did or felt' },
  { id: 'necessity', label: 'Necessity', hint: 'A real practical requirement' },
  { id: 'emotion', label: 'Emotion', hint: 'Mood, stress, excitement' },
  { id: 'media', label: 'Media / Ads', hint: 'Social media, ads, videos' },
];

const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
export const statusById = byId(STATUSES);
export const kindById = byId(KINDS);
export const urgencyById = byId(URGENCIES);
export const sourceById = byId(SOURCES);

export const DEFAULT_STRENGTH = 5;

export function makeId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const clampStrength = (v) => Math.min(10, Math.max(1, Math.round(Number(v)) || DEFAULT_STRENGTH));

/** Fill in fields added after v1 so older saved thoughts keep working. */
function normalize(t) {
  const history = Array.isArray(t.strengthHistory)
    ? t.strengthHistory.filter((h) => h && typeof h.at === 'string').map((h) => ({ value: clampStrength(h.value), at: h.at }))
    : [];
  const strength = t.strength == null ? null : clampStrength(t.strength);
  return {
    ...t,
    title: String(t.title ?? ''),
    description: String(t.description ?? ''),
    kind: kindById[t.kind] ? t.kind : null,
    urgency: urgencyById[t.urgency] ? t.urgency : null,
    strength,
    strengthHistory: history.length || strength == null ? history : [{ value: strength, at: t.createdAt }],
    reasons: Array.isArray(t.reasons)
      ? t.reasons
          .filter((r) => r && typeof r.text === 'string' && r.text.trim())
          .map((r) => ({ id: r.id || makeId(), text: r.text, source: sourceById[r.source] ? r.source : 'emotion' }))
      : [],
  };
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const data = raw ? JSON.parse(raw) : [];
    return Array.isArray(data)
      ? data.filter((t) => t && typeof t.id === 'string' && statusById[t.status]).map(normalize)
      : [];
  } catch {
    return [];
  }
}

/** All thoughts, kept in localStorage and synced across open tabs. */
export function useThoughts() {
  const [thoughts, setThoughts] = useState(load);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(thoughts));
    } catch {
      // Storage full or blocked (private mode): the app still works for this session.
    }
  }, [thoughts]);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) setThoughts(load());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const addThought = useCallback((data) => {
    const now = new Date().toISOString();
    const strength = clampStrength(data.strength);
    setThoughts((prev) => [
      {
        ...data,
        id: makeId(),
        strength,
        strengthHistory: [{ value: strength, at: now }],
        createdAt: now,
        updatedAt: now,
      },
      ...prev,
    ]);
  }, []);

  /** Any change of strength (edit form or check-in) is recorded in the history. */
  const updateThought = useCallback((id, changes) => {
    const now = new Date().toISOString();
    setThoughts((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const next = { ...t, ...changes, updatedAt: now };
        if ('strength' in changes) {
          next.strength = clampStrength(changes.strength);
          if (next.strength !== t.strength) {
            next.strengthHistory = [...t.strengthHistory, { value: next.strength, at: now }];
          }
        }
        return next;
      })
    );
  }, []);

  /** Re-rate strength; always recorded, even if unchanged ("still an 8"). */
  const checkIn = useCallback((id, value) => {
    const now = new Date().toISOString();
    const v = clampStrength(value);
    setThoughts((prev) =>
      prev.map((t) =>
        t.id === id
          ? { ...t, strength: v, strengthHistory: [...t.strengthHistory, { value: v, at: now }], updatedAt: now }
          : t
      )
    );
  }, []);

  const deleteThought = useCallback((id) => {
    setThoughts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return { thoughts, addThought, updateThought, checkIn, deleteThought };
}
