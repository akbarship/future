import { useEffect, useState } from "react";
import { api, type Me, type MahallaView } from "./lib/api";
import { startParam } from "./lib/tg";
import { Loading } from "./components/Loading";
import { Create } from "./pages/Create";
import { Play } from "./pages/Play";
import { Dashboard } from "./pages/Dashboard";
import { Admin } from "./pages/Admin";

type Screen =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "admin" }
  | { kind: "create" }
  | { kind: "dashboard" }
  | { kind: "play"; view: MahallaView };

export function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [screen, setScreen] = useState<Screen>({ kind: "loading" });

  useEffect(() => {
    (async () => {
      try {
        const m = await api.me();
        setMe(m);
        const sp = startParam();
        // Non-admins who open startapp=admin just get their normal screen.
        if (sp === "admin" && m.isAdmin) return setScreen({ kind: "admin" });
        if (sp?.startsWith("m_")) {
          const view = await api.mahalla(sp.slice(2));
          if (!view.isOwner) return setScreen({ kind: "play", view });
        }
        setScreen(m.mahallaCode ? { kind: "dashboard" } : { kind: "create" });
      } catch (e) {
        setScreen({ kind: "error", message: (e as Error).message });
      }
    })();
  }, []);

  async function refreshMe() {
    setMe(await api.me());
  }

  if (screen.kind === "error") {
    return (
      <div className="page center">
        <p className="error">{screen.message}</p>
        <button className="btn btn-line" onClick={() => location.reload()}>
          Qayta urinish
        </button>
      </div>
    );
  }
  if (screen.kind === "loading" || !me) return <Loading />;

  const owner = { name: me.user.first_name, photo: me.user.photo_url ?? null };

  switch (screen.kind) {
    case "admin":
      return <Admin onExit={() => setScreen(me.mahallaCode ? { kind: "dashboard" } : { kind: "create" })} />;
    case "create":
      return <Create owner={owner} onDone={() => refreshMe().then(() => setScreen({ kind: "dashboard" }))} />;
    case "dashboard":
      return <Dashboard owner={owner} onEditQuestions={() => setScreen({ kind: "create" })} />;
    case "play":
      return (
        <Play
          view={screen.view}
          me={me.user}
          hasOwnMahalla={!!me.mahallaCode}
          ownLink={me.mahallaLink}
          onCreateOwn={() => setScreen({ kind: "create" })}
        />
      );
  }
}
