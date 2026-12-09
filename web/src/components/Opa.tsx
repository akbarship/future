import type { ReactNode } from "react";

/** Bashorat opa speech bubble. Swap the emoji for the AI character art once the reference sheet exists. */
export function Opa({ children }: { children: ReactNode }) {
  return (
    <div className="opa">
      <div className="opa-face" aria-hidden>
        🔮
      </div>
      <div className="opa-bubble">
        <b>Bashorat opa</b>
        <p>{children}</p>
      </div>
    </div>
  );
}
