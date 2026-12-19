import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_STRENGTH,
  KINDS,
  SOURCES,
  STATUSES,
  URGENCIES,
  kindById,
  makeId,
  sourceById,
  statusById,
  urgencyById,
  useThoughts,
} from './useThoughts.js';
import { downloadCsv } from './exportCsv.js';

/* ---------- routing (hash based, so refresh and the back button work) ---------- */

const VIEWS = ['home', ...STATUSES.map((s) => s.id)];

function readView() {
  const v = window.location.hash.replace(/^#\/?/, '');
  return VIEWS.includes(v) ? v : 'home';
}

function useView() {
  const [view, setView] = useState(readView);
  useEffect(() => {
    const onHash = () => {
      setView(readView());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const go = (v) => {
    window.location.hash = v === 'home' ? '/' : `/${v}`;
  };
  return [view, go];
}

/* ---------- icons ---------- */

const ICON_PATHS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  incoming: 'M4 13h4l2 3h4l2-3h4M5 5h14l1 8v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-6z',
  action: 'M13 3 5 14h6l-1 7 8-11h-6z',
  pending: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  completed: 'M8 12.5l2.5 2.5L16 9.5M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  eliminated: 'M9.5 9.5l5 5M14.5 9.5l-5 5M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  pulse: 'M3 12h4l2-5 4 10 2-5h6',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
};

function Icon({ name, size = 22 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

/* ---------- helpers ---------- */

function formatDate(iso) {
  const d = new Date(iso);
  const now = new Date();
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
    hour: 'numeric',
    minute: '2-digit',
  });
}

/* ---------- app ---------- */

export default function App() {
  const { thoughts, addThought, updateThought, checkIn, deleteThought } = useThoughts();
  const [view, go] = useView();
  // null = closed, { mode: 'new' } or { mode: 'edit', thought }
  const [sheet, setSheet] = useState(null);
  const closeSheet = useCallback(() => setSheet(null), []);

  const counts = useMemo(() => {
    const c = Object.fromEntries(STATUSES.map((s) => [s.id, 0]));
    thoughts.forEach((t) => c[t.status]++);
    return c;
  }, [thoughts]);

  const handleSave = (data) => {
    if (sheet?.mode === 'edit') {
      updateThought(sheet.thought.id, data);
    } else {
      addThought(data);
      // Show the new thought where it now lives.
      if (view !== 'home' && view !== data.status) go(data.status);
    }
    setSheet(null);
  };

  const cardActions = {
    onMove: (id, status) => updateThought(id, { status }),
    onDelete: deleteThought,
    onCheckIn: checkIn,
    onEdit: (thought) => setSheet({ mode: 'edit', thought }),
  };

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand" onClick={() => go('home')}>
          <span className="brand-mark" aria-hidden="true">💭</span>
          Thoughts
        </button>
        <nav className="topnav" aria-label="Sections">
          <NavItems view={view} go={go} counts={counts} />
        </nav>
        <button className="btn btn-primary topbar-add" onClick={() => setSheet({ mode: 'new' })}>
          <Icon name="plus" size={18} /> New thought
        </button>
      </header>

      <main className="content">
        {view === 'home' ? (
          <Dashboard
            thoughts={thoughts}
            counts={counts}
            go={go}
            onNew={() => setSheet({ mode: 'new' })}
            {...cardActions}
          />
        ) : (
          <StatusView
            status={statusById[view]}
            thoughts={thoughts.filter((t) => t.status === view)}
            onNew={() => setSheet({ mode: 'new', status: view })}
            {...cardActions}
          />
        )}
      </main>

      <button
        className="fab"
        onClick={() => setSheet({ mode: 'new', status: view === 'home' ? undefined : view })}
        aria-label="New thought"
      >
        <Icon name="plus" size={26} />
      </button>

      <nav className="bottomnav" aria-label="Sections">
        <NavItems view={view} go={go} counts={counts} />
      </nav>

      {sheet && (
        <ThoughtSheet
          key={sheet.thought?.id ?? 'new'}
          initial={sheet.thought}
          defaultStatus={sheet.status}
          onSave={handleSave}
          onClose={closeSheet}
        />
      )}
    </div>
  );
}

function NavItems({ view, go, counts }) {
  const items = [{ id: 'home', short: 'Home' }, ...STATUSES];
  return items.map((item) => (
    <button
      key={item.id}
      className={`nav-item s-${item.id}${view === item.id ? ' active' : ''}`}
      aria-current={view === item.id ? 'page' : undefined}
      onClick={() => go(item.id)}
    >
      <span className="nav-icon">
        <Icon name={item.id} />
        {item.id !== 'home' && counts[item.id] > 0 && (
          <span className="nav-badge">{counts[item.id] > 99 ? '99+' : counts[item.id]}</span>
        )}
      </span>
      <span className="nav-label">{item.short}</span>
    </button>
  ));
}


/* ---------- dashboard ---------- */

function Dashboard({ thoughts, counts, go, onNew, ...cardActions }) {
  const total = thoughts.length;
  const recent = useMemo(
    () => [...thoughts].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5),
    [thoughts]
  );
  const donePct = total ? Math.round((counts.completed / total) * 100) : 0;
  const kindCounts = useMemo(() => {
    const c = Object.fromEntries(KINDS.map((k) => [k.id, 0]));
    thoughts.forEach((t) => t.kind && c[t.kind]++);
    return c;
  }, [thoughts]);
  const typed = KINDS.some((k) => kindCounts[k.id]);

  return (
    <>
      <section className="page-head">
        <h1>Dashboard</h1>
        <p className="muted">
          {total === 0
            ? 'Nothing captured yet.'
            : `${total} thought${total === 1 ? '' : 's'} · ${donePct}% completed${
                counts.eliminated ? ` · ${counts.eliminated} eliminated` : ''
              }`}
        </p>
      </section>

      <section className="stats" aria-label="Thoughts by status">
        {STATUSES.map((s) => (
          <button key={s.id} className={`stat s-${s.id}`} onClick={() => go(s.id)}>
            <span className="stat-top">
              <span className="stat-icon">
                <Icon name={s.id} size={18} />
              </span>
            </span>
            <span className="stat-count">{counts[s.id]}</span>
            <span className="stat-label">{s.label}</span>
          </button>
        ))}
      </section>

      {total > 0 && (
        <div className="progress" aria-hidden="true">
          {STATUSES.map((s) =>
            counts[s.id] ? (
              <span
                key={s.id}
                className={`progress-seg s-${s.id}`}
                style={{ flexGrow: counts[s.id] }}
              />
            ) : null
          )}
        </div>
      )}

      {typed && (
        <div className="kind-summary" aria-label="Thoughts by type">
          {KINDS.map((k) => (
            <span key={k.id} className={`chip k-${k.id}`}>
              {k.label} <b>{kindCounts[k.id]}</b>
            </span>
          ))}
        </div>
      )}

      <section>
        <h2 className="section-title">Recently updated</h2>
        {recent.length ? (
          <div className="list">
            {recent.map((t) => (
              <ThoughtCard key={t.id} thought={t} showStatus {...cardActions} />
            ))}
          </div>
        ) : (
          <EmptyState
            text="Capture your first thought. It stays in this browser, nothing is sent anywhere."
            onNew={onNew}
          />
        )}
      </section>

      {total > 0 && (
        <section>
          <h2 className="section-title">Your data</h2>
          <div className="export-box">
            <div>
              <p className="export-title">Export for analysis</p>
              <p className="muted export-sub">
                CSV with type, strength, reasons, urgency and every check-in. Opens in Excel,
                Google Sheets or pandas.
              </p>
            </div>
            <button className="btn btn-outline" onClick={() => downloadCsv(thoughts)}>
              <Icon name="download" size={18} /> Export CSV
            </button>
          </div>
        </section>
      )}
    </>
  );
}

/* ---------- status list ---------- */

function StatusView({ status, thoughts, onNew, ...cardActions }) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return thoughts
      .filter(
        (t) =>
          !q ||
          `${t.title} ${t.description} ${t.reasons.map((r) => r.text).join(' ')}`
            .toLowerCase()
            .includes(q)
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [thoughts, query]);

  return (
    <>
      <section className={`page-head s-${status.id}`}>
        <h1>
          <span className="head-dot" aria-hidden="true" />
          {status.label}
        </h1>
        <p className="muted">
          {thoughts.length} thought{thoughts.length === 1 ? '' : 's'}
        </p>
      </section>

      {thoughts.length > 3 && (
        <input
          className="input search"
          type="search"
          placeholder={`Search ${status.label.toLowerCase()}…`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}

      {shown.length ? (
        <div className="list">
          {shown.map((t) => (
            <ThoughtCard key={t.id} thought={t} {...cardActions} />
          ))}
        </div>
      ) : thoughts.length ? (
        <p className="muted center">No matches for “{query}”.</p>
      ) : (
        <EmptyState text={`No thoughts in ${status.label} yet.`} onNew={onNew} />
      )}
    </>
  );
}

function EmptyState({ text, onNew }) {
  return (
    <div className="empty">
      <p>{text}</p>
      <button className="btn btn-primary" onClick={onNew}>
        <Icon name="plus" size={18} /> New thought
      </button>
    </div>
  );
}

/* ---------- strength ---------- */

function strengthWord(v) {
  if (v <= 3) return 'Mild';
  if (v <= 6) return 'Moderate';
  if (v <= 8) return 'Strong';
  return 'Very strong';
}

function StrengthMeter({ value }) {
  return (
    <span className="meter" role="img" aria-label={`Strength ${value} of 10`}>
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className={i < value ? 'on' : ''} />
      ))}
    </span>
  );
}

