import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarClock, ChevronLeft, ChevronRight, Pencil, Plus, Settings as SettingsIcon, X } from "lucide-react";
import { Keyboard } from "@capacitor/keyboard";
import { Logo } from "@nk/ui";
import {
  MEALS,
  MEAL_LABEL,
  findOverlap,
  formatWindow,
  liveMeal,
  type Meal,
  type MealSetting,
  type Menu,
} from "@nk/types";
import * as api from "./api";

interface Dish {
  key: string;
  name: string;
  meals: Meal[];
}
interface Draft {
  dishes: Dish[];
  settings: MealSetting[];
}

let counter = 0;
const newKey = () => `d${++counter}`;
const toDraft = (m: Menu): Draft => ({
  dishes: m.items.map((i) => ({ key: newKey(), name: i.name, meals: i.meals })),
  settings: m.meals,
});
const signature = (d: Draft) =>
  JSON.stringify([d.dishes.map(({ name, meals }) => [name, meals]), d.settings.map((s) => [s.meal, s.active, s.from, s.until])]);

type Sheet = null | { type: "dish"; key: string | null } | { type: "time" } | { type: "settings" };

export function App() {
  const [authed, setAuthed] = useState(!!api.getToken());
  return authed ? <Manage onLoggedOut={() => setAuthed(false)} /> : <Login onDone={() => setAuthed(true)} />;
}

