// The explorable town map: drag to pan, pinch or wheel to zoom, tap a house to see who lives there.
// During a gesture only a CSS transform moves (no React render per frame); the view is committed
// to state on a short throttle and when the gesture ends.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { tierLabel, TIERS, type TierId } from "../../../shared/score";
import { Icon } from "../components/Icon";
import { haptic } from "../lib/tg";
import { buildTown } from "./iso/buildTown";
import { clampView, fitView, focusOn, panBy, zoomAt, type Limits, type View } from "./iso/camera";
import { TW } from "./iso/project";
import { settler } from "./iso/settle";
import type { Hit, Item } from "./iso/shapes";
import { paletteFor } from "./palettes";
import { hitKey, TownSvg } from "./TownSvg";

export interface NamedHouse {
  tier: TierId;
  slot: number;
  name: string;
  photo: string | null;
  score10: number;
}

interface Props {
  code: string;
  owner: { name: string };
  crowd: Record<TierId, number>;
  skin: string;
  mode: "live" | "still";
  named?: NamedHouse[]; // the owner's view: every neighbour with a name
  me?: NamedHouse; // a friend's view: their own house
  arriving?: boolean; // the friend just moved in: glide to their plot, then drop the house in
  insets?: { top: number; bottom: number }; // px covered by a header or the bottom sheet
  controls?: boolean; // "Mening hovlim" and zoom buttons
  className?: string;
}

const TAP_PX = 8;
const DOUBLE_MS = 300;
const LOD_TILE_PX = 22; // below this tile width on screen, houses draw as plain blocks
const CULL_MARGIN = 0.5; // items this far outside the view stay mounted, so a pan rarely needs a re-render
const COMMIT_MS = 160;
const HINT_KEY = "mh-map-hint";

const reducedMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export function TownMap({ code, owner, crowd, skin, mode, named, me, arriving, insets, controls, className }: Props) {
  const crowdKey = TIERS.map((t) => crowd[t.id] ?? 0).join(",");
  const scene = useMemo(
    () => buildTown({ code, crowd, skin, mode, owner: owner.name, me: me ? { tier: me.tier, slot: me.slot } : undefined }),
    // crowd is compared by value
    [code, crowdKey, skin, mode, owner.name, me?.tier, me?.slot],
  );
  const pal = paletteFor(skin);
  const live = mode === "live";
  const top = insets?.top ?? 0;
  const bottom = insets?.bottom ?? 0;

  const boxRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ vw: number; vh: number } | null>(null);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => el.clientWidth > 0 && el.clientHeight > 0 && setSize({ vw: el.clientWidth, vh: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geo = useMemo(() => {
    if (!size) return null;
    const { vw, vh } = size;
    const fit = fitView(scene.bounds, vw, vh, { top, bottom });
    const street = scene.town.bands.street;
    const homeW = (2 * (street.start + street.rings) + 2) * TW; // the hovli with the nextdoor and street bands
    const lim: Limits = { bounds: scene.bounds, minW: homeW / 4, maxW: Math.max(fit.w, homeW), aspect: vh / vw };
    const fy = Math.min(0.6, (top + (vh - top - bottom) * 0.5) / vh);
    return { vw, vh, lim, homeW, fy, home: focusOn(scene.home, homeW, vw, vh, lim, fy) };
  }, [size, scene, top, bottom]);

  const mineItem = useMemo(() => scene.items.find((i) => i.hit?.kind === "house" && i.hit.me), [scene]);
  const [phase, setPhase] = useState<"idle" | "waiting" | "landed">(arriving && me ? "waiting" : "idle");

  // ---------- view state ----------
  const [view, setView] = useState<View | null>(null);
  const base = useRef<View | null>(null); // the view the SVG was rendered with
  const cur = useRef<View | null>(null); // the view on screen right now
  const commitTimer = useRef<number | null>(null);
  const anim = useRef<number | null>(null);

  // Until the viewer moves the camera, it follows home (the sheet's height arrives a moment late).
  // After that, a screen or town change only keeps the view valid.
  const touched = useRef(false);
  const following = !(arriving && me); // a friend moving in is flown by the arrival below
  useEffect(() => {
    if (!geo) return;
    setView((v) => (!v || !live || (following && !touched.current) ? geo.home : clampView({ ...v, h: v.w * geo.lim.aspect }, geo.lim)));
  }, [geo, live, following]);

  useLayoutEffect(() => {
    base.current = view;
    cur.current = view;
    if (layerRef.current) layerRef.current.style.transform = "";
  }, [view]);

  function show(v: View) {
    cur.current = v;
    const b = base.current;
    const layer = layerRef.current;
    if (!b || !layer || !geo) return;
    const a = b.w / v.w;
    const tx = ((b.x - v.x) * geo.vw) / v.w;
    const ty = ((b.y - v.y) * geo.vh) / v.h;
    layer.style.transform = `translate(${tx}px, ${ty}px) scale(${a})`;
    moving(true);
    // Re-render only when the view leaves what was drawn, or the zoom changed enough to blur or change detail.
    const covered =
      v.x >= b.x - b.w * CULL_MARGIN && v.x + v.w <= b.x + b.w * (1 + CULL_MARGIN) && v.y >= b.y - b.h * CULL_MARGIN && v.y + v.h <= b.y + b.h * (1 + CULL_MARGIN);
    if (covered && a > 0.7 && a < 1.6) return;
    if (commitTimer.current === null) {
      commitTimer.current = window.setTimeout(() => {
        commitTimer.current = null;
        if (cur.current) setView(cur.current);
      }, COMMIT_MS);
    }
  }

  /** While the camera moves, animations pause: they would repaint the whole moving layer every frame. */
  function moving(on: boolean) {
    const box = boxRef.current;
    if (!box || box.classList.contains("town-moving") === on) return;
    box.classList.toggle("town-moving", on);
    for (const svg of box.querySelectorAll("svg")) {
      if (on) svg.pauseAnimations();
      else svg.unpauseAnimations();
    }
  }

  function commit() {
    moving(false);
    if (commitTimer.current !== null) {
      clearTimeout(commitTimer.current);
      commitTimer.current = null;
    }
    if (cur.current) setView(cur.current);
  }

  function stopAnim() {
    touched.current = true;
    if (anim.current !== null) cancelAnimationFrame(anim.current);
    anim.current = null;
  }

  function glide(to: View, ms = 450, done?: () => void) {
    stopAnim();
    touched.current = true;
    const from = cur.current;
    if (!from || reducedMotion()) {
      cur.current = to;
      setView(to);
      done?.();
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      const k = ease(t);
      const w = from.w + (to.w - from.w) * k;
      show({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, w, h: w * (to.h / to.w) });
      if (t < 1) anim.current = requestAnimationFrame(step);
      else {
        anim.current = null;
        cur.current = to;
        commit();
        done?.();
      }
    };
    anim.current = requestAnimationFrame(step);
  }

  // ---------- the friend moving in ----------
  useEffect(() => {
    if (phase !== "waiting" || !geo || !view || !mineItem?.anchor) return;
    const target = focusOn(mineItem.anchor, geo.homeW * 0.6, geo.vw, geo.vh, geo.lim, geo.fy);
    if (reducedMotion()) {
      setView(target);
      setPhase("landed");
      return;
    }
    const t = window.setTimeout(() => glide(target, 1200, () => setPhase("landed")), 450);
    return () => clearTimeout(t);
    // run once the first view is on screen
  }, [phase, geo, view === null, mineItem]);

  // ---------- taps and the bubble ----------
  const [sel, setSel] = useState<Hit | null>(null);
  const selItem: Item | undefined = sel ? scene.items.find((i) => i.hit && hitKey(i.hit) === hitKey(sel)) : undefined;

  function bubbleText(h: Hit): [string, string] | null {
    if (h.kind === "owner") return [owner.name, ""];
    if (h.kind !== "house") return null;
    if (h.me && me) return [me.name, `${tierLabel(h.tier)} · ${me.score10}/10`];
    const n = named?.find((f) => f.tier === h.tier && f.slot === h.slot);
    if (n) return [n.name, `${tierLabel(h.tier)} · ${n.score10}/10`];
    return ["Qo'shni", ""];
  }

  function tap(key: string | null) {
    const it = key ? scene.items.find((i) => i.hit && hitKey(i.hit) === key) : undefined;
    if (it?.hit && bubbleText(it.hit)) {
      haptic.tap();
      setSel(it.hit);
    } else setSel(null);
  }

  // ---------- gestures ----------
  const [hint, setHint] = useState(() => live && typeof localStorage !== "undefined" && !localStorage.getItem(HINT_KEY));
  const g = useRef({
    pts: new Map<number, { x: number; y: number }>(),
    moved: 0,
    downHit: null as string | null,
    pinch: null as null | { d: number; mx: number; my: number; view: View },
    lastTap: { t: 0, x: 0, y: 0 },
  });

  function local(e: { clientX: number; clientY: number }) {
    const r = boxRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function firstGesture() {
    if (!hint) return;
    setHint(false);
    try {
      localStorage.setItem(HINT_KEY, "1");
    } catch {
      /* private mode */
    }
  }

  function onDown(e: RPointerEvent<HTMLDivElement>) {
    if (!live || !geo) return;
    if ((e.target as Element).closest(".town-ui")) return;
    stopAnim();
    boxRef.current?.setPointerCapture(e.pointerId);
    const s = g.current;
    const p = local(e);
    s.pts.set(e.pointerId, p);
    if (s.pts.size === 1) {
      s.moved = 0;
      s.downHit = (e.target as Element).closest("[data-hit]")?.getAttribute("data-hit") ?? null;
    }
    if (s.pts.size === 2 && cur.current) {
      const [a, b] = [...s.pts.values()];
      s.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, view: cur.current };
      s.moved = TAP_PX; // a pinch is never a tap
    }
  }

  function onMove(e: RPointerEvent<HTMLDivElement>) {
    const s = g.current;
    const prev = s.pts.get(e.pointerId);
    if (!prev || !geo || !cur.current) return;
    const p = local(e);
    s.pts.set(e.pointerId, p);
    if (s.pinch && s.pts.size >= 2) {
      const [a, b] = [...s.pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const z = zoomAt(s.pinch.view, d / s.pinch.d, s.pinch.mx, s.pinch.my, geo.vw, geo.vh, geo.lim);
      show(panBy(z, mx - s.pinch.mx, my - s.pinch.my, geo.vw, geo.vh, geo.lim));
      firstGesture();
      return;
    }
    const dx = p.x - prev.x, dy = p.y - prev.y;
    s.moved += Math.abs(dx) + Math.abs(dy);
    if (s.moved < TAP_PX) return;
    show(panBy(cur.current, dx, dy, geo.vw, geo.vh, geo.lim));
    firstGesture();
  }

  function onUp(e: RPointerEvent<HTMLDivElement>) {
    const s = g.current;
    if (!s.pts.has(e.pointerId)) return;
    s.pts.delete(e.pointerId);
    if (s.pts.size < 2) s.pinch = null;
    if (s.pts.size > 0) return;
    if (s.moved >= TAP_PX) {
      commit();
      return;
    }
    if (e.type === "pointercancel" || !geo || !cur.current) return;
    const p = local(e);
    const now = performance.now();
    const lt = s.lastTap;
    if (now - lt.t < DOUBLE_MS && Math.hypot(p.x - lt.x, p.y - lt.y) < 30) {
      s.lastTap = { t: 0, x: 0, y: 0 };
      const zoomedIn = cur.current.w < geo.homeW * 0.7;
      glide(zoomedIn ? geo.home : zoomAt(cur.current, 2.2, p.x, p.y, geo.vw, geo.vh, geo.lim));
      firstGesture();
      return;
    }
    s.lastTap = { t: now, x: p.x, y: p.y };
    tap(s.downHit);
  }

  // Wheel zoom needs a non-passive listener.
  useEffect(() => {
    const el = boxRef.current;
    if (!el || !live || !geo) return;
    // A wheel has no end event: commit once it goes quiet, or animations stay paused.
    const settle = settler(150, commit);
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!cur.current) return;
      stopAnim();
      const p = local(e);
      show(zoomAt(cur.current, Math.exp(-e.deltaY * 0.0015), p.x, p.y, geo.vw, geo.vh, geo.lim));
      settle.poke();
      firstGesture();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      settle.cancel();
      el.removeEventListener("wheel", onWheel);
    };
  }, [live, geo, hint]);

  useEffect(() => () => {
    stopAnim();
    if (commitTimer.current !== null) clearTimeout(commitTimer.current);
  }, []);

  function zoomBy(f: number) {
    if (!geo || !cur.current) return;
    haptic.tap();
    glide(zoomAt(cur.current, f, geo.vw / 2, geo.vh * geo.fy, geo.vw, geo.vh, geo.lim), 260);
  }

  // ---------- render ----------
  const flakes = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        left: (i * 37) % 100,
        dur: 7 + ((i * 13) % 9),
        delay: -((i * 7) % 15),
        size: 1.5 + ((i * 5) % 3),
      })),
    [],
  );

  let content = null;
  if (view && geo) {
    const mx = view.w * CULL_MARGIN, my = view.h * CULL_MARGIN;
    const visible = (it: Item) => it.box[2] >= view.x - mx && it.box[0] <= view.x + view.w + mx && it.box[3] >= view.y - my && it.box[1] <= view.y + view.h + my;
    const lod = (TW * geo.vw) / view.w < LOD_TILE_PX;
    const text = sel && selItem?.anchor ? bubbleText(sel) : null;
    const animate = !reducedMotion();
    const common = {
      scene,
      view,
      skin,
      animate,
      lod,
      visible,
      hidden: (h: Hit) => phase === "waiting" && h.kind === "house" && !!h.me,
      classFor: (h: Hit) => (h.kind === "house" && h.me ? (phase === "landed" && arriving ? "town-drop town-me" : "town-me") : undefined),
    };
    const bubble = text && selItem?.anchor && <Bubble at={selItem.anchor} scale={view.w / geo.vw} title={text[0]} sub={text[1]} />;
    content = animate ? (
      <>
        <TownSvg {...common} layer="still" className="town-still" />
        <TownSvg {...common} layer="motion" className="town-motion">
          {bubble}
        </TownSvg>
      </>
    ) : (
      <TownSvg {...common}>{bubble}</TownSvg>
    );
  }

  return (
    <div
      ref={boxRef}
      className={`town${live ? " town-live" : ""}${className ? ` ${className}` : ""}`}
      style={{ background: pal.sky[0] }}
      role="img"
      aria-label={`${owner.name} mahallasi`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <div ref={layerRef} className="town-layer">
        {content}
      </div>
      <div className="town-snow" aria-hidden>
        {flakes.map((f, i) => (
          <i key={i} style={{ left: `${f.left}%`, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s`, width: f.size, height: f.size }} />
        ))}
      </div>
      {live && hint && <div className="town-hint town-ui">Suring va kattalashtiring</div>}
      {live && controls && geo && (
        <div className="town-ctrl town-ui" style={{ bottom: bottom + 12 }}>
          <button className="town-btn town-home" onClick={() => (haptic.tap(), glide(geo.home))}>
            <Icon name="home" size={18} />
            Mening hovlim
          </button>
          <span className="town-zoom">
            <button className="town-btn" aria-label="Yaqinlashtirish" onClick={() => zoomBy(1.6)}>
              <Icon name="plus" size={18} />
            </button>
            <button className="town-btn" aria-label="Uzoqlashtirish" onClick={() => zoomBy(1 / 1.6)}>
              <Icon name="minus" size={18} />
            </button>
          </span>
        </div>
      )}
    </div>
  );
}

/** Name bubble above a house. Drawn in screen pixels, so it stays readable at any zoom. */
function Bubble({ at, scale, title, sub }: { at: [number, number]; scale: number; title: string; sub: string }) {
  const w = Math.max(title.length * 8.4, sub.length * 6.4) + 26;
  const h = sub ? 40 : 26;
  return (
    <g className="town-bubble" transform={`translate(${at[0]} ${at[1]}) scale(${scale})`}>
      <path
        d={`M${-w / 2 + 9},${-h - 8} h${w - 18} a9,9 0 0 1 9,9 v${h - 18} a9,9 0 0 1 -9,9 h${-(w / 2 - 15)} l-6,7 l-6,-7 h${-(w / 2 - 15)} a9,9 0 0 1 -9,-9 v${-(h - 18)} a9,9 0 0 1 9,-9 z`}
        fill="#fdf6ea"
        stroke="#ffc56e"
        strokeWidth={1.5}
      />
      <text x={0} y={sub ? -h + 9 : -h + 11} textAnchor="middle" fontFamily="Unbounded, system-ui, sans-serif" fontWeight={700} fontSize={12} fill="#1a1f4f">
        {title}
      </text>
      {sub && (
        <text x={0} y={-h + 25} textAnchor="middle" fontFamily="Manrope, system-ui, sans-serif" fontWeight={700} fontSize={10.5} fill="#5c6399">
          {sub}
        </text>
      )}
    </g>
  );
}
