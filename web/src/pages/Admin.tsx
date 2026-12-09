// Admin panel. Opened with startapp=admin (or the bot's /admin) by an id in ADMIN_IDS; the server checks it again on every call.

import { useEffect, useState } from "react";
import { haptic, useBackButton } from "../lib/tg";
import { Icon } from "../components/Icon";
import type { Open } from "./admin/common";
import { Overview } from "./admin/Overview";
import { Mahallas } from "./admin/Mahallas";
import { MahallaDetail } from "./admin/MahallaDetail";
import { Reports } from "./admin/Reports";
import { Users } from "./admin/Users";
import { UserDetail } from "./admin/UserDetail";
import { Payments } from "./admin/Payments";
import { Sponsors } from "./admin/Sponsors";

type Tab = "overview" | "mahallas" | "reports" | "users" | "payments" | "sponsors";
type Detail = Parameters<Open>[0];

const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Umumiy" },
  { id: "mahallas", label: "Mahallalar" },
  { id: "reports", label: "Shikoyatlar" },
  { id: "users", label: "Foydalanuvchilar" },
  { id: "payments", label: "To'lovlar" },
  { id: "sponsors", label: "Homiylar" },
];

export function Admin({ onExit }: { onExit: () => void }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [stack, setStack] = useState<Detail[]>([]); // drill-down: mahalla and user pages opened from lists
  const detail = stack[stack.length - 1];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab, stack.length]);

  // Back closes the open detail; on a tab it leaves the panel for the normal screen.
  useBackButton(true, () => (stack.length ? setStack((s) => s.slice(0, -1)) : onExit()));

  const open: Open = (to) => {
    haptic.tap();
    setStack((s) => [...s, to]);
  };

  function pick(t: Tab) {
    haptic.tap();
    setTab(t);
    setStack([]);
  }

  return (
    <div className="admin">
      <nav className="tabs tabs-scroll" role="tablist" aria-label="Admin panel">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id && !detail} className={`tab${tab === t.id ? " on" : ""}`} onClick={() => pick(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      <main className="page admin-body">
        {detail ? (
          <>
            <button className="btn-quiet admin-back" onClick={() => setStack((s) => s.slice(0, -1))}>
              <Icon name="back" size={18} />
              Orqaga
            </button>
            {detail.kind === "mahalla" ? (
              <MahallaDetail key={detail.code} code={detail.code} open={open} />
            ) : (
              <UserDetail key={detail.id} id={detail.id} open={open} />
            )}
          </>
        ) : (
          <>
            {tab === "overview" && <Overview />}
            {tab === "mahallas" && <Mahallas open={open} />}
            {tab === "reports" && <Reports open={open} />}
            {tab === "users" && <Users open={open} />}
            {tab === "payments" && <Payments />}
            {tab === "sponsors" && <Sponsors />}
          </>
        )}
      </main>
    </div>
  );
}
