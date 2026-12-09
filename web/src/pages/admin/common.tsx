// Small pieces shared by the admin tabs: loading state, actions with confirmation, search, dates.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { confirmAction, haptic } from "../../lib/tg";
import { Icon } from "../../components/Icon";

export type Open = (to: { kind: "mahalla"; code: string } | { kind: "user"; id: number }) => void;

/** Loads data on mount and whenever `deps` change; `reload` refetches without clearing what is shown. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const seq = useRef(0);
  const run = useCallback(load, deps);

  const reload = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const d = await run();
      if (mine === seq.current) {
        setData(d);
        setErr(null);
      }
    } catch (e) {
      if (mine === seq.current) setErr((e as Error).message);
    }
  }, [run]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, err, reload, setData };
}

/** Runs an admin action: optional confirmation, a busy flag, haptics, and an error line. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = useCallback(async (fn: () => Promise<unknown>, confirm?: string) => {
    if (confirm && !(await confirmAction(confirm))) return false;
    haptic.tap();
    setBusy(true);
    setErr(null);
    try {
      await fn();
      haptic.ok();
      return true;
    } catch (e) {
      haptic.bad();
      setErr((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, err, run };
}

/** Text input that reports its value after the user stops typing. */
export function SearchBox({ placeholder, onSearch }: { placeholder: string; onSearch: (q: string) => void }) {
  const [value, setValue] = useState("");
  const cb = useRef(onSearch);
  cb.current = onSearch;
  useEffect(() => {
    const t = setTimeout(() => cb.current(value.trim()), 350);
    return () => clearTimeout(t);
  }, [value]);
  return (
    <label className="admin-search">
      <Icon name="search" size={18} />
      <input type="search" value={value} placeholder={placeholder} onChange={(e) => setValue(e.target.value)} enterKeyHint="search" />
    </label>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Date and time in Tashkent time, e.g. "09.12.2026 14:05". */
export function fmtDate(sec: number): string {
  const d = new Date((sec + 5 * 3600) * 1000);
  return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function fmtNum(n: number): string {
  return n.toLocaleString("ru-RU");
}

export function who(u: { name: string; username: string | null }): string {
  return u.username ? `${u.name} · @${u.username}` : u.name;
}

export function ErrorLine({ err }: { err: string | null }) {
  return err ? <p className="error">{err}</p> : null;
}

export function Badge({ tone = "muted", children }: { tone?: "muted" | "warn" | "bad" | "ok"; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

/** List with a "Yana" button that appends the next page. */
export function usePaged<T>(load: (offset: number) => Promise<{ items: T[]; more: boolean }>, deps: unknown[]) {
  const first = useLoad(() => load(0), deps);
  const [extra, setExtra] = useState<T[]>([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setExtra([]);
    setMore(first.data?.more ?? false);
  }, [first.data]);

  const items = first.data ? [...first.data.items, ...extra] : null;

  async function loadMore() {
    if (!items) return;
    setBusy(true);
    try {
      const page = await load(items.length);
      setExtra((e) => [...e, ...page.items]);
      setMore(page.more);
    } finally {
      setBusy(false);
    }
  }

  const reload = async () => {
    setExtra([]);
    await first.reload();
  };

  return { items, err: first.err, more, busy, loadMore, reload };
}

export function MoreButton({ show, busy, onClick }: { show: boolean; busy: boolean; onClick: () => void }) {
  if (!show) return null;
  return (
    <button className="btn-quiet wide" disabled={busy} onClick={onClick}>
      Yana
    </button>
  );
}
