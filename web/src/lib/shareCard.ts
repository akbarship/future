// 1080x1920 story card drawn on canvas. Same image goes to Telegram stories and Instagram stories.

export interface CardSpec {
  kicker: string; // small line on top
  title: string; // main headline, wraps
  big?: string; // huge number like "8/10"
  sub?: string; // line under big
  footer: string; // call to action
}

const W = 1080;
const H = 1920;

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

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

export async function drawCard(spec: CardSpec): Promise<Blob> {
  await Promise.all([document.fonts.load("800 80px Unbounded"), document.fonts.load("700 40px Manrope")]).catch(() => {});
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;

  // Sky
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#0B0820");
  g.addColorStop(0.55, "#2A1460");
  g.addColorStop(1, "#FF6B3D");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Stars
  const rnd = seeded(2027);
  for (let i = 0; i < 140; i++) {
    ctx.globalAlpha = 0.3 + rnd() * 0.7;
    ctx.fillStyle = "#FFF7E0";
    ctx.beginPath();
    ctx.arc(rnd() * W, rnd() * H * 0.7, rnd() * 3 + 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Planet 2027
  const pg = ctx.createRadialGradient(820, 300, 20, 820, 300, 190);
  pg.addColorStop(0, "#FFE27A");
  pg.addColorStop(1, "#FFB627");
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.arc(820, 300, 170, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2A1460";
  ctx.font = "800 64px Unbounded";
  ctx.textAlign = "center";
  ctx.fillText("2027", 820, 322);

  // Rocket
  ctx.font = "260px serif";
  ctx.save();
  ctx.translate(250, 520);
  ctx.fillText("🚀", 0, 0);
  ctx.restore();

  ctx.textAlign = "left";
  const x = 90;
  let y = 800;

  ctx.fillStyle = "#FFD23F";
  ctx.font = "700 44px Manrope";
  ctx.fillText(spec.kicker.toUpperCase(), x, y);
  y += 100;

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 88px Unbounded";
  for (const line of wrap(ctx, spec.title, W - 2 * x)) {
    ctx.fillText(line, x, y);
    y += 108;
  }

  if (spec.big) {
    y += 70;
    ctx.font = "800 260px Unbounded";
    ctx.fillStyle = "#FFD23F";
    ctx.fillText(spec.big, x - 10, y + 180);
    y += 260;
  }
  if (spec.sub) {
    y += 30;
    ctx.font = "700 52px Manrope";
    ctx.fillStyle = "#FFFFFF";
    for (const line of wrap(ctx, spec.sub, W - 2 * x)) {
      ctx.fillText(line, x, y);
      y += 66;
    }
  }

  // Footer pill
  const fy = H - 260;
  ctx.fillStyle = "rgba(11,8,32,0.85)";
  ctx.beginPath();
  ctx.roundRect(x, fy, W - 2 * x, 150, 75);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 46px Manrope";
  ctx.textAlign = "center";
  ctx.fillText(spec.footer, W / 2, fy + 92);

  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/png"));
}
