import { useEffect, useState } from "react";
import { Logo } from "@nk/ui";
import { MEALS, MEAL_LABEL, formatWindow, liveMeal, nextMeal, type Meal } from "@nk/types";
import { ChevronDown, ChevronRight, WifiOff } from "lucide-react";
import { useMenu } from "./useMenu";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as unknown as { standalone?: boolean }).standalone === true;

const goMenu = () => {
  window.history.pushState({}, "", "/menu");
  window.dispatchEvent(new PopStateEvent("popstate"));
};

export function App() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // An installed app always opens straight on the menu.
  if (path === "/menu" || isStandalone()) return <MenuScreen />;
  return <Landing />;
}

function Landing() {
  const [deferred, setDeferred] = useState<InstallPromptEvent | null>(null);
  const [help, setHelp] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as InstallPromptEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    if (deferred) {
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      setDeferred(null);
      if (outcome === "accepted") setInstalled(true); // thank the customer; don't jump to the menu
    } else {
      setHelp(true);
    }
  };

  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
      <Logo size={340} />
      <h1 className="mt-10 text-4xl font-extrabold leading-tight">What&rsquo;s cooking today?</h1>
      {installed ? (
        <div
          role="status"
          className="mt-10 w-full rounded-xl border-2 border-live/30 bg-white px-5 py-5 text-center"
        >
          <p className="text-3xl font-extrabold text-live">Thank you!</p>
          <p className="mt-2 text-lg text-ink/80">Naveen&rsquo;s Kitchen is on your phone now. Open it from your home screen.</p>
        </div>
      ) : (
        <button
          onClick={install}
          className="mt-10 w-full rounded-xl bg-brand py-4 text-xl font-bold text-white active:bg-brand-dark"
        >
          Install app
        </button>
      )}
      <button
        onClick={goMenu}
        className="mt-4 w-full rounded-xl border-2 border-brand bg-white py-4 text-xl font-bold"
      >
        View menu on website
      </button>

      {help && (
        <div
          className="fixed inset-0 flex items-end bg-black/40"
          onClick={() => setHelp(false)}
          role="dialog"
          aria-label="How to install"
        >
          <div className="w-full rounded-t-2xl bg-cream p-6 text-left" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold">Add to your home screen</h2>
            <p className="mt-3 text-base">
              {ios
                ? "Tap the Share button in Safari, then choose “Add to Home Screen”."
                : "Open your browser menu (⋮) and choose “Install app” or “Add to Home screen”."}
            </p>
            <button onClick={() => setHelp(false)} className="mt-5 w-full rounded-xl bg-brand py-3 font-bold text-white">
              Got it
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

function MenuScreen() {
  const { menu, connection } = useMenu();
  const [now, setNow] = useState(() => new Date());
  const [picked, setPicked] = useState<Meal | null>(null); // the meal the customer opened themselves
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  const settings = menu?.meals ?? [];
  const live = liveMeal(settings, now);
  const dishesOf = (m: Meal) => (menu?.items ?? []).filter((i) => (i.meals ?? ["lunch"]).includes(m));
  // Open the live meal; else the one starting next; else the first meal that has dishes.
  const open: Meal | null = picked ?? live ?? nextMeal(settings, now) ?? MEALS.find((m) => dishesOf(m).length > 0) ?? null;

  return (
    <main className="mx-auto min-h-screen max-w-md px-4 pb-10 pt-9">
      <div className="flex justify-center">
        <Logo size={236} />
      </div>
      <hr className="mt-4 border-ink/10" />

      <div className="mt-5 flex items-center justify-between">
        <h1 className="text-3xl font-extrabold">Menu</h1>
        <span
          className={`flex items-center gap-1.5 text-lg font-semibold ${
            connection === "live" ? "text-live" : "text-ink/50"
          }`}
          aria-live="polite"
        >
          {connection === "offline" ? (
            <>
              <WifiOff size={18} /> Offline
            </>
          ) : (
            <>
              <span
                className={`h-3 w-3 rounded-full ${connection === "live" ? "bg-live" : "animate-pulse bg-ink/30"}`}
              />
              {connection === "live" ? "Connected" : "Connecting"}
            </>
          )}
        </span>
      </div>

      {menu && !live && (
        <p
          role="status"
          className="mt-3 rounded-xl border-2 border-ink/15 bg-white px-4 py-3 text-center text-xl font-bold text-ink/70"
        >
          Closed right now
        </p>
      )}

      {menu && (
        <div className="mt-4 space-y-3">
          {MEALS.map((m) => {
            const s = settings.find((x) => x.meal === m);
            const win = s ? formatWindow(s) : null;
            const dishes = dishesOf(m);
            const isOpen = open === m;
            return (
              <section key={m} className="overflow-hidden rounded-xl border-2 border-brand bg-white">
                <button
                  onClick={() => setPicked(m)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center gap-3 px-5 py-4 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-2xl font-bold">{MEAL_LABEL[m]}</span>
                    {win && <span className="block text-sm text-ink/70">{win}</span>}
                  </span>
                  {live === m && (
                    <span className="flex items-center gap-1.5 rounded-md bg-green-100 px-2 py-0.5 text-sm font-bold text-live">
                      <span className="h-2 w-2 rounded-full bg-live" /> Live
                    </span>
                  )}
                  {isOpen ? <ChevronDown className="text-brand" /> : <ChevronRight className="text-brand" />}
                </button>
                {isOpen && (
                  <ul className="divide-y divide-ink/10 border-t border-ink/10">
                    {dishes.length === 0 && (
                      <li className="px-5 py-4 text-center text-ink/70">
                        Nothing listed for {MEAL_LABEL[m].toLowerCase()} right now.
                      </li>
                    )}
                    {dishes.map((item) => (
                      <li key={item.id} className="px-5 py-3 text-xl font-medium">
                        {item.name}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}
