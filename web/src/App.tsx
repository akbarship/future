import { useEffect, useState } from "react";
import { api, type Me, type RocketView } from "./lib/api";
import { startParam } from "./lib/tg";
import { Create } from "./pages/Create";
import { Play } from "./pages/Play";
import { Dashboard } from "./pages/Dashboard";

type Screen =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "create" }
  | { kind: "dashboard" }
  | { kind: "play"; view: RocketView };

export function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [screen, setScreen] = useState<Screen>({ kind: "loading" });

  useEffect(() => {
    (async () => {
      try {
        const m = await api.me();
        setMe(m);
        const sp = startParam();
        if (sp?.startsWith("r_")) {
          const view = await api.rocket(sp.slice(2));
          if (!view.isOwner) return setScreen({ kind: "play", view });
        }
        setScreen(m.rocketCode ? { kind: "dashboard" } : { kind: "create" });
      } catch (e) {
        setScreen({ kind: "error", message: (e as Error).message });
      }
    })();
  }, []);

  async function refreshMe() {
    setMe(await api.me());
  }

  if (screen.kind === "loading" || !me) {
    return screen.kind === "error" ? (
      <div className="page center">
        <p className="error">{screen.message}</p>
      </div>
    ) : (
      <div className="page center launch">🚀</div>
    );
  }

  const name = me.user.first_name;

  switch (screen.kind) {
    case "create":
      return <Create name={name} onDone={() => refreshMe().then(() => setScreen({ kind: "dashboard" }))} />;
    case "dashboard":
      return <Dashboard name={name} />;
    case "play":
      return (
        <Play
          view={screen.view}
          me={me.user}
          hasOwnRocket={!!me.rocketCode}
          ownLink={me.rocketLink}
          onCreateOwn={() => setScreen({ kind: "create" })}
        />
      );
    default:
      return (
        <div className="page center">
          <p className="error">{screen.message}</p>
        </div>
      );
  }
}