function StrengthSlider({ value, onChange, id }) {
  return (
    <div className="slider-wrap">
      <div className="slider-value">
        <b>{value}</b>
        <span>/10 · {strengthWord(value)}</span>
      </div>
      <input
        id={id}
        type="range"
        min="1"
        max="10"
        step="1"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="slider"
        style={{ '--pct': `${((value - 1) / 9) * 100}%` }}
      />
      <div className="slider-scale" aria-hidden="true">
        <span>Mild</span>
        <span>Very strong</span>
      </div>
    </div>
  );
}

/* ---------- card ---------- */

function ThoughtCard({ thought, showStatus, onMove, onDelete, onEdit, onCheckIn }) {
  const [confirming, setConfirming] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [checkValue, setCheckValue] = useState(null); // non-null = check-in panel open
  const status = statusById[thought.status];
  const long = thought.description.length > 180;
  const history = thought.strengthHistory;
  const first = history[0]?.value;
  const change = thought.strength != null && first != null ? thought.strength - first : 0;

  const startCheckIn = () => {
    setConfirming(false);
    setCheckValue(thought.strength ?? DEFAULT_STRENGTH);
  };
  const saveCheckIn = () => {
    onCheckIn(thought.id, checkValue);
    setCheckValue(null);
  };

  return (
    <article className={`card s-${thought.status}`}>
      <div className="card-head">
        <h3 className="card-title">{thought.title}</h3>
        {showStatus && <span className="chip">{status.label}</span>}
      </div>

      {(thought.kind || thought.urgency) && (
        <div className="tags">
          {thought.kind && <span className={`chip k-${thought.kind}`}>{kindById[thought.kind].label}</span>}
          {thought.urgency && (
            <span className="chip chip-plain">Urgency: {urgencyById[thought.urgency].label}</span>
          )}
        </div>
      )}

      {thought.strength != null && (
        <div className="strength-row">
          <StrengthMeter value={thought.strength} />
          <span className="strength-text">
            <b>{thought.strength}</b>/10 {strengthWord(thought.strength)}
          </span>
          {history.length > 1 && change !== 0 && (
            <span className={`trend ${change > 0 ? 'up' : 'down'}`}>
              {change > 0 ? '▲' : '▼'} {Math.abs(change)} since first
            </span>
          )}
        </div>
      )}

      {thought.description && (
        <p className={`card-desc${long && !expanded ? ' clamped' : ''}`}>{thought.description}</p>
      )}
      {long && (
        <button className="link" onClick={() => setExpanded((e) => !e)}>
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}

      {thought.reasons.length > 0 && (
        <div className="reasons">
          <span className="mini-label">Why I'm thinking this</span>
          <ul>
            {thought.reasons.map((r) => (
              <li key={r.id}>
                <span className={`src src-${r.source}`}>{sourceById[r.source].label}</span>
                <span>{r.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {history.length > 1 && (
        <p className="history">
          <span className="mini-label">Strength history</span>{' '}
          {history.slice(-8).map((h, i, arr) => (
            <span key={h.at + i} title={formatDate(h.at)}>
              {h.value}
              {i < arr.length - 1 && <span className="arrow"> → </span>}
            </span>
          ))}
          <span className="muted"> · last check-in {formatDate(history[history.length - 1].at)}</span>
        </p>
      )}

      <p className="card-meta">
        Added {formatDate(thought.createdAt)}
        {thought.updatedAt !== thought.createdAt && ` · updated ${formatDate(thought.updatedAt)}`}
      </p>

      {checkValue != null && (
        <div className="checkin">
          <p className="checkin-q">How strong is this thought now?</p>
          <StrengthSlider id={`ci-${thought.id}`} value={checkValue} onChange={setCheckValue} />
          <div className="checkin-actions">
            <button className="btn btn-ghost" onClick={() => setCheckValue(null)}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={saveCheckIn}>
              Save check-in
            </button>
          </div>
        </div>
      )}

      <div className="move" role="group" aria-label="Change status">
        <span className="move-label">Move to</span>
        <div className="move-options">
          {STATUSES.filter((s) => s.id !== thought.status).map((s) => (
            <button key={s.id} className={`move-btn s-${s.id}`} onClick={() => onMove(thought.id, s.id)}>
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="card-actions">
        {confirming ? (
          <>
            <span className="confirm-text">Delete this thought?</span>
            <button className="btn btn-ghost" onClick={() => setConfirming(false)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={() => onDelete(thought.id)}>
              Delete
            </button>
          </>
        ) : (
          <>
            <button className="icon-btn" onClick={startCheckIn} disabled={checkValue != null}>
              <Icon name="pulse" size={18} /> Check in
            </button>
            <button className="icon-btn" onClick={() => onEdit(thought)}>
              <Icon name="edit" size={18} /> Edit
            </button>
            <button className="icon-btn danger" onClick={() => setConfirming(true)}>
              <Icon name="trash" size={18} /> Delete
            </button>
          </>
        )}
      </div>
    </article>
  );
}

/* ---------- capture / edit form (bottom sheet on mobile, dialog on desktop) ---------- */

function ToggleGroup({ options, value, onChange, prefix, label }) {
  // Buttons rather than radios so a choice can be cleared by tapping it again.
  return (
    <div className={`segmented cols-${options.length}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          type="button"
          key={o.id}
          className={`seg ${prefix}-${o.id}${value === o.id ? ' on' : ''}`}
          aria-pressed={value === o.id}
          title={o.hint}
          onClick={() => onChange(value === o.id ? null : o.id)}
        >
          {o.icon && <Icon name={o.icon} size={16} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ThoughtSheet({ initial, defaultStatus, onSave, onClose }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [status, setStatus] = useState(initial?.status ?? defaultStatus ?? 'incoming');
  const [kind, setKind] = useState(initial?.kind ?? null);
  const [urgency, setUrgency] = useState(initial?.urgency ?? null);
  const [strength, setStrength] = useState(initial?.strength ?? DEFAULT_STRENGTH);
  const [reasons, setReasons] = useState(initial?.reasons ?? []);
  const [reasonText, setReasonText] = useState('');
  const [reasonSource, setReasonSource] = useState('people');
  const titleRef = useRef(null);
  const reasonRef = useRef(null);

  useEffect(() => {
    titleRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.classList.add('no-scroll');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('no-scroll');
    };
  }, [onClose]);

  const pendingReason = () =>
    reasonText.trim() ? [{ id: makeId(), text: reasonText.trim(), source: reasonSource }] : [];

  const addReason = () => {
    if (!reasonText.trim()) return reasonRef.current?.focus();
    setReasons((r) => [...r, ...pendingReason()]);
    setReasonText('');
    reasonRef.current?.focus();
  };

  const submit = (e) => {
    e.preventDefault();
    const t = title.trim();
    if (!t) return titleRef.current?.focus();
    onSave({
      title: t,
      description: description.trim(),
      status,
      kind,
      urgency,
      strength,
      // A typed-but-not-added reason is kept rather than silently lost.
      reasons: [...reasons, ...pendingReason()],
    });
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sheet" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div className="sheet-grip" aria-hidden="true" />
        <div className="sheet-head">
          <h2 id="sheet-title">{initial ? 'Edit thought' : 'New thought'}</h2>
          <button type="button" className="icon-only" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>

        <label className="field">
          <span>Title</span>
          <input
            ref={titleRef}
            className="input"
            value={title}
            maxLength={140}
            placeholder="e.g. Buy a car"
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </label>

        <label className="field">
          <span>
            Description <em className="muted">(optional)</em>
          </span>
          <textarea
            className="input"
            rows={3}
            value={description}
            placeholder="A few words of detail…"
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>

        <div className="form-section">
          <h3>Understand this thought</h3>

          <div className="field">
            <span className="field-label">
              Type <em className="muted">· do I need it or just want it?</em>
            </span>
            <ToggleGroup options={KINDS} value={kind} onChange={setKind} prefix="k" label="Type" />
            {kind && <p className="hint">{kindById[kind].hint}</p>}
          </div>

          <div className="field">
            <label className="field-label" htmlFor="strength">
              Strength <em className="muted">· how strongly do I feel it?</em>
            </label>
            <StrengthSlider id="strength" value={strength} onChange={setStrength} />
            {initial && initial.strength != null && strength !== initial.strength && (
              <p className="hint">Saved to strength history (was {initial.strength}).</p>
            )}
          </div>

          <div className="field">
            <span className="field-label">
              Urgency <em className="muted">· when does it actually matter?</em>
            </span>
            <ToggleGroup options={URGENCIES} value={urgency} onChange={setUrgency} prefix="u" label="Urgency" />
          </div>

          <div className="field">
            <span className="field-label">
              Reasons <em className="muted">· why am I thinking this?</em>
            </span>
            {reasons.length > 0 && (
              <ul className="reason-list">
                {reasons.map((r) => (
                  <li key={r.id}>
                    <span className={`src src-${r.source}`}>{sourceById[r.source].label}</span>
                    <span className="reason-text">{r.text}</span>
                    <button
                      type="button"
                      className="icon-only small"
                      aria-label={`Remove reason: ${r.text}`}
                      onClick={() => setReasons((list) => list.filter((x) => x.id !== r.id))}
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="reason-add">
              <input
                ref={reasonRef}
                className="input"
                value={reasonText}
                maxLength={200}
                placeholder="e.g. My friend has a car"
                onChange={(e) => setReasonText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addReason();
                  }
                }}
              />
              <div className="src-pick" role="radiogroup" aria-label="Where does this reason come from?">
                {SOURCES.map((s) => (
                  <button
                    type="button"
                    key={s.id}
                    role="radio"
                    aria-checked={reasonSource === s.id}
                    title={s.hint}
                    className={`src src-${s.id}${reasonSource === s.id ? ' on' : ''}`}
                    onClick={() => setReasonSource(s.id)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <p className="hint">{sourceById[reasonSource].hint}</p>
              <button type="button" className="btn btn-outline btn-sm" onClick={addReason}>
                <Icon name="plus" size={16} /> Add reason
              </button>
            </div>
          </div>
        </div>

        <fieldset className="field">
          <legend>Status</legend>
          <div className="segmented cols-5">
            {STATUSES.map((s) => (
              <label key={s.id} className={`seg s-${s.id}${status === s.id ? ' on' : ''}`}>
                <input
                  type="radio"
                  name="status"
                  value={s.id}
                  checked={status === s.id}
                  onChange={() => setStatus(s.id)}
                />
                <Icon name={s.id} size={16} />
                {s.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="sheet-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={!title.trim()}>
            {initial ? 'Save changes' : 'Add thought'}
          </button>
        </div>
      </form>
    </div>
  );
}
