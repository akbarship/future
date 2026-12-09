import { useEffect, useState } from "react";
import { LIMITS } from "../../../shared/moderation";
import { WISH_UNLOCK } from "../../../shared/mahalla";
import { api, ApiError, type AttemptResult, type Crowd, type MahallaView, type Sponsor } from "../lib/api";
import { haptic, openUrl } from "../lib/tg";
import { Loading } from "../components/Loading";
import { Icon } from "../components/Icon";
import { ShareActions } from "../components/ShareActions";
import { SceneBlock, anonymousCrowd, type SceneHouse } from "../scene/MahallaScene";
import { Steps } from "./Create";

type Step = "loading" | "gate" | "intro" | "guess" | "wish" | "reveal" | "result";

interface Props {
  view: MahallaView;
  me: { id: number; first_name: string; photo_url?: string };
  hasOwnMahalla: boolean;
  ownLink: string | null;
  onCreateOwn: () => void;
}

export function Play({ view, me, hasOwnMahalla, ownLink, onCreateOwn }: Props) {
  const [step, setStep] = useState<Step>(view.result ? "result" : "loading");
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [cursor, setCursor] = useState(0);
  const [guesses, setGuesses] = useState<Record<number, number>>({});
  const [wish, setWish] = useState("");
  const [result, setResult] = useState<AttemptResult | null>(view.result);
  const [crowd, setCrowd] = useState<Crowd>(view.crowd);
  const [fresh, setFresh] = useState(false); // true right after playing: the house moves in with an animation
  const [revealIdx, setRevealIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [reported, setReported] = useState<number[]>([]);
  const owner = view.owner.name;
  const qs = view.questions;

  async function checkGate() {
    setBusy(true);
    try {
      const g = await api.gate();
      setSponsors(g.sponsors);
      setStep((s) => (g.ok ? (s === "loading" || s === "gate" ? "intro" : s) : "gate"));
    } catch (e) {
      setErr((e as Error).message);
      setStep("gate");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (step === "loading") checkGate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function guess(i: number) {
    haptic.tap();
    const q = qs[cursor];
    setGuesses({ ...guesses, [q.idx]: i });
    if (cursor < qs.length - 1) setCursor(cursor + 1);
    else setStep("wish");
  }

  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api.attempt(view.code, guesses, wish);
      setResult(r);
      setCrowd(r.crowd);
      setFresh(true);
      setRevealIdx(0);
      setStep("reveal");
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) {
        setSponsors((e.data as { gate: Sponsor[] }).gate ?? []);
        setStep("gate");
      }
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function report(idx: number) {
    await api.report(view.code, idx).catch(() => {});
    setReported([...reported, idx]);
  }

  if (step === "loading") return <Loading />;

  if (step === "gate") {
    return (
      <div className="page padded">
        <h2>Avval homiy kanallarga obuna bo'ling</h2>
        <p className="hint">O'yin shular hisobiga bepul. Obuna bo'lgach, "Tekshirish"ni bosing.</p>
        <div className="rows">
          {sponsors.map((s) => (
            <button key={s.url} className={`row-item sponsor${s.joined ? " done" : ""}`} onClick={() => openUrl(s.url)}>
              <span className="row-main">{s.title}</span>
              <span className="row-end">{s.joined ? <Icon name="check" /> : "Obuna bo'lish"}</span>
            </button>
          ))}
        </div>
        <button className="btn btn-primary" disabled={busy} onClick={checkGate}>
          {busy ? "Tekshirilmoqda…" : "Tekshirish"}
        </button>
        {err && <p className="error">{err}</p>}
      </div>
    );
  }

  if (step === "intro") {
    const anon = anonymousCrowd(view.code, crowd);
    return (
      <div className="page">
        <SceneBlock owner={view.owner} houses={anon.houses} overflow={anon.overflow} count={anon.count} skin={view.skin} />
        <h1>{owner} mahallasi</h1>
        <p>
          {owner} o'zi haqida {qs.length} ta savolga javob berdi. Uni qanchalik bilasiz? Qancha ko'p topsangiz, mahallasida shuncha yaqin qo'shni
          bo'lasiz.
        </p>
        {anon.count > 0 && <p className="hint">Bu yerda allaqachon {anon.count} ta qo'shni yashaydi.</p>}
        <button className="btn btn-primary" onClick={() => setStep("guess")}>
          Boshladik
        </button>
      </div>
    );
  }

  if (step === "guess") {
    const q = qs[cursor];
    return (
      <div className="page padded">
        <Steps value={cursor} total={qs.length} />
        <h2 className="question">{q.q}</h2>
        <p className="hint">{owner} qaysi birini tanlagan?</p>
        <div className="options">
          {q.options.map((o, i) => (
            <button key={`${cursor}-${i}`} className={`option${guesses[q.idx] === i ? " on" : ""}`} onClick={() => guess(i)}>
              {o}
            </button>
          ))}
        </div>
        <div className="tools">
          {cursor > 0 && (
            <button className="btn-quiet" onClick={() => setCursor(cursor - 1)}>
              <Icon name="back" size={18} />
              Orqaga
            </button>
          )}
          <span className="tools-gap" />
          {q.id === null &&
            (reported.includes(q.idx) ? (
              <span className="hint">Shikoyat yuborildi</span>
            ) : (
              <button className="btn-quiet" onClick={() => report(q.idx)}>
                Shikoyat qilish
              </button>
            ))}
        </div>
      </div>
    );
  }

  if (step === "wish") {
    return (
      <div className="page padded">
        <h2>{owner}ga tilak yozing</h2>
        <textarea
          value={wish}
          maxLength={LIMITS.wishMax}
          rows={4}
          aria-label="Tilak"
          placeholder="Qisqa va samimiy. Masalan: 2027 da IELTS 8 bo'lsin, keyin meni ham Koreyaga olib keting"
          onChange={(e) => setWish(e.target.value)}
        />
        <p className="hint">
          Tilak ismingiz bilan ko'rinadi. {owner} uni mahallasiga {WISH_UNLOCK} ta qo'shni yig'ilib, choyxona ochilganda o'qiydi.
        </p>
        <button className="btn btn-primary" disabled={busy || !wish.trim()} onClick={submit}>
          {busy ? "Hisoblanmoqda…" : "Natijani ko'rish"}
        </button>
        {err && <p className="error">{err}</p>}
      </div>
    );
  }

  if (step === "reveal" && result) {
    const r = result.results[revealIdx];
    const q = qs.find((x) => x.idx === r.idx)!;
    const last = revealIdx === result.results.length - 1;
    return (
      <div className="page padded">
        <Steps value={revealIdx} total={result.results.length} />
        <h2 className="question">{q.q}</h2>
        <div className={`reveal ${r.correct ? "good" : "bad"}`} key={revealIdx}>
          <p className="reveal-mark">
            <Icon name={r.correct ? "check" : "cross"} />
            {r.correct ? "Topdingiz" : "Topolmadingiz"}
          </p>
          <p>
            {owner}ning javobi: <b>{q.options[r.answer]}</b>
          </p>
          {!r.correct && r.guess >= 0 && <p className="hint">Siz tanlagan: {q.options[r.guess]}</p>}
        </div>
        <button
          className="btn btn-primary"
          onClick={() => {
            if (last) {
              haptic.ok();
              setStep("result");
            } else {
              r.correct ? haptic.ok() : haptic.bad();
              setRevealIdx(revealIdx + 1);
            }
          }}
        >
          {last ? "Qayerda yashayman?" : "Keyingi"}
        </button>
      </div>
    );
  }

  if (!result) return null;

  // The viewer's own house first, then the other neighbours without names.
  const others = { ...crowd, [result.tier]: Math.max(0, crowd[result.tier] - 1) };
  const anon = anonymousCrowd(view.code, others);
  const mine: SceneHouse = { seed: me.id, name: me.first_name, photo: me.photo_url ?? null, tier: result.tier, me: true };
  const houses = [mine, ...anon.houses];

  return (
    <div className="page">
      <SceneBlock owner={view.owner} houses={houses} overflow={anon.overflow} count={anon.count + 1} skin={view.skin} arriving={fresh} />
      <h1>{result.tierLabel}</h1>
      <p>
        {owner}ni <b className="figure">{result.score10}/10</b> bildingiz. Uning mahallasida {result.rank}-o'rindasiz.
      </p>
      {hasOwnMahalla && ownLink ? (
        <ShareActions
          link={ownLink}
          cta="O'z mahallamga chaqirish"
          shareText={`Men ${owner}ni ${result.score10}/10 bildim. Siz meni qanchalik bilasiz?`}
          card={{
            title: `Men ${owner} mahallasida`,
            big: `${result.score10}/10`,
            sub: `${result.tierLabel}. Siz meni qanchalik bilasiz?`,
            footer: "Havola stikerini bosing",
            scene: { owner, houses, overflow: anon.overflow, count: anon.count + 1, skin: view.skin },
          }}
        />
      ) : (
        <>
          <p className="hint">Endi navbat sizda: o'z mahallangizni quring va do'stlaringiz sizni qanchalik bilishini ko'ring.</p>
          <button className="btn btn-primary" onClick={onCreateOwn}>
            O'z mahallamni quraman
          </button>
        </>
      )}
    </div>
  );
}
