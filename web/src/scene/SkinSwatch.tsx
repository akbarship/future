// A small picture of one skin for the skin picker: one house and a piece of the skin's frame, seen from above.

import type { Town } from "../../../shared/town";
import { framePiece, ground, house, type Ctx } from "./iso/builders";
import { boundsOf, type Item } from "./iso/shapes";
import { paletteFor } from "./palettes";
import { ShapeEl } from "./TownSvg";

// Three tiles square, with a road down the right-hand column so the skin's road motif shows.
const PATCH = { size: 3, roads: [0, 1, 2].map((y) => ({ x: 2, y })) } as unknown as Town;

export function SkinSwatch({ skin }: { skin: string }) {
  const ctx: Ctx = { pal: paletteFor(skin), mode: "card" };
  const floor = ground(ctx, PATCH);
  const items: Item[] = [...framePiece(ctx), house(ctx, { x: 1, y: 1 }, 11, "nextdoor", { kind: "owner" })].sort((a, b) => a.depth - b.depth);
  const [x0, y0, x1, y1] = boundsOf([...floor, ...items.flatMap((i) => i.shapes)]);
  const pad = 4;
  return (
    <svg viewBox={`${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`} xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <rect x={x0 - 200} y={y0 - 200} width={x1 - x0 + 400} height={y1 - y0 + 400} fill={ctx.pal.sky[1]} />
      {floor.map((s, i) => (
        <ShapeEl key={i} s={s} />
      ))}
      {items.map((it, i) => (
        <g key={i}>
          {it.shapes.map((s, j) => (
            <ShapeEl key={j} s={s} />
          ))}
        </g>
      ))}
    </svg>
  );
}
