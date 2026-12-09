import { useState } from "react";
import { api } from "../lib/api";
import { drawCard, type CardSpec } from "../lib/shareCard";
import { canShareStory, haptic, openShare, saveImage, shareStory } from "../lib/tg";

interface Props {
  card: CardSpec;
  link: string;
  shareText: string;
}

/** Story card (Telegram story or saved for Instagram) + Telegram share. */
export function ShareActions({ card, link, shareText }: Props) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function cardUrl(): Promise<string> {
    const png = await drawCard(card);
    const { url } = await api.uploadCard(png);
    return url;
  }

  async function run(kind: "tg-story" | "save") {
    haptic.tap();
    setBusy(true);
    setErr(null);
    try {
      const url = await cardUrl();
      if (kind === "tg-story" && canShareStory()) shareStory(url, shareText, link);
      else saveImage(url, "kelajagim-2027.png");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="share">
      <button className="btn primary" disabled={busy} onClick={() => openShare(link, shareText)}>
        Telegramda yuborish
      </button>
      <div className="row">
        {canShareStory() && (
          <button className="btn" disabled={busy} onClick={() => run("tg-story")}>
            Telegram story
          </button>
        )}
        <button className="btn" disabled={busy} onClick={() => run("save")}>
          {busy ? "Tayyorlanmoqda…" : "Instagram story uchun rasm"}
        </button>
      </div>
      <p className="hint">Instagram'da rasmga "Link" stikeri qo'shing va havolani joylang.</p>
      <button
        className="link-copy"
        onClick={() => {
          navigator.clipboard?.writeText(link);
          haptic.ok();
        }}
      >
        {link} <b>Nusxa</b>
      </button>
      {err && <p className="error">{err}</p>}
    </div>
  );
}
