import { useState } from "react";
import { api } from "../lib/api";
import { drawCard, type CardSpec } from "../lib/shareCard";
import { canShareStory, haptic, openShare, saveImage, shareStory } from "../lib/tg";
import { Icon } from "./Icon";

interface Props {
  card: CardSpec;
  link: string;
  shareText: string;
  /** Label of the main button. */
  cta?: string;
  /** False hides the main "send" button, for places that already show it. */
  primary?: boolean;
}

/** Sends the link to Telegram chats, and makes the story picture for Telegram or Instagram. */
export function ShareActions({ card, link, shareText, cta = "Telegramda yuborish", primary = true }: Props) {
  const [busy, setBusy] = useState<"tg" | "ig" | null>(null);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      haptic.ok();
    } catch {
      setCopied(false);
    }
  }

  async function story(kind: "tg" | "ig") {
    haptic.tap();
    setBusy(kind);
    setErr(null);
    try {
      const { url } = await api.uploadCard(await drawCard(card));
      if (kind === "tg") {
        shareStory(url, shareText, link);
      } else {
        await copyLink();
        saveImage(url, "mahallam.png");
        setSaved(true);
      }
    } catch (e) {
      setErr(`Rasm tayyor bo'lmadi: ${(e as Error).message}. Qayta urinib ko'ring.`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="share">
      {primary && (
        <button className="btn btn-primary" disabled={!!busy} onClick={() => openShare(link, shareText)}>
          <Icon name="send" />
          {cta}
        </button>
      )}
      <div className="share-row">
        <button className="btn btn-line" disabled={!!busy} onClick={() => story("ig")}>
          <Icon name="image" />
          {busy === "ig" ? "Tayyorlanmoqda…" : "Instagram story"}
        </button>
        {canShareStory() && (
          <button className="btn btn-line" disabled={!!busy} onClick={() => story("tg")}>
            <Icon name="story" />
            {busy === "tg" ? "Tayyorlanmoqda…" : "Telegram story"}
          </button>
        )}
      </div>

      {saved && (
        <ol className="steps-list">
          <li>Instagram'da story oching va saqlangan rasmni tanlang.</li>
          <li>"Havola" stikerini qo'shing. Havola nusxalangan, uni qo'ying.</li>
        </ol>
      )}

      <button className="link-copy" onClick={copyLink}>
        <span>{link.replace("https://", "")}</span>
        <b>
          <Icon name={copied ? "check" : "copy"} size={16} />
          {copied ? "Nusxalandi" : "Nusxalash"}
        </b>
      </button>
      {err && <p className="error">{err}</p>}
    </div>
  );
}
