import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarClock, ChevronRight, Pencil, Plus, Settings as SettingsIcon, X } from "lucide-react";
import { Logo } from "@nk/ui";
import { formatWindow } from "@nk/types";
import * as api from "./api";

interface Dish {
  key: string;
  name: string;
  availableFrom: string | null;
  availableUntil: string | null;
}

let counter = 0;
const newKey = () => `d${++counter}`;
const toDraft = (items: { name: string; availableFrom: string | null; availableUntil: string | null }[]): Dish[] =>
  items.map((i) => ({ key: newKey(), name: i.name, availableFrom: i.availableFrom, availableUntil: i.availableUntil }));
const signature = (d: Dish[]) => JSON.stringify(d.map(({ name, availableFrom, availableUntil }) => [name, availableFrom, availableUntil]));

type Sheet = null | { type: "dish"; key: string | null } | { type: "time" } | { type: "settings" };

export function App() {
  const [authed, setAuthed] = useState(!!api.getToken());
  return authed ? <Manage onLoggedOut={() => setAuthed(false)} /> : <Login onDone={() => setAuthed(true)} />;
}

function Header({ right }: { right?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between border-b border-ink/10 pb-3">
      <Logo size={170} />
      {right}
    </div>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.login(username.trim(), password);
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <div className="flex justify-center">
        <Logo size={260} />
      </div>
      <form onSubmit={submit} className="mt-8 space-y-4">
        <input
          className="w-full rounded-xl border border-ink/20 bg-white px-4 py-3 text-lg"
          placeholder="Username"
          autoCapitalize="none"
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <input
          className="w-full rounded-xl border border-ink/20 bg-white px-4 py-3 text-lg"
          placeholder="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <p className="text-red-700">{error}</p>}
        <button
          disabled={busy || !username || !password}
          className="w-full rounded-xl bg-brand py-3 text-lg font-bold text-white disabled:opacity-50"
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}

function Manage({ onLoggedOut }: { onLoggedOut: () => void }) {
  const [published, setPublished] = useState<Dish[] | null>(null);
  const [draft, setDraft] = useState<Dish[]>([]);
  const [window_, setWindow] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 3500);
  };

  const load = useCallback(async () => {
    try {
      const m = await api.fetchMenu();
      const items = toDraft(m.items);
      setPublished(items);
      setDraft(items);
      const w = m.items.map(formatWindow).find(Boolean) ?? null;
      setWindow(w);
    } catch (e) {
      flash((e as Error).message);
      setPublished([]);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const dirty = useMemo(() => published !== null && signature(draft) !== signature(published), [draft, published]);

  const update = async () => {
    setBusy(true);
    try {
      const m = await api.publishMenu({
        items: draft.map(({ name, availableFrom, availableUntil }) => ({ name, availableFrom, availableUntil })),
      });
      const items = toDraft(m.items);
      setPublished(items);
      setDraft(items);
      flash("Menu updated. Customers can see it now.");
    } catch (e) {
      const err = e as api.ApiError;
      if (err.status === 401) {
        api.clearToken();
        onLoggedOut();
      } else flash(err.message);
    } finally {
      setBusy(false);
    }
  };

  const editing = sheet?.type === "dish" && sheet.key ? draft.find((d) => d.key === sheet.key) : undefined;

  return (
    <main className="mx-auto min-h-screen max-w-md px-4 pb-8 pt-4">
      <Header
        right={
          <button aria-label="Settings" onClick={() => setSheet({ type: "settings" })} className="p-2">
            <SettingsIcon size={28} />
          </button>
        }
      />

      <div className="mt-4">
        <h1 className="text-3xl font-extrabold">Currently serving</h1>
        {published && (
          <span
            className={`mt-2 inline-block rounded-md px-3 py-1 text-sm font-bold ${
              dirty ? "bg-amber-100 text-amber-800" : "bg-green-100 text-live"
            }`}
          >
            {dirty ? "Unpublished changes" : "Published"}
          </span>
        )}
      </div>

      {published === null ? (
        <p className="mt-8 text-center text-ink/60">Loading&hellip;</p>
      ) : (
        <>
          <ul className="mt-4 divide-y divide-ink/10 rounded-xl border border-ink/10 bg-white">
            {draft.length === 0 && <li className="px-4 py-6 text-center text-ink/60">No dishes yet. Add one below.</li>}
            {draft.map((d) => (
              <li key={d.key} className="flex items-center gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-lg">{d.name}</div>
                  {formatWindow(d) && <div className="text-xs text-ink/60">{formatWindow(d)}</div>}
                </div>
                <button aria-label={`Edit ${d.name}`} className="p-2" onClick={() => setSheet({ type: "dish", key: d.key })}>
                  <Pencil size={20} />
                </button>
                <button
                  aria-label={`Remove ${d.name}`}
                  className="p-2"
                  onClick={() => setDraft((x) => x.filter((i) => i.key !== d.key))}
                >
                  <X size={22} />
                </button>
              </li>
            ))}
          </ul>

          <button
            onClick={() => setSheet({ type: "time" })}
            className="mt-4 flex w-full items-center gap-3 rounded-xl border border-ink/10 bg-white px-4 py-3 text-left"
          >
            <CalendarClock className="text-brand" size={26} />
            <span className="flex-1">
              <span className="block font-semibold text-brand">Set availability time</span>
              {window_ && <span className="block text-sm">{window_}</span>}
            </span>
            <ChevronRight className="text-brand" />
          </button>

          <button
            onClick={() => setSheet({ type: "dish", key: null })}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-brand bg-white py-3 text-lg font-semibold"
          >
            <Plus size={22} /> Add dish
          </button>
          <button
            onClick={update}
            disabled={!dirty || busy}
            className="mt-3 w-full rounded-xl bg-brand py-3.5 text-xl font-bold text-white disabled:opacity-50"
          >
            {busy ? "Updating…" : "Update menu"}
          </button>
        </>
      )}

      {sheet?.type === "dish" && (
        <DishSheet
          initial={editing?.name ?? ""}
          title={editing ? "Edit dish" : "Add dish"}
          onClose={() => setSheet(null)}
          onSave={(name) => {
            if (editing) setDraft((x) => x.map((d) => (d.key === editing.key ? { ...d, name } : d)));
            else setDraft((x) => [...x, { key: newKey(), name, availableFrom: null, availableUntil: null }]);
            setSheet(null);
          }}
        />
      )}
      {sheet?.type === "time" && (
        <TimeSheet
          dishes={draft}
          onClose={() => setSheet(null)}
          onApply={(from, until, keys) => {
            setDraft((x) => x.map((d) => (keys.has(d.key) ? { ...d, availableFrom: from, availableUntil: until } : d)));
            setWindow(from && until ? formatWindow({ availableFrom: from, availableUntil: until }) : null);
            setSheet(null);
          }}
        />
      )}
      {sheet?.type === "settings" && (
        <SettingsSheet
          onClose={() => setSheet(null)}
          onLogout={async () => {
            await api.logout().catch(() => {});
            onLoggedOut();
          }}
          flash={flash}
        />
      )}

      {toast && (
        <div className="fixed inset-x-4 bottom-6 mx-auto max-w-md rounded-xl bg-ink px-4 py-3 text-center text-white" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-10 flex items-end bg-black/40" onClick={onClose} role="dialog" aria-label={title}>
      <div
        className="mx-auto max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-cream p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-4 text-xl font-bold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function DishSheet({
  title,
  initial,
  onSave,
  onClose,
}: {
  title: string;
  initial: string;
  onSave: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  const ok = name.trim().length > 0 && name.length <= 80;
  return (
    <Modal title={title} onClose={onClose}>
      <input
        autoFocus
        className="w-full rounded-xl border border-ink/20 bg-white px-4 py-3 text-lg"
        placeholder="Dish name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && ok && onSave(name.trim())}
      />
      <div className="mt-4 flex gap-3">
        <button onClick={onClose} className="flex-1 rounded-xl border border-ink/20 py-3 font-semibold">
          Cancel
        </button>
        <button disabled={!ok} onClick={() => onSave(name.trim())} className="flex-1 rounded-xl bg-brand py-3 font-bold text-white disabled:opacity-50">
          Save
        </button>
      </div>
    </Modal>
  );
}

function TimeSheet({
  dishes,
  onApply,
  onClose,
}: {
  dishes: Dish[];
  onApply: (from: string | null, until: string | null, keys: Set<string>) => void;
  onClose: () => void;
}) {
  const first = dishes.find((d) => d.availableFrom);
  const [from, setFrom] = useState(first?.availableFrom ?? "12:00");
  const [until, setUntil] = useState(first?.availableUntil ?? "15:00");
  const [picked, setPicked] = useState(() => new Set(dishes.filter((d) => d.availableFrom).map((d) => d.key)));
  const toggle = (k: string) =>
    setPicked((p) => {
      const n = new Set(p);
      n.has(k) ? n.delete(k) : n.add(k);
      return n;
    });
  const valid = from < until;
  return (
    <Modal title="Set availability time" onClose={onClose}>
      <div className="flex gap-3">
        <label className="flex-1 text-sm">
          From
          <input type="time" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1 w-full rounded-xl border border-ink/20 bg-white px-3 py-2 text-lg" />
        </label>
        <label className="flex-1 text-sm">
          Until
          <input type="time" value={until} onChange={(e) => setUntil(e.target.value)} className="mt-1 w-full rounded-xl border border-ink/20 bg-white px-3 py-2 text-lg" />
        </label>
      </div>
      <p className="mt-4 text-sm text-ink/70">Applies to the dishes ticked below. Dishes you add later don&rsquo;t get this time automatically.</p>
      <ul className="mt-2 divide-y divide-ink/10 rounded-xl border border-ink/10 bg-white">
        {dishes.map((d) => (
          <li key={d.key}>
            <label className="flex items-center gap-3 px-4 py-2.5">
              <input type="checkbox" className="h-5 w-5 accent-[#d2712c]" checked={picked.has(d.key)} onChange={() => toggle(d.key)} />
              {d.name}
            </label>
          </li>
        ))}
      </ul>
      {!valid && <p className="mt-2 text-sm text-red-700">End time must be after start time.</p>}
      <div className="mt-4 flex gap-3">
        <button
          onClick={() => onApply(null, null, picked)}
          className="flex-1 rounded-xl border border-ink/20 py-3 font-semibold"
        >
          Clear times
        </button>
        <button
          disabled={!valid || picked.size === 0}
          onClick={() => onApply(from, until, picked)}
          className="flex-1 rounded-xl bg-brand py-3 font-bold text-white disabled:opacity-50"
        >
          Apply
        </button>
      </div>
    </Modal>
  );
}

function SettingsSheet({
  onClose,
  onLogout,
  flash,
}: {
  onClose: () => void;
  onLogout: () => void;
  flash: (m: string) => void;
}) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState("");
  const change = async () => {
    setError("");
    try {
      await api.changePassword(current, next);
      flash("Password changed.");
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Modal title="Settings" onClose={onClose}>
      <h3 className="font-semibold">Change password</h3>
      <input type="password" placeholder="Current password" value={current} onChange={(e) => setCurrent(e.target.value)} className="mt-2 w-full rounded-xl border border-ink/20 bg-white px-4 py-3" />
      <input type="password" placeholder="New password (8+ characters)" value={next} onChange={(e) => setNext(e.target.value)} className="mt-2 w-full rounded-xl border border-ink/20 bg-white px-4 py-3" />
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <button disabled={!current || next.length < 8} onClick={change} className="mt-3 w-full rounded-xl bg-brand py-3 font-bold text-white disabled:opacity-50">
        Change password
      </button>
      <button onClick={onLogout} className="mt-3 w-full rounded-xl border border-ink/20 py-3 font-semibold">
        Log out
      </button>
    </Modal>
  );
}
