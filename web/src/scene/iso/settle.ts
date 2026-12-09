/** Calls `done` once, `ms` after the last poke. For gestures with no end event, like wheel zoom. */
export function settler(ms: number, done: () => void) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  return {
    poke() {
      cancel();
      timer = setTimeout(() => {
        timer = null;
        done();
      }, ms);
    },
    cancel,
  };
}
