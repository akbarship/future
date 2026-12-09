import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { settler } from "../web/src/scene/iso/settle";

describe("settler (wheel zoom ends without a pointerup)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("fires once, a quiet spell after the last poke", () => {
    const done = vi.fn();
    const s = settler(150, done);
    for (let i = 0; i < 5; i++) {
      s.poke();
      vi.advanceTimersByTime(100);
    }
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(50);
    expect(done).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("does not fire after cancel", () => {
    const done = vi.fn();
    const s = settler(150, done);
    s.poke();
    s.cancel();
    vi.advanceTimersByTime(1000);
    expect(done).not.toHaveBeenCalled();
  });
});
