import { useCallback, useEffect, useState } from "react";
import type { VerdictLine } from "../../../shared/score";
import { api, type Dashboard as Data } from "../lib/api";
import { haptic, payInvoice } from "../lib/tg";
import { Opa } from "../components/Opa";
import { RocketScene } from "../components/RocketScene";
import { ShareActions } from "../components/ShareActions";

function verdictText(v: VerdictLine): string {
  return v.matches
    ? `Do'stlaringizning ${v.topGuessPct}% i to'g'ri topdi: "${v.ownerAnswer}".`
    : `Do'stlaringizning ${v.topGuessPct}% i "${v.topGuess}" deb o'ylaydi. Siz esa "${v.ownerAnswer}" dedingiz.`;
}

export function Dashboard({ name }: { name: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  const load = useCallback(() => {
    api.dashboard().then(setData, (e) => setErr((e as Error).message));
  }, []);

  useEffect(() => {
    load();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  async function reveal(target: number | "all") {
    haptic.tap();
    setPaying(true);
    try {
      const { link } = await api.reveal(target);
      if (await payInvoice(link)) {
        haptic.ok();
        // The bot marks the wish as revealed when Telegram confirms payment; give the webhook a moment.
        setTimeout(load, 1500);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPaying(false);
    }
  }

  if (err && !data) return <div className="page"><p className="error">{err}</p></div>;
  if (!data?.rocket) return <div className="page center">🚀</div>;

  const { rocket, friends, wishes, verdict, prices } = data;
  const top = friends.slice(0, 3);
  const hidden = wishes.filter((w) => !w.author).length;

  return (
    <div className="page">
      <p className="kicker">Kelajagim 2027</p>
      <h1>{name}ning raketasi</h1>

      <RocketScene ownerName={name} friends={friends} />

      {friends.length === 0 ? (
        <Opa>Hali hech kim o'ynamadi. Havolani yuboring, kim sizni yaxshi bilishini birinchi bo'lib ko'ramiz.</Opa>
      ) : (
        <div className="podium">
          {top.map((f, i) => (
            <div key={i} className={`podium-item p${i + 1}`}>
              <span className="medal">{["🥇", "🥈", "🥉"][i]}</span>
              <b>{f.name}</b>
              <span>{f.score10}/10</span>
            </div>
          ))}
          <p className="hint">Jami {friends.length} kishi o'ynadi</p>
        </div>
      )}

      <ShareActions
        link={rocket.link}
        shareText={`${name} 2027-yil haqida ${rocket.questionCount} ta savolga javob berdi. Meni qanchalik bilasan? 🚀`}
        card={{
          kicker: "Kelajagim 2027",
          title: "Meni qanchalik bilasiz?",
          sub: friends.length ? `${friends.length} kishi o'ynadi. Siz nechanchi o'rinda bo'lasiz?` : "2027-yilim haqida 10 ta savol.",
          footer: "Link stikerni bosing 👆",
        }}
      />

      {verdict.length > 0 && (
        <section className="verdict">
          <h2>Bashorat opa xulosasi</h2>
          {verdict.slice(0, 3).map((v) => (
            <div key={v.questionId} className={`verdict-line${v.matches ? "" : " surprise"}`}>
              <b>{v.q}</b>
              <p>{verdictText(v)}</p>
            </div>
          ))}
          <ShareActions
            link={rocket.link}
            shareText="Bashorat opa xulosasi 🔮 Siz meni qanchalik bilasiz?"
            card={{
              kicker: "Bashorat opa xulosasi 🔮",
              title: verdict[0].q,
              big: `${verdict[0].topGuessPct}%`,
              sub: verdictText(verdict[0]),
              footer: "Link stikerni bosing 👆",
            }}
          />
        </section>
      )}

      <section className="wishes">
        <h2>Tilaklar ({wishes.length})</h2>
        {wishes.length === 0 && <p className="hint">Do'stlaringiz o'ynagach, tilaklari shu yerda chiqadi.</p>}
        {wishes.map((w) => (
          <div key={w.id} className="wish">
            <p>{w.text}</p>
            {w.author ? (
              <span className="author">— {w.author}</span>
            ) : (
              <button className="btn small" disabled={paying} onClick={() => reveal(w.id)}>
                Kim yozdi? {prices.one}⭐
              </button>
            )}
          </div>
        ))}
        {hidden > 1 && (
          <button className="btn primary" disabled={paying} onClick={() => reveal("all")}>
            Barchasini ochish · {prices.all}⭐
          </button>
        )}
      </section>
      {err && <p className="error">{err}</p>}
    </div>
  );
}
