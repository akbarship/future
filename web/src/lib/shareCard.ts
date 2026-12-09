// 1080x1920 story card drawn on canvas. The same image goes to Telegram stories and Instagram stories.
// The mahalla itself is the picture: the scene is rendered to SVG and painted under the text.

import { createElement } from "react";
import { APP_NAME } from "../../../shared/brand";
import type { TierId } from "../../../shared/score";
import { MahallaScene, SCENE_H, SCENE_W, type SceneHouse } from "../scene/MahallaScene";
import { paletteFor } from "../scene/palettes";

export interface CardScene {
  owner: string; // name under the owner's house
  houses: SceneHouse[];
  count?: number;
  overflow?: Partial<Record<TierId, number>>;
  skin: string;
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
const SCENE_TOP = 420; // keeps the houses clear of the story UI at the top and bottom
const SCALE = W / SCENE_W;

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

async function sceneImage(scene: CardScene): Promise<HTMLImageElement> {
  // Loaded on demand: only people who share need the static renderer.
  const { renderToStaticMarkup } = await import("react-dom/server");
  const markup = renderToStaticMarkup(
    createElement(MahallaScene, {
      owner: { name: scene.owner, photo: null },
      houses: scene.houses,
      count: scene.count,
      overflow: scene.overflow,
      skin: scene.skin,
      mode: "card",
    }),
  ).replace("<svg ", `<svg width="${W}" height="${Math.round(SCENE_H * SCALE)}" `);
  return loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`);
}

export async function drawCard(spec: CardSpec): Promise<Blob> {
  await Promise.all([document.fonts.load("800 80px Unbounded"), document.fonts.load("700 40px Manrope")]).catch(() => {});
  const pal = paletteFor(spec.scene.skin);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;

  // Sky above the scene, snow below it, so the picture runs edge to edge.
  ctx.fillStyle = pal.sky[0];
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = pal.ground[3];
  ctx.fillRect(0, SCENE_TOP + SCENE_H * SCALE - 4, W, H);
  ctx.drawImage(await sceneImage(spec.scene), 0, SCENE_TOP, W, SCENE_H * SCALE);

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

  // Owner's name under their house.
  ctx.textAlign = "center";
  ctx.fillStyle = pal.snow;
  ctx.font = "800 32px Unbounded";
  ctx.fillText(spec.scene.owner.trim().split(/\s+/)[0].slice(0, 14), W / 2, SCENE_TOP + 454 * SCALE);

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
