import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Always visible: the part of the sheet that peeks above the bottom edge. */
  peek: ReactNode;
  /** Shown under the peek once the sheet is pulled up. */
  children: ReactNode;
  /** Reports the peek height, so the page can size what sits above the sheet. */
  onPeekHeight?: (h: number) => void;
  /** Change this number to open the sheet and scroll its body into view. */
  jump?: number;
}

const OPEN_DISTANCE = 60; // px of pull that opens or closes the sheet
const FLICK_SPEED = 0.45; // px per ms that counts as a flick

/**
 * A bottom sheet with two resting points: peek and open.
 * Drag it with a finger or a mouse. When open, the body scrolls; pulling down from the top closes it.
 */
export function Sheet({ open, onOpenChange, peek, children, onPeekHeight, jump = 0 }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const peekRef = useRef<HTMLDivElement>(null);
  const [peekH, setPeekH] = useState(0);
  const [sheetH, setSheetH] = useState(0);
  const [drag, setDrag] = useState<number | null>(null); // finger offset while dragging
  const gesture = useRef<{ y: number; t: number; lastY: number; lastT: number; v: number; mode: "drag" | "scroll" | null; moved: boolean } | null>(null);
  const swallowClick = useRef(false);

  // Measure the peek and the sheet; both change with fonts, text and screen size.
  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => {
      const p = peekRef.current?.offsetHeight ?? 0;
      setPeekH(p);
      setSheetH(rootRef.current?.offsetHeight ?? 0);
      onPeekHeight?.(p);
    });
    if (peekRef.current) ro.observe(peekRef.current);
    if (rootRef.current) ro.observe(rootRef.current);
    return () => ro.disconnect();
  }, [onPeekHeight]);

  // A closed sheet always shows the top of its content.
  useEffect(() => {
    if (!open) scrollRef.current?.scrollTo({ top: 0 });
  }, [open]);

  useEffect(() => {
    if (!jump) return;
    onOpenChange(true);
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: peekRef.current?.offsetHeight ?? 0, behavior: "smooth" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onOpenChange(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  const closedY = Math.max(0, sheetH - peekH);
  const baseY = open ? 0 : closedY;

  function start(y: number) {
    gesture.current = { y, t: performance.now(), lastY: y, lastT: performance.now(), v: 0, mode: null, moved: false };
  }

  /** Returns true when the sheet takes the gesture, so the caller stops the page from scrolling. */
  function move(y: number): boolean {
    const g = gesture.current;
    if (!g) return false;
    const dy = y - g.y;
    if (g.mode === null) {
      const atTop = (scrollRef.current?.scrollTop ?? 0) <= 0;
      // Closed: every vertical move drags. Open: only a pull down from the very top drags.
      g.mode = !open || (atTop && dy > 0) ? "drag" : "scroll";
    }
    if (g.mode !== "drag") return false;
    const now = performance.now();
    if (now > g.lastT) g.v = (y - g.lastY) / (now - g.lastT);
    g.lastY = y;
    g.lastT = now;
    if (Math.abs(dy) > 6) g.moved = true;
    setDrag(dy);
    return true;
  }

  function end() {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.mode !== "drag") return;
    const dy = g.lastY - g.y;
    swallowClick.current = g.moved;
    setDrag(null);
    if (!open && (dy < -OPEN_DISTANCE || g.v < -FLICK_SPEED)) onOpenChange(true);
    else if (open && (dy > OPEN_DISTANCE || g.v > FLICK_SPEED)) onOpenChange(false);
  }

  // Touch: listeners must be non-passive so a sheet drag can stop the native scroll.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ts = (e: TouchEvent) => start(e.touches[0].clientY);
    const tm = (e: TouchEvent) => {
      if (move(e.touches[0].clientY) && e.cancelable) e.preventDefault();
    };
    const te = () => end();
    el.addEventListener("touchstart", ts, { passive: true });
    el.addEventListener("touchmove", tm, { passive: false });
    el.addEventListener("touchend", te);
    el.addEventListener("touchcancel", te);
    return () => {
      el.removeEventListener("touchstart", ts);
      el.removeEventListener("touchmove", tm);
      el.removeEventListener("touchend", te);
      el.removeEventListener("touchcancel", te);
    };
  });

  const offset = drag === null ? baseY : Math.min(closedY, Math.max(0, baseY + drag));

  return (
    <div
      ref={rootRef}
      className={`sheet${open ? " open" : ""}${drag !== null ? " dragging" : ""}`}
      style={{ transform: `translateY(${offset}px)`, visibility: sheetH ? undefined : "hidden" }}
      // Mouse drag (desktop Telegram, dev browser). Touch goes through the listeners above.
      onPointerDown={(e) => {
        if (e.pointerType !== "mouse" || e.button !== 0) return;
        start(e.clientY);
        const mm = (ev: PointerEvent) => move(ev.clientY);
        const mu = () => {
          end();
          window.removeEventListener("pointermove", mm);
          window.removeEventListener("pointerup", mu);
        };
        window.addEventListener("pointermove", mm);
        window.addEventListener("pointerup", mu);
      }}
      onClickCapture={(e) => {
        if (swallowClick.current) {
          swallowClick.current = false;
          e.stopPropagation();
          e.preventDefault();
        }
      }}
    >
      <div ref={scrollRef} className="sheet-scroll">
        <div ref={peekRef} className="sheet-peek">
          <button
            className="sheet-handle"
            aria-expanded={open}
            aria-label={open ? "Yopish" : "Ko'proq ko'rish"}
            onClick={() => onOpenChange(!open)}
          >
            <i />
          </button>
          {peek}
        </div>
        {children}
      </div>
    </div>
  );
}