function Header({ right }: { right?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between border-b border-ink/10 pb-3">
      <Logo size={200} />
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
        <Logo size={306} />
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

/** Re-renders every 30 s so the "Live" tag follows the clock. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function Manage({ onLoggedOut }: { onLoggedOut: () => void }) {
  const [published, setPublished] = useState<Draft | null>(null);
  const [draft, setDraft] = useState<Draft>({ dishes: [], settings: [] });
  const [meal, setMeal] = useState<Meal | null>(null); // null = the four-button home screen
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const now = useNow();

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 3500);
  };

  const load = useCallback(async () => {
    try {
      const d = toDraft(await api.fetchMenu());
      setPublished(d);
      setDraft(d);
    } catch (e) {
      flash((e as Error).message);
      setPublished({ dishes: [], settings: [] });
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const dirty = useMemo(() => published !== null && signature(draft) !== signature(published), [draft, published]);
  const live = published ? liveMeal(published.settings, now) : null;
  const setting = (m: Meal) => draft.settings.find((s) => s.meal === m)!;
  const patchSetting = (m: Meal, patch: Partial<MealSetting>) =>
    setDraft((d) => ({ ...d, settings: d.settings.map((s) => (s.meal === m ? { ...s, ...patch } : s)) }));

  const update = async () => {
    setBusy(true);
    try {
      const d = toDraft(
        await api.publishMenu({
          items: draft.dishes.map(({ name, meals }) => ({ name, meals })),
          meals: draft.settings,
        }),
      );
      setPublished(d);
      setDraft(d);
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

  const editing = sheet?.type === "dish" && sheet.key ? draft.dishes.find((d) => d.key === sheet.key) : undefined;

  const toggleActive = (m: Meal) => {
    const s = setting(m);
    if (s.active) return patchSetting(m, { active: false });
    if (!s.from) return setSheet({ type: "time" });
    const clash = findOverlap(draft.settings, { ...s, active: true });
    if (clash) {
      flash(`${MEAL_LABEL[m]} overlaps ${MEAL_LABEL[clash.meal]}. Change the time first.`);
      return setSheet({ type: "time" });
    }
    patchSetting(m, { active: true });
  };

  const updateButton = (
    <button
      onClick={update}
      disabled={!dirty || busy}
      className="mt-3 w-full rounded-xl bg-brand py-3.5 text-xl font-bold text-white disabled:opacity-50"
    >
      {busy ? "Updating…" : "Update menu"}
    </button>
  );

  const badge = published && (
    <span
      className={`mt-2 inline-block rounded-md px-3 py-1 text-sm font-bold ${
        dirty ? "bg-amber-100 text-amber-800" : "bg-green-100 text-live"
      }`}
    >
      {dirty ? "Unpublished changes" : "Published"}
    </span>
  );

  const dishes = meal ? draft.dishes.filter((d) => d.meals.includes(meal)) : [];

  return (
    <main className="mx-auto min-h-screen max-w-md px-4 pb-8 pt-8">
      <Header
        right={
          <button aria-label="Settings" onClick={() => setSheet({ type: "settings" })} className="p-2">
            <SettingsIcon size={28} />
          </button>
        }
      />

      {published === null ? (
        <p className="mt-8 text-center text-ink/60">Loading&hellip;</p>
      ) : meal === null ? (
        <>
          <div className="mt-4">
            <h1 className="text-3xl font-extrabold">Menu</h1>
            {badge}
          </div>
          <div className="mt-4 space-y-3">
            {MEALS.map((m) => {
              const s = setting(m);
              const count = draft.dishes.filter((d) => d.meals.includes(m)).length;
              const win = formatWindow(s);
              return (
                <button
                  key={m}
                  onClick={() => setMeal(m)}
                  className="flex w-full items-center gap-3 rounded-xl border-2 border-brand bg-white px-5 py-4 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-2xl font-bold">{MEAL_LABEL[m]}</span>
                    <span className="block text-sm text-ink/70">
                      {count} dish{count === 1 ? "" : "es"} · {win ? (s.active ? win : `${win} (off)`) : "No time set"}
                    </span>
                  </span>
                  {live === m && <span className="rounded-md bg-green-100 px-2 py-0.5 text-sm font-bold text-live">Live</span>}
                  <ChevronRight className="text-brand" />
                </button>
              );
            })}
          </div>
          {updateButton}
        </>
      ) : (
        <>
          <button onClick={() => setMeal(null)} className="mt-3 flex items-center gap-1 py-1 text-lg font-semibold text-brand">
            <ChevronLeft size={22} /> All meals
          </button>
          <div className="mt-1 flex items-center gap-3">
            <h1 className="text-3xl font-extrabold">{MEAL_LABEL[meal]}</h1>
            {live === meal && <span className="rounded-md bg-green-100 px-2 py-0.5 text-sm font-bold text-live">Live</span>}
          </div>
          {badge}

          <ul className="mt-4 divide-y divide-ink/10 rounded-xl border border-ink/10 bg-white">
            {dishes.length === 0 && (
              <li className="px-4 py-6 text-center text-ink/60">No dishes in {MEAL_LABEL[meal].toLowerCase()} yet. Add one below.</li>
            )}
            {dishes.map((d) => (
              <li key={d.key} className="flex items-center gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-lg">{d.name}</div>
                  {d.meals.length > 1 && (
                    <div className="truncate text-xs text-ink/60">{d.meals.map((x) => MEAL_LABEL[x]).join(", ")}</div>
                  )}
                </div>
                <button aria-label={`Edit ${d.name}`} className="p-2" onClick={() => setSheet({ type: "dish", key: d.key })}>
                  <Pencil size={20} />
                </button>
                <button
                  aria-label={`Remove ${d.name} from ${MEAL_LABEL[meal]}`}
                  className="p-2"
                  onClick={() =>
                    setDraft((x) => ({
                      ...x,
                      dishes: x.dishes
                        .map((i) => (i.key === d.key ? { ...i, meals: i.meals.filter((k) => k !== meal) } : i))
                        .filter((i) => i.meals.length > 0),
                    }))
                  }
                >
                  <X size={22} />
                </button>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex w-full items-center gap-3 rounded-xl border border-ink/10 bg-white px-4 py-3">
            <button
              onClick={() => setSheet({ type: "time" })}
              className="flex flex-1 items-center gap-3 text-left"
              aria-label={`Set ${MEAL_LABEL[meal]} time`}
            >
              <CalendarClock className="text-brand" size={26} />
              <span className="flex-1">
                <span className="block font-semibold text-brand">{MEAL_LABEL[meal]} time</span>
                <span className="block text-sm">
                  {formatWindow(setting(meal)) ?? "Not set"}
                  {formatWindow(setting(meal)) && !setting(meal).active && " · Off"}
                </span>
              </span>
              <ChevronRight className="text-brand" />
            </button>
            <button
              role="switch"
              aria-checked={setting(meal).active}
              aria-label={`${MEAL_LABEL[meal]} on or off`}
              onClick={() => toggleActive(meal)}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${setting(meal).active ? "bg-brand" : "bg-ink/25"}`}
            >
              <span
                className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${setting(meal).active ? "left-[1.4rem]" : "left-0.5"}`}
              />
            </button>
          </div>
          <p className="mt-2 text-sm text-ink/60">
            When this is on, {MEAL_LABEL[meal].toLowerCase()} goes live by itself during its time. Only one meal is live at a time.
          </p>

          <button
            onClick={() => setSheet({ type: "dish", key: null })}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-brand bg-white py-3 text-lg font-semibold"
          >
            <Plus size={22} /> Add dish
          </button>
          {updateButton}
        </>
      )}

      {sheet?.type === "dish" && (
        <DishSheet
          initialName={editing?.name ?? ""}
          initialMeals={editing?.meals ?? (meal ? [meal] : [])}
          title={editing ? "Edit dish" : "Add dish"}
          onClose={() => setSheet(null)}
          onSave={(name, meals) => {
            if (editing)
              setDraft((x) => ({ ...x, dishes: x.dishes.map((d) => (d.key === editing.key ? { ...d, name, meals } : d)) }));
            else setDraft((x) => ({ ...x, dishes: [...x.dishes, { key: newKey(), name, meals }] }));
            setSheet(null);
          }}
        />
      )}
      {sheet?.type === "time" && meal && (
        <TimeSheet
          meal={meal}
          initialFrom={setting(meal).from ?? "12:00"}
          initialUntil={setting(meal).until ?? "15:00"}
          settings={draft.settings}
          onClose={() => setSheet(null)}
          onApply={(from, until) => {
            patchSetting(meal, { from, until, active: true });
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

/** Height of the on-screen keyboard in px (0 when hidden). The Android window does not resize for it. */
function useKeyboardHeight() {
  const [h, setH] = useState(0);
  useEffect(() => {
    const subs = [
      Keyboard.addListener("keyboardWillShow", (e) => setH(e.keyboardHeight)),
      Keyboard.addListener("keyboardWillHide", () => setH(0)),
    ];
    return () => subs.forEach((s) => void s.then((l) => l.remove()));
  }, []);
  return h;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const kb = useKeyboardHeight();
  return (
    <div
      className="fixed inset-0 z-10 flex items-end bg-black/40"
      style={{ paddingBottom: kb }}
      onClick={onClose}
      role="dialog"
      aria-label={title}
    >
      <div
        className="mx-auto w-full max-w-md overflow-y-auto rounded-t-2xl bg-cream p-5"
        style={{ maxHeight: `calc(100% - ${kb ? 16 : 0}px)` }}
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
  initialName,
  initialMeals,
  onSave,
  onClose,
}: {
  title: string;
  initialName: string;
  initialMeals: Meal[];
  onSave: (name: string, meals: Meal[]) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [meals, setMeals] = useState<Meal[]>(initialMeals);
  const ok = name.trim().length > 0 && name.length <= 80 && meals.length > 0;
  const chosen = () => MEALS.filter((m) => meals.includes(m));
  const toggle = (m: Meal) => setMeals((x) => (x.includes(m) ? x.filter((k) => k !== m) : [...x, m]));
  return (
    <Modal title={title} onClose={onClose}>
      <input
        autoFocus
        className="w-full rounded-xl border border-ink/20 bg-white px-4 py-3 text-lg"
        placeholder="Dish name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && ok && onSave(name.trim(), chosen())}
      />
      <p className="mt-4 text-sm font-semibold">Served in</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {MEALS.map((m) => (
          <button
            key={m}
            type="button"
            role="checkbox"
            aria-checked={meals.includes(m)}
            onClick={() => toggle(m)}
            className={`rounded-xl border-2 py-2 font-semibold ${
              meals.includes(m) ? "border-brand bg-brand text-white" : "border-ink/20 bg-white"
            }`}
          >
            {MEAL_LABEL[m]}
          </button>
        ))}
      </div>
      {meals.length === 0 && <p className="mt-2 text-sm text-red-700">Pick at least one meal.</p>}
      <div className="mt-4 flex gap-3">
        <button onClick={onClose} className="flex-1 rounded-xl border border-ink/20 py-3 font-semibold">
          Cancel
        </button>
        <button disabled={!ok} onClick={() => onSave(name.trim(), chosen())} className="flex-1 rounded-xl bg-brand py-3 font-bold text-white disabled:opacity-50">
          Save
        </button>
      </div>
    </Modal>
  );
}

function TimeSheet({
  meal,
  initialFrom,
  initialUntil,
  settings,
  onApply,
  onClose,
}: {
  meal: Meal;
  initialFrom: string;
  initialUntil: string;
  settings: MealSetting[];
  onApply: (from: string, until: string) => void;
  onClose: () => void;
}) {
  const [from, setFrom] = useState(initialFrom);
  const [until, setUntil] = useState(initialUntil);
  const [error, setError] = useState("");
  const valid = !!from && !!until && from !== until;

  const apply = () => {
    const clash = findOverlap(settings, { meal, active: true, from, until });
    if (clash) {
      // Overlap: say so in small red text and put the time back as it was.
      setError(`Overlaps with ${MEAL_LABEL[clash.meal]} (${formatWindow(clash)}). Time reset.`);
      setFrom(initialFrom);
      setUntil(initialUntil);
      return;
    }
    onApply(from, until);
  };

  return (
    <Modal title={`${MEAL_LABEL[meal]} time`} onClose={onClose}>
      <div className="flex gap-3">
        <label className="flex-1 text-sm">
          From
          <input
            type="time"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setError("");
            }}
            className="mt-1 w-full rounded-xl border border-ink/20 bg-white px-3 py-2 text-lg"
          />
        </label>
        <label className="flex-1 text-sm">
          Until
          <input
            type="time"
            value={until}
            onChange={(e) => {
              setUntil(e.target.value);
              setError("");
            }}
            className="mt-1 w-full rounded-xl border border-ink/20 bg-white px-3 py-2 text-lg"
          />
        </label>
      </div>
      <p className="mt-4 text-sm text-ink/70">
        {MEAL_LABEL[meal]} goes live by itself during this time. Customers see the time next to it.
      </p>
      {error && (
        <p className="mt-2 text-xs font-semibold text-red-600" role="alert">
          {error}
        </p>
      )}
      <div className="mt-4 flex gap-3">
        <button onClick={onClose} className="flex-1 rounded-xl border border-ink/20 py-3 font-semibold">
          Cancel
        </button>
        <button disabled={!valid} onClick={apply} className="flex-1 rounded-xl bg-brand py-3 font-bold text-white disabled:opacity-50">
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
