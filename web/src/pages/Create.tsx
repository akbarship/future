import { useMemo, useState } from "react";
import { MAX_CUSTOM, POOL, QUICK_START, TOTAL_QUESTIONS, getPool, type CustomQuestion, type RocketQuestion } from "../../../shared/questions";
import { checkCustomQuestion, LIMITS } from "../../../shared/moderation";
import { api } from "../lib/api";
import { haptic } from "../lib/tg";
import { Opa } from "../components/Opa";
import { ShareActions } from "../components/ShareActions";

type Step = "intro" | "pick" | "answer" | "done";

export function Create({ name, onDone }: { name: string; onDone: () => void }) {
  const [step, setStep] = useState<Step>("intro");
  const [picked, setPicked] = useState<string[]>([]);
  const [custom, setCustom] = useState<CustomQuestion[]>([]);
  const [editing, setEditing] = useState(false);
  const [answers, setAnswers] = useState<number[]>([]);
  const [cursor, setCursor] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [link, setLink] = useState("");

  const questions: RocketQuestion[] = useMemo(() => [...picked.map((id) => ({ id })), ...custom], [picked, custom]);
  const count = questions.length;

  function startAnswer(ids: string[]) {
    setPicked(ids);
    setAnswers([]);
    setCursor(0);
    setStep("answer");
  }

  function toggle(id: string) {
    haptic.tap();
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : count < TOTAL_QUESTIONS ? [...p, id] : p));
  }

  async function choose(i: number) {
    haptic.tap();
    const next = [...answers];
    next[cursor] = i;
    setAnswers(next);
    if (cursor < count - 1) return setCursor(cursor + 1);
    setBusy(true);
    setErr(null);
    try {
      const r = await api.createRocket(questions, next);
      setLink(r.link);
      haptic.ok();
      setStep("done");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (step === "intro") {
    return (
      <div className="page">
        <Opa>
          Assalomu alaykum, {name}! Men Bashorat opa. 2027-yilingiz haqida 10 ta savolga javob bering. Keyin do'stlaringiz
          taxmin qiladi: kim ko'proq topsa, raketangizda shuncha baland uchadi.
        </Opa>
        <button className="btn primary big" onClick={() => startAnswer(QUICK_START)}>
          Tez boshlash
        </button>
        <button className="btn" onClick={() => setStep("pick")}>
          Savollarni o'zim tanlayman
        </button>
      </div>
    );
  }

  if (step === "pick") {
    return (
      <div className="page">
        <h2>
          Savollar <span className="count">{count}/{TOTAL_QUESTIONS}</span>
        </h2>
        <div className="chips">
          {POOL.map((p) => (
            <button key={p.id} className={`chip${picked.includes(p.id) ? " on" : ""}`} onClick={() => toggle(p.id)}>
              {p.q}
            </button>
          ))}
        </div>

        <h3>Shaxsiy savollar ({custom.length}/{MAX_CUSTOM})</h3>
        {custom.map((c, i) => (
          <div key={i} className="custom-item">
            <span>{c.q}</span>
            <button className="x" onClick={() => setCustom(custom.filter((_, j) => j !== i))} aria-label="O'chirish">
              ×
            </button>
          </div>
        ))}
        {editing ? (
          <CustomEditor
            onSave={(q) => {
              setCustom([...custom, q]);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        ) : (
          custom.length < MAX_CUSTOM &&
          count < TOTAL_QUESTIONS && (
            <button className="btn ghost" onClick={() => setEditing(true)}>
              + O'z savolimni qo'shaman
            </button>
          )
        )}

        <div className="sticky">
          <button className="btn primary big" disabled={count !== TOTAL_QUESTIONS} onClick={() => startAnswer(picked)}>
            {count === TOTAL_QUESTIONS ? "Javob berishga o'tish" : `Yana ${TOTAL_QUESTIONS - count} ta tanlang`}
          </button>
        </div>
      </div>
    );
  }

  if (step === "answer") {
    const rq = questions[cursor];
    const q = "custom" in rq ? rq : getPool(rq.id)!;
    return (
      <div className="page">
        <Progress value={cursor} total={count} />
        <p className="kicker">Sizning javobingiz</p>
        <h2 className="question">{q.q}</h2>
        <div className="options">
          {q.options.map((o, i) => (
            <button key={i} className={`option${answers[cursor] === i ? " on" : ""}`} disabled={busy} onClick={() => choose(i)}>
              {o}
            </button>
          ))}
        </div>
        {cursor > 0 && (
          <button className="btn ghost" onClick={() => setCursor(cursor - 1)}>
            Orqaga
          </button>
        )}
        {err && <p className="error">{err}</p>}
      </div>
    );
  }

  return (
    <div className="page">
      <Opa>Raketangiz tayyor! Endi havolani do'stlaringizga yuboring. Kim sizni yaxshi biladi, ko'ramiz.</Opa>
      <ShareActions
        link={link}
        shareText={`${name} 2027-yil haqida 10 ta savolga javob berdi. Meni qanchalik bilasan? 🚀`}
        card={{
          kicker: "Kelajagim 2027",
          title: `Meni qanchalik bilasiz?`,
          sub: "2027-yilim haqida 10 ta savol. Kim ko'p topsa, shuncha baland uchadi.",
          footer: "Link stikerni bosing 👆",
        }}
      />
      <button className="btn" onClick={onDone}>
        Raketamga o'tish
      </button>
    </div>
  );
}

export function Progress({ value, total }: { value: number; total: number }) {
  return (
    <div className="progress">
      <div style={{ width: `${(value / total) * 100}%` }} />
      <span>
        {value + 1}/{total}
      </span>
    </div>
  );
}

function CustomEditor({ onSave, onCancel }: { onSave: (q: CustomQuestion) => void; onCancel: () => void }) {
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState(["", ""]);
  const [err, setErr] = useState<string | null>(null);

  function save() {
    const e = checkCustomQuestion({ q, options: opts });
    if (e) return setErr(e);
    onSave({ custom: true, q: q.trim(), options: opts.map((o) => o.trim()) });
  }

  return (
    <div className="editor">
      <input
        value={q}
        maxLength={LIMITS.questionMax}
        placeholder="Masalan: 2027 da qaysi konsertga boraman?"
        onChange={(e) => setQ(e.target.value)}
      />
      {opts.map((o, i) => (
        <div key={i} className="opt-row">
          <input
            value={o}
            maxLength={LIMITS.optionMax}
            placeholder={`${i + 1}-variant`}
            onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))}
          />
          {opts.length > LIMITS.optionsMin && (
            <button className="x" onClick={() => setOpts(opts.filter((_, j) => j !== i))} aria-label="O'chirish">
              ×
            </button>
          )}
        </div>
      ))}
      {opts.length < LIMITS.optionsMax && (
        <button className="btn ghost" onClick={() => setOpts([...opts, ""])}>
          + Variant
        </button>
      )}
      {err && <p className="error">{err}</p>}
      <div className="row">
        <button className="btn" onClick={onCancel}>
          Bekor
        </button>
        <button className="btn primary" onClick={save}>
          Qo'shish
        </button>
      </div>
    </div>
  );
}
