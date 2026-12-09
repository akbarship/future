import { useCallback, useEffect, useState } from "react";
import { MILESTONES, WISH_UNLOCK } from "../../../shared/mahalla";
import { tierLabel, type VerdictLine } from "../../../shared/score";
import { api, type Dashboard as Data, type OwnedSkin } from "../lib/api";
import { haptic, payInvoice } from "../lib/tg";
import { Loading } from "../components/Loading";
import { Icon } from "../components/Icon";
import { ShareActions } from "../components/ShareActions";
import { SceneBlock, SkinSwatch, type SceneHouse } from "../scene/MahallaScene";

// Long lists fold after this many rows, so a big mahalla stays one short scroll.
const FRIENDS_SHOWN = 10;
const WISHES_SHOWN = 5;

function verdictText(v: VerdictLine): string {
  return v.matches
    ? `Qo'shnilarning ${v.topGuessPct}% i to'g'ri topdi: "${v.ownerAnswer}".`
    : `Qo'shnilarning ${v.topGuessPct}% i "${v.topGuess}" deb o'ylaydi. Siz esa "${v.ownerAnswer}" degansiz.`;
}

interface Props {
  owner: { name: string; photo: string | null };
  onEditQuestions: () => void;
}

export function Dashboard({ owner, onEditQuestions }: Props) {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [skinBusy, setSkinBusy] = useState<string | null>(null);
  const [allFriends, setAllFriends] = useState(false);
  const [allWishes, setAllWishes] = useState(false);
  const name = owner.name;

  const load = useCallback(() => {
    api.dashboard().then(setData, (e) => setErr((e as Error).message));
  }, []);

  useEffect(() => {
    load();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  async function pickSkin(skin: OwnedSkin) {
    haptic.tap();
    setSkinBusy(skin.id);
    setErr(null);
    try {
      const r = await api.setSkin(skin.id);
      if (r.applied) {
        haptic.ok();
        load();
      } else if (r.link && (await payInvoice(r.link))) {
        haptic.ok();
        // The bot applies the skin when Telegram confirms the payment; give the webhook a moment.
        setTimeout(load, 1500);
      }
    } catch (e) {
      setErr(`Ko'rinish o'zgarmadi: ${(e as Error).message}`);
    } finally {
      setSkinBusy(null);
    }
  }

  if (err && !data) {
    return (
      <div className="page center">
        <p className="error">{err}</p>
      </div>
    );
  }
  if (!data?.mahalla) return <Loading />;

  const { mahalla, friends, milestones, wishes, wishCount, wishesLocked, verdict, skins } = data;
  const houses: SceneHouse[] = friends.map((f) => ({ seed: f.seed, name: f.name, photo: f.photo, tier: f.tier }));
  const next = milestones.next;
  const prevAt = next ? (MILESTONES[MILESTONES.findIndex((m) => m.id === next.id) - 1]?.at ?? 0) : 0;

  return (
    <div className="page">
      <SceneBlock owner={owner} houses={houses} skin={mahalla.skin} />

      <header className="title">
        <h1>{name} mahallasi</h1>
        <p className="hint">{friends.length === 0 ? "Hali qo'shni yo'q" : `${friends.length} ta qo'shni`}</p>
      </header>

      {next && (
        <div className="goal">
          <p>
            <b>{next.label}</b> ochilishiga yana {next.left} ta qo'shni
          </p>
          <div className="goal-track" aria-hidden>
            {Array.from({ length: next.at - prevAt }, (_, i) => (
              <i key={i} className={prevAt + i < friends.length ? "on" : undefined} />
            ))}
          </div>
        </div>
      )}

      <ShareActions
        link={mahalla.link}
        cta="Do'stlarni chaqirish"
        shareText={`${name} o'zi haqida ${mahalla.questionCount} ta savolga javob berdi. Uni qanchalik bilasiz? Ko'p topsangiz, mahallasida yaqin qo'shni bo'lasiz.`}
        card={{
          title: `${name} mahallasida kim yashaydi?`,
          sub: friends.length
            ? `${friends.length} ta qo'shni bor. Siz qanchalik yaqin yashaysiz?`
            : `${mahalla.questionCount} ta savol. Meni qancha yaxshi bilsangiz, shuncha yaqin qo'shni bo'lasiz.`,
          footer: "Havola stikerini bosing",
          scene: { owner: name, houses, skin: mahalla.skin },
        }}
      />

      <section className="section">
        <h2>Qo'shnilar</h2>
        {friends.length === 0 ? (
          <p className="hint">Hali hech kim ko'chib kelmadi. Havolani yuboring: birinchi qo'shni kim bo'lishini ko'ramiz.</p>
        ) : (
          <ol className="rows">
            {(allFriends ? friends : friends.slice(0, FRIENDS_SHOWN)).map((f, i) => (
              <li key={f.seed} className="row-item">
                <span className="rank">{i + 1}</span>
                {f.photo ? <img className="face" src={f.photo} alt="" /> : <span className="face">{f.name.slice(0, 1).toUpperCase()}</span>}
                <span className="row-main">
                  <b>{f.name}</b>
                  <small>{tierLabel(f.tier)}</small>
                </span>
                <span className="row-end figure">{f.score10}/10</span>
              </li>
            ))}
          </ol>
        )}
        {!allFriends && friends.length > FRIENDS_SHOWN && (
          <button className="btn-quiet more" onClick={() => setAllFriends(true)}>
            Hammasini ko'rish ({friends.length})
          </button>
        )}
      </section>

      <section className="section">
        <h2>Tilaklar</h2>
        {wishesLocked ? (
          <div className="locked">
            <Icon name="lock" />
            <p>
              {wishCount === 0 ? "Tilaklar choyxonada o'qiladi." : `${wishCount} ta tilak choyxonada kutmoqda.`} Choyxona {WISH_UNLOCK} ta qo'shni
              yig'ilganda ochiladi{next ? `: yana ${next.left} ta qoldi` : ""}.
            </p>
          </div>
        ) : (
          <ul className="rows">
            {(allWishes ? wishes : wishes.slice(0, WISHES_SHOWN)).map((w) => (
              <li key={w.id} className="wish">
                <p>{w.text}</p>
                <small>{w.author}</small>
              </li>
            ))}
          </ul>
        )}
        {!wishesLocked && !allWishes && wishes.length > WISHES_SHOWN && (
          <button className="btn-quiet more" onClick={() => setAllWishes(true)}>
            Hammasini ko'rish ({wishes.length})
          </button>
        )}
      </section>

      {verdict.length > 0 && (
        <section className="section">
          <h2>Qo'shnilar fikri</h2>
          <ul className="rows">
            {verdict.slice(0, 3).map((v) => (
              <li key={v.questionId} className="wish">
                <b>{v.q}</b>
                <p className={v.matches ? "hint" : undefined}>{verdictText(v)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section">
        <h2>Mahalla ko'rinishi</h2>
        <p className="hint">Tanlagan uslubingizni mahallangizni ochgan hamma ko'radi.</p>
        <div className="skins">
          {skins.map((s) => {
            const active = s.id === mahalla.skin;
            return (
              <button key={s.id} className={`skin${active ? " on" : ""}`} disabled={!!skinBusy || active} aria-pressed={active} onClick={() => pickSkin(s)}>
                <SkinSwatch skin={s.id} />
                <b>{s.label}</b>
                <small>
                  {active ? (
                    "Tanlangan"
                  ) : s.owned ? (
                    "Qo'yish"
                  ) : (
                    <>
                      {s.price} <Icon name="star" size={13} />
                    </>
                  )}
                </small>
              </button>
            );
          })}
        </div>
      </section>

      {friends.length === 0 && (
        <button className="btn-quiet wide" onClick={onEditQuestions}>
          <Icon name="swap" size={18} />
          Savollarni yangilash
        </button>
      )}
      {err && <p className="error">{err}</p>}
    </div>
  );
}
