// Thin wrapper over window.Telegram.WebApp. Every call is safe outside Telegram (dev in a browser).

import { useEffect, useRef } from "react";
import { APP_NAME } from "../../../shared/brand";

interface WebApp {
  initData: string;
  initDataUnsafe: { start_param?: string; user?: { id: number; first_name: string } };
  version: string;
  ready(): void;
  expand(): void;
  setHeaderColor?(c: string): void;
  setBackgroundColor?(c: string): void;
  openTelegramLink(url: string): void;
  openLink(url: string): void;
  openInvoice?(url: string, cb: (status: "paid" | "cancelled" | "failed" | "pending") => void): void;
  shareToStory?(mediaUrl: string, params?: { text?: string; widget_link?: { url: string; name?: string } }): void;
  downloadFile?(params: { url: string; file_name: string }, cb?: (accepted: boolean) => void): void;
  isVersionAtLeast?(v: string): boolean;
  disableVerticalSwipes?(): void;
  showConfirm?(message: string, cb: (ok: boolean) => void): void;
  BackButton?: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
  HapticFeedback?: {
    impactOccurred(style: "light" | "medium" | "heavy" | "rigid" | "soft"): void;
    notificationOccurred(type: "error" | "success" | "warning"): void;
    selectionChanged(): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp: WebApp };
  }
}

export const webApp: WebApp | undefined = window.Telegram?.WebApp?.initData ? window.Telegram.WebApp : undefined;

export function initTelegram() {
  if (!webApp) return;
  webApp.ready();
  webApp.expand();
  webApp.setHeaderColor?.("#0a0e29");
  webApp.setBackgroundColor?.("#12163a");
  // Dragging the dashboard sheet down must not close the Mini App (Bot API 7.7+).
  if (webApp.isVersionAtLeast?.("7.7")) webApp.disableVerticalSwipes?.();
}

/** Shows Telegram's back button while `active`; outside Telegram it does nothing. */
export function useBackButton(active: boolean, onBack: () => void) {
  const handler = useRef(onBack);
  handler.current = onBack;
  useEffect(() => {
    const bb = webApp?.BackButton;
    if (!active || !bb || !webApp?.isVersionAtLeast?.("6.1")) return;
    const h = () => handler.current();
    bb.onClick(h);
    bb.show();
    return () => {
      bb.offClick(h);
      bb.hide();
    };
  }, [active]);
}

/** start_param from Telegram, or ?startapp= in a dev browser. */
export function startParam(): string | undefined {
  return webApp?.initDataUnsafe.start_param ?? new URLSearchParams(location.search).get("startapp") ?? undefined;
}

export const haptic = {
  tap: () => webApp?.HapticFeedback?.impactOccurred("light"),
  ok: () => webApp?.HapticFeedback?.notificationOccurred("success"),
  bad: () => webApp?.HapticFeedback?.notificationOccurred("error"),
};

export function openShare(url: string, text: string) {
  const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  if (webApp) webApp.openTelegramLink(share);
  else window.open(share, "_blank");
}

export function openUrl(url: string) {
  if (!webApp) return void window.open(url, "_blank");
  if (url.startsWith("https://t.me/")) webApp.openTelegramLink(url);
  else webApp.openLink(url);
}

export function canShareStory(): boolean {
  return !!webApp?.shareToStory && !!webApp.isVersionAtLeast?.("7.8");
}

export function shareStory(mediaUrl: string, text: string, link: string) {
  webApp?.shareToStory?.(mediaUrl, { text, widget_link: { url: link, name: APP_NAME } });
}

/** Saves an image: Telegram's download dialog (Bot API 8.0+), else a browser download. */
export function saveImage(url: string, fileName: string) {
  if (webApp?.downloadFile && webApp.isVersionAtLeast?.("8.0")) {
    webApp.downloadFile({ url, file_name: fileName });
    return;
  }
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.target = "_blank";
  a.click();
}

/** Asks yes/no before a destructive action: Telegram's dialog (Bot API 6.2+), else the browser's. */
export function confirmAction(message: string): Promise<boolean> {
  if (webApp?.showConfirm && webApp.isVersionAtLeast?.("6.2")) {
    return new Promise((resolve) => webApp!.showConfirm!(message, resolve));
  }
  return Promise.resolve(window.confirm(message));
}

export function payInvoice(link: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (!webApp?.openInvoice) {
      openUrl(link);
      return resolve(false);
    }
    webApp.openInvoice(link, (status) => resolve(status === "paid"));
  });
}
