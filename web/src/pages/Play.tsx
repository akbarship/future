import { useEffect, useState } from "react";
import { LIMITS } from "../../../shared/moderation";
import { api, ApiError, type AttemptResult, type RocketView, type Sponsor } from "../lib/api";
import { haptic, openUrl } from "../lib/tg";
import { Opa } from "../components/Opa";
import { RocketScene } from "../components/RocketScene";
import { ShareActions } from "../components/ShareActions";
import { Progress } from "./Create";

type Step = "loading" | "gate" | "intro" | "guess" | "wish" | "reveal" | "result";

interface Props {
  view: RocketView;
  me: { first_name: string };
  hasOwnRocket: boolean;
  ownLink: string | null;
  onCreateOwn: () => void;
}

export function Play({ view, me, hasOwnRocket, ownLink, onCreateOwn }: Props) {
  const [step, setStep] = useState<Step>(view.result ? "result" : "loading");
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [cursor, setCursor] = useState(0);
  const [guesses, setGuesses] = useState<Record<number, number>>({});
  const [wish, setWish] = useState("");
  const [result, setResult] = useState<AttemptResult | null>(view.result);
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

  if (step === "loading") return <div className="page center">🚀</div>;

  if (step === "gate") {
    return (
      <div className="page">
        <Opa>Boshlashdan oldin homiy kanallarga obuna bo'ling. Ular o'yinni bepul qiladi.</Opa>
        {sponsors.map((s) => (
          <button key={s.url} className={`btn sponsor${s.joined ? " done" : ""}`} onClick={() => openUrl(s.url)}>
            {s.joined ? "✅ " : ""}
            {s.title}
          </button>
        ))}
        <button className="btn primary big" disabled={busy} onClick={checkGate}>
          {busy ? "Tekshirilmoqda…" : "Tekshirish"}
        </button>
        {err && <p className="error">{err}</p>}
      </div>
    );
  }

  if (step === "intro") {
    return (
      <div className="page">
        <div className="owner-head">
          {view.owner.photo ? <img src={view.owner.photo} alt="" /> : <span>{owner.slice(0, 1)}</span>}
          <h1>{owner}ning 2027-yili</h1>
        </div>
        <Opa>
          {owner} 2027-yili haqida {qs.length} ta savolga javob berdi. Siz uni qanchalik bilasiz? Qancha ko'p topsangiz,
          raketada shuncha baland uchasiz.
        </Opa>
        <button className="btn primary big" onClick={() => setStep("guess")}>
          Boshladik
        </button>
      </div>
    );
  }

  if (step === "guess") {
    const q = qs[cursor];
    return (
      <div className="page">
        <Progress value={cursor} total={qs.length} />
        <p className="kicker">{owner} nima deb javob berdi?</p>
        <h2 className="question">{q.q}</h2>
        <div className="options">
          {q.options.map((o, i) => (
            <button key={i} className={`option${guesses[q.idx] === i ? " on" : ""}`} onClick={() => guess(i)}>
              {o}
            </button>
          ))}
        </div>
        <div className="row spread">
          {cursor > 0 ? (
            <button className="btn ghost" onClick={() => setCursor(cursor - 1)}>
              Orqaga
            </button>
          ) : (
            <span />
          )}
          {q.id === null &&
            (reported.includes(q.idx) ? (
              <span className="hint">Shikoyat yuborildi</span>
            ) : (
              <button className="btn ghost small" onClick={() => report(q.idx)}>
                Shikoyat
              </button>
            ))}
        </div>
      </div>
    );
  }

  if (step === "wish") {
    return (
      <div className="page">
        <h2>{owner}ga 2027 uchun tilak</h2>
        <textarea
          value={wish}
          maxLength={LIMITS.wishMax}
          rows={4}
          placeholder="Qisqa va samimiy. Masalan: 2027 da IELTS 8 bo'lsin, keyin meni ham Koreyaga olib ket"
          onChange={(e) => setWish(e.target.value)}
        />
        <p className="hint">Ismingiz yashirin turadi. {owner} uni faqat Telegram Stars evaziga ocha oladi 👀</p>
        <button className="btn primary big" disabled={busy || !wish.trim()} onClick={submit}>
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
      <div className="page">
        <Progress value={revealIdx} total={result.results.length} />
        <h2 className="question">{q.q}</h2>
        <div className={`reveal ${r.correct ? "good" : "bad"}`} key={revealIdx}>
          <div className="reveal-mark">{r.correct ? "✅ Topdingiz" : "❌ Topolmadingiz"}</div>
          <p>
            {owner}ning javobi: <b>{q.options[r.answer]}</b>
          </p>
          {!r.correct && r.guess >= 0 && <p className="hint">Siz: {q.options[r.guess]}</p>}
        </div>
        <button
          className="btn primary big"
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
          {last ? "Qayerga uchdim?" : "Keyingi"}
        </button>
      </div>
    );
  }

  if (!result) return null;
  return (
    <div className="page">
      <p className="kicker">Natija</p>
      <h1 className="score">
        {result.score10}
        <small>/10</small>
      </h1>
      <p className="tier">{result.tierLabel}</p>
      <p className="hint">
        {owner}ning raketasida {result.rank}-o'rindasiz
      </p>
      <RocketScene ownerName={owner} friends={[{ name: me.first_name, photo: null, score10: result.score10, me: true }]} />
      {hasOwnRocket && ownLink ? (
        <ShareActions
          link={ownLink}
          shareText={`Men ${owner}ni ${result.score10}/10 bildim 🚀 Siz meni qanchalik bilasiz?`}
          card={{
            kicker: "Kelajagim 2027",
            title: `Men ${owner}ni bildim`,
            big: `${result.score10}/10`,
            sub: `${result.tierLabel}. Siz meni qanchalik bilasiz?`,
            footer: "Link stikerni bosing 👆",
          }}
        />
      ) : (
        <>
          <Opa>Endi navbat sizda. 2027-yilingiz haqida javob bering, do'stlaringiz sizni qanchalik bilishini ko'ring.</Opa>
          <button className="btn primary big" onClick={onCreateOwn}>
            O'z raketamni yarataman
          </button>
        </>
      )}
    </div>
  );
}
