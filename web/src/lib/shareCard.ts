// 1080x1920 story card drawn on canvas. The same image goes to Telegram stories and Instagram stories.
// The mahalla itself is the picture: the town map is rendered to SVG (card mode: no text, no animation,
// no photos) and painted under the text.

import { createElement } from "react";
import { APP_NAME } from "../../../shared/brand";
import type { TierId } from "../../../shared/score";
import { buildTown, type Scene } from "../scene/iso/buildTown";
import { focusOn, type View } from "../scene/iso/camera";
import { P, TW } from "../scene/iso/project";
import { paletteFor } from "../scene/palettes";
import { TownSvg } from "../scene/TownSvg";

export interface CardScene {
  code: string;
  owner: string; // name under the owner's hovli
  crowd: Record<TierId, number>;
  skin: string;
  me?: { tier: TierId; slot: number }; // a friend's card: their house is marked and framed with the hovli
}

export interface CardSpec {
  title: string; // main headline, wraps
  big?: string; // large figure like "8/10"
  sub?: string; // line under the headline
  footer: string; // what to do next
  scene: CardScene;
}

const W = 1080;
const H = 1920;
const SCENE_FY = 0.64; // the town sits below the headline and above the footer

/** Camera for the card: the hovli with the two closest bands, or the hovli and the friend's house together. */
export function cardView(scene: Scene, kind: "owner" | "friend"): View {
  const street = scene.town.bands.street;
  const homeW = (2 * (street.start + street.rings) + 2) * TW;
  const lim = { bounds: scene.bounds, minW: TW * 4, maxW: Infinity, aspect: H / W };
  const mine = kind === "friend" ? scene.items.find((i) => i.hit?.kind === "house" && i.hit.me)?.anchor : undefined;
  if (!mine) return focusOn(scene.home, homeW * 0.8, W, H, lim, SCENE_FY);
  const [ax, ay] = scene.home;
  const [bx, by] = mine;
  // wide enough for both, with room around them; tall enough for both inside the town's half of the card
  const w = Math.max(homeW * 0.7, Math.abs(ax - bx) * 1.5 + 4 * TW, (Math.abs(ay - by) + 4 * TW) * 2.4 * (W / H));
  return focusOn([(ax + bx) / 2, (ay + by) / 2], w, W, H, lim, SCENE_FY);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Rasmni tayyorlab bo'lmadi"));
    img.src = src;
  });
}

async function sceneImage(card: CardScene): Promise<{ img: HTMLImageElement; name: [number, number] }> {
  // Loaded on demand: only people who share need the static renderer.
  const { renderToStaticMarkup } = await import("react-dom/server");
  const scene = buildTown({ code: card.code, crowd: card.crowd, skin: card.skin, mode: "card", owner: card.owner, me: card.me });
  const view = cardView(scene, card.me ? "friend" : "owner");
  const markup = renderToStaticMarkup(createElement(TownSvg, { scene, view, skin: card.skin, width: W, height: H }));
  // The owner's name goes just in front of the hovli's gate.
  const c = scene.town.centre;
  const [gx, gy] = P(c + 2, c + 2);
  const name: [number, number] = [((gx - view.x) * W) / view.w, ((gy - view.y) * H) / view.h + 56];
  return { img: await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`), name };
}

export async function drawCard(spec: CardSpec): Promise<Blob> {
  await Promise.all([document.fonts.load("800 80px Unbounded"), document.fonts.load("700 40px Manrope")]).catch(() => {});
  const pal = paletteFor(spec.scene.skin);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;

  // The town map is the whole background, sky included.
  ctx.fillStyle = pal.sky[0];
  ctx.fillRect(0, 0, W, H);
  const scene = await sceneImage(spec.scene);
  ctx.drawImage(scene.img, 0, 0, W, H);

  const x = 84;
  let y = 300;

  ctx.textAlign = "left";
  ctx.fillStyle = pal.light;
  ctx.font = "800 34px Unbounded";
  ctx.fillText(APP_NAME, x, y - 86);

  ctx.fillStyle = pal.snow;
  ctx.font = "800 68px Unbounded";
  for (const line of wrap(ctx, spec.title, W - 2 * x)) {
    ctx.fillText(line, x, y);
    y += 86;
  }

  if (spec.big) {
    ctx.font = "800 150px Unbounded";
    ctx.fillStyle = pal.light;
    ctx.fillText(spec.big, x - 6, y + 112);
    y += 170;
  }
  if (spec.sub) {
    ctx.font = "700 40px Manrope";
    ctx.fillStyle = pal.snow;
    for (const line of wrap(ctx, spec.sub, W - 2 * x)) {
      ctx.fillText(line, x, y + 10);
      y += 54;
    }
  }

  // Owner's name on a dark label in front of their hovli.
  const ownerName = spec.scene.owner.trim().split(/\s+/)[0].slice(0, 14);
  ctx.textAlign = "center";
  ctx.font = "800 32px Unbounded";
  const [nx, ny] = scene.name;
  const nw = ctx.measureText(ownerName).width + 44;
  ctx.fillStyle = "rgba(10, 14, 41, 0.72)";
  ctx.beginPath();
  ctx.roundRect(nx - nw / 2, ny - 40, nw, 58, 29);
  ctx.fill();
  ctx.fillStyle = pal.snow;
  ctx.fillText(ownerName, nx, ny);

  // What to do next.
  const fy = H - 196;
  ctx.fillStyle = pal.sky[0];
  ctx.beginPath();
  ctx.roundRect(x, fy, W - 2 * x, 112, 28);
  ctx.fill();
  ctx.fillStyle = pal.snow;
  ctx.font = "700 40px Manrope";
  ctx.fillText(spec.footer, W / 2, fy + 70);

  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/png"));
}
