import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { MILESTONES, WISH_UNLOCK } from "../../../shared/mahalla";
import { tierLabel, type VerdictLine } from "../../../shared/score";
import { api, type Dashboard as Data, type OwnedSkin } from "../lib/api";
import { haptic, openShare, payInvoice, useBackButton } from "../lib/tg";
import { Icon, type IconName } from "../components/Icon";
import { Loading } from "../components/Loading";
import { ShareActions } from "../components/ShareActions";
import { Sheet } from "../components/Sheet";
import { MahallaScene, SCENE_H, SCENE_W, SkinSwatch, type SceneHouse } from "../scene/MahallaScene";
import { paletteFor } from "../scene/palettes";

type Tab = "friends" | "wishes" | "share";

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
  const [skinBusy, setSkinBusy] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("friends");
  const [jump, setJump] = useState(0);
  const [preview, setPreview] = useState<string | null>(null); // skin being tried on, not saved
  const [bottomH, setBottomH] = useState(0); // height of whatever sits at the bottom: sheet peek or skin bar
  const name = owner.name;

  const load = useCallback(async () => {
    try {
      const d = await api.dashboard();
      setData(d);
      return d;
    } catch (e) {
      setErr((e as Error).message);
      return null;
    }
  }, []);

  useEffect(() => {
    load();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  useBackButton(sheetOpen || preview !== null, () => (preview !== null ? setPreview(null) : setSheetOpen(false)));

  function openTab(t: Tab) {
    haptic.tap();
    setTab(t);
    setJump((j) => j + 1);
  }

  function startPreview() {
    if (!data?.mahalla) return;
    haptic.tap();
    setSheetOpen(false);
    setPreview(data.mahalla.skin);
  }

  async function applySkin(skin: OwnedSkin) {
    haptic.tap();
    setSkinBusy(true);
    setErr(null);
    try {
      const r = await api.setSkin(skin.id);
      if (r.applied) {
        haptic.ok();
        await load();
        setPreview(null);
      } else if (r.link && (await payInvoice(r.link))) {
        haptic.ok();
        // The bot applies the skin when Telegram confirms the payment. Wait for it, then leave the preview.
        for (let i = 0; i < 5; i++) {
          await new Promise((res) => setTimeout(res, 1200));
          const d = await load();
          if (d?.mahalla?.skin === skin.id) break;
        }
        setPreview(null);
      }
    } catch (e) {
      setErr(`Ko'rinish o'zgarmadi: ${(e as Error).message}`);
    } finally {
      setSkinBusy(false);
    }
  }

  if (err && !data) {
    return (
      <div className="page center">
        <p className="error">{err}</p>
        <button className="btn btn-line" onClick={() => location.reload()}>
          Qayta urinish
        </button>
      </div>
    );
  }
  if (!data?.mahalla) return <Loading />;

  const { mahalla, friends, milestones, wishes, wishCount, wishesLocked, verdict, skins } = data;
  const houses: SceneHouse[] = friends.map((f) => ({ seed: f.seed, name: f.name, photo: f.photo, tier: f.tier }));
  const next = milestones.next;
  const prevAt = next ? (MILESTONES[MILESTONES.findIndex((m) => m.id === next.id) - 1]?.at ?? 0) : 0;
  const shownSkin = preview ?? mahalla.skin;
  const shareText = `${name} o'zi haqida ${mahalla.questionCount} ta savolga javob berdi. Uni qanchalik bilasiz? Ko'p topsangiz, mahallasida yaqin qo'shni bo'lasiz.`;

  const peek = (
    <div className="dash-peek">
      {/* The neighbour count lives on the Qo'shnilar tile badge, so the name gets the whole row. */}
      <h1 className="dash-title">{name} mahallasi</h1>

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

      <button className="btn btn-primary" onClick={() => openShare(mahalla.link, shareText)}>
        <Icon name="send" />
        Do'stlarni chaqirish
      </button>

      <nav className="tiles" aria-label="Bo'limlar">
        <Tile icon="story" label="Story" tone="lamp" onClick={() => openTab("share")} />
        <Tile icon="users" label="Qo'shnilar" tone="turquoise" badge={friends.length || undefined} onClick={() => openTab("friends")} />
        <Tile icon="mail" label="Tilaklar" tone="pomegranate" badge={wishesLocked ? "lock" : wishCount || undefined} onClick={() => openTab("wishes")} />
        <Tile icon="palette" label="Ko'rinish" tone="ochre" onClick={startPreview} />
      </nav>
    </div>
  );

  return (
    <div className="dash">
      <DashScene owner={owner} houses={houses} skin={shownSkin} bottom={bottomH} />

      {friends.length === 0 && preview === null && (
        <button className="dash-chip" onClick={onEditQuestions}>
          <Icon name="swap" size={16} />
          Savollarni yangilash
        </button>
      )}

      {preview === null ? (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen} peek={peek} onPeekHeight={setBottomH} jump={jump}>
          <div className="tabs" role="tablist">
            <TabButton id="friends" tab={tab} setTab={setTab}>
              Qo'shnilar{friends.length > 0 && <small>{friends.length}</small>}
            </TabButton>
            <TabButton id="wishes" tab={tab} setTab={setTab}>
              Tilaklar{wishesLocked && <Icon name="lock" size={14} />}
            </TabButton>
            <TabButton id="share" tab={tab} setTab={setTab}>
              Ulashish
            </TabButton>
          </div>

          <div className="tab-body" role="tabpanel">
            {tab === "friends" && (
              <>
                {friends.length === 0 ? (
                  <p className="hint">Hali hech kim ko'chib kelmadi. Havolani yuboring: birinchi qo'shni kim bo'lishini ko'ramiz.</p>
                ) : (
                  <ol className="rows">
                    {friends.map((f, i) => (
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
              </>
            )}

            {tab === "wishes" &&
              (wishesLocked ? (
                <div className="locked">
                  <Icon name="lock" />
                  <p>
                    {wishCount === 0 ? "Tilaklar choyxonada o'qiladi." : `${wishCount} ta tilak choyxonada kutmoqda.`} Choyxona {WISH_UNLOCK} ta
                    qo'shni yig'ilganda ochiladi{next ? `: yana ${next.left} ta qoldi` : ""}.
                  </p>
                </div>
              ) : (
                <ul className="rows">
                  {wishes.map((w) => (
                    <li key={w.id} className="wish">
                      <p>{w.text}</p>
                      <small>{w.author}</small>
                    </li>
                  ))}
                </ul>
              ))}

            {tab === "share" && (
              <ShareActions
                primary={false}
                link={mahalla.link}
                shareText={shareText}
                card={{
                  title: `${name} mahallasida kim yashaydi?`,
                  sub: friends.length
                    ? `${friends.length} ta qo'shni bor. Siz qanchalik yaqin yashaysiz?`
                    : `${mahalla.questionCount} ta savol. Meni qancha yaxshi bilsangiz, shuncha yaqin qo'shni bo'lasiz.`,
                  footer: "Havola stikerini bosing",
                  scene: { owner: name, houses, skin: mahalla.skin },
                }}
              />
            )}
            {err && <p className="error">{err}</p>}
          </div>
        </Sheet>
      ) : (
        <SkinBar
          skins={skins}
          current={mahalla.skin}
          picked={preview}
          busy={skinBusy}
          err={err}
          onPick={(id) => {
            haptic.tap();
            setErr(null);
            setPreview(id);
          }}
          onApply={applySkin}
          onClose={() => setPreview(null)}
          onHeight={setBottomH}
        />
      )}
    </div>
  );
}

/** The scene filling the screen above the bottom panel. Tall screens get more sky; short ones lose sky first. */
function DashScene({ owner, houses, skin, bottom }: { owner: Props["owner"]; houses: SceneHouse[]; skin: string; bottom: number }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [tall, setTall] = useState(true);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTall(el.clientWidth / Math.max(1, el.clientHeight) < SCENE_W / SCENE_H));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const pal = paletteFor(skin);
  return (
    <div ref={boxRef} className="dash-scene" style={{ bottom: Math.max(0, bottom - 24), background: pal.sky[0] }}>
      <div key={skin} className="dash-scene-fade">
        <MahallaScene owner={owner} houses={houses} skin={skin} fit={tall ? "xMidYMax meet" : "xMidYMax slice"} />
      </div>
    </div>
  );
}

function Tile({
  icon,
  label,
  tone,
  badge,
  onClick,
}: {
  icon: IconName;
  label: string;
  tone: "lamp" | "turquoise" | "pomegranate" | "ochre";
  badge?: number | "lock";
  onClick: () => void;
}) {
  return (
    <button className={`tile tone-${tone}`} onClick={onClick}>
      <span className="tile-icon">
        <Icon name={icon} size={24} />
        {badge !== undefined && <span className="tile-badge">{badge === "lock" ? <Icon name="lock" size={11} /> : badge}</span>}
      </span>
      {label}
    </button>
  );
}

function TabButton({ id, tab, setTab, children }: { id: Tab; tab: Tab; setTab: (t: Tab) => void; children: ReactNode }) {
  return (
    <button role="tab" aria-selected={tab === id} className={`tab${tab === id ? " on" : ""}`} onClick={() => setTab(id)}>
      {children}
    </button>
  );
}

interface SkinBarProps {
  skins: OwnedSkin[];
  current: string;
  picked: string;
  busy: boolean;
  err: string | null;
  onPick: (id: string) => void;
  onApply: (s: OwnedSkin) => void;
  onClose: () => void;
  onHeight: (h: number) => void;
}

/** Try-on mode: the scene above shows the picked skin; nothing is saved until the owner applies or pays. */
function SkinBar({ skins, current, picked, busy, err, onPick, onApply, onClose, onHeight }: SkinBarProps) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => onHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [onHeight]);

  const skin = skins.find((s) => s.id === picked) ?? skins[0];
  const inUse = skin.id === current;

  return (
    <div ref={ref} className="skinbar" role="dialog" aria-label="Mahalla ko'rinishi">
      <div className="skinbar-head">
        <h2>Mahalla ko'rinishi</h2>
        <button className="icon-btn" onClick={onClose} aria-label="Yopish">
          <Icon name="cross" size={18} />
        </button>
      </div>
      <div className="swatches" role="radiogroup" aria-label="Uslublar">
        {skins.map((s) => (
          <button key={s.id} role="radio" aria-checked={s.id === picked} className={`swatch${s.id === picked ? " on" : ""}`} onClick={() => onPick(s.id)}>
            <SkinSwatch skin={s.id} />
            <small>
              {s.id === current ? <Icon name="check" size={13} /> : s.price === 0 ? "Bepul" : s.owned ? "Sizda" : <>{s.price} <Icon name="star" size={12} /></>}
            </small>
            <span className="sr-only">{s.label}</span>
          </button>
        ))}
      </div>
      <div className="skinbar-info">
        <b>{skin.label}</b>
        <span className="hint">Mahallangizni ochgan hamma shunday ko'radi.</span>
      </div>
      <button className="btn btn-primary" disabled={busy || inUse} onClick={() => onApply(skin)}>
        {inUse ? (
          "Tanlangan"
        ) : skin.owned ? (
          "Qo'yish"
        ) : (
          <>
            {skin.price}
            <Icon name="star" size={18} />
            ga olish
          </>
        )}
      </button>
      {err && <p className="error">{err}</p>}
    </div>
  );
}
