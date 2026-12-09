import { useState } from "react";
import { MAX_CUSTOM, TOTAL_QUESTIONS, deal, getPool, isCustom, swap, type CustomQuestion, type MahallaQuestion } from "../../../shared/questions";
import { WISH_UNLOCK } from "../../../shared/mahalla";
import { DEFAULT_SKIN } from "../../../shared/skins";
import { checkCustomQuestion, LIMITS } from "../../../shared/moderation";
import { api } from "../lib/api";
import { haptic } from "../lib/tg";
import { Icon } from "../components/Icon";
import { ShareActions } from "../components/ShareActions";
import { TownMap } from "../scene/TownMap";

const NOBODY = { nextdoor: 0, street: 0, mahalla: 0, far: 0 };

type Step = "intro" | "answer" | "done";

interface Props {
  owner: { name: string; photo: string | null };
  onDone: () => void;
}

export function Create({ owner, onDone }: Props) {
  const [step, setStep] = useState<Step>("intro");
  const [slots, setSlots] = useState<MahallaQuestion[]>([]);
  const [seen, setSeen] = useState<string[]>([]); // every pool id dealt so far, so a swap never repeats
  const [answers, setAnswers] = useState<(number | undefined)[]>([]);
  const [cursor, setCursor] = useState(0);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const [code, setCode] = useState("new");
  const name = owner.name;

  function start() {
    haptic.tap();
    const ids = deal();
    setSlots(ids.map((id) => ({ id })));
    setSeen(ids);
    setAnswers([]);
    setCursor(0);
    setStep("answer");
  }

  function replaceSlot(q: MahallaQuestion) {
    setSlots(slots.map((s, i) => (i === cursor ? q : s)));
    setAnswers(answers.map((a, i) => (i === cursor ? undefined : a)));
  }

  const current = slots[cursor];
  const currentGroup = current && !isCustom(current) ? getPool(current.id)!.group : "character";
  const customCount = slots.filter(isCustom).length;

  function swapQuestion() {
    const id = swap(currentGroup, seen);
    if (!id) return;
    haptic.tap();
    setSeen([...seen, id]);
    replaceSlot({ id });
  }

  async function choose(i: number) {
    haptic.tap();
    const next = [...answers];
    next[cursor] = i;
    setAnswers(next);
    const open = slots.findIndex((_, k) => next[k] === undefined);
    if (open !== -1) return setCursor(open > cursor ? open : cursor < slots.length - 1 ? cursor + 1 : open);
    if (cursor < slots.length - 1) return setCursor(cursor + 1);

    setBusy(true);
    setErr(null);
    try {
      const r = await api.createMahalla(slots, next as number[]);
      setLink(r.link);
      setCode(r.code);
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
        <TownMap className="town-block" mode="still" code="new" owner={owner} crowd={NOBODY} skin={DEFAULT_SKIN} />
        <h1>{name}, mahallangizni quring</h1>
        <p>
          O'zingiz haqingizda {TOTAL_QUESTIONS} ta savolga javob bering. Do'stlaringiz javobingizni topishga urinadi: kim ko'proq topsa, sizga
          shuncha yaqin qo'shni bo'ladi.
        </p>
        <button className="btn btn-primary" onClick={start}>
          Boshlash
        </button>
      </div>
    );
  }

  if (step === "answer" && current) {
    const q = isCustom(current) ? current : getPool(current.id)!;
    const canSwap = swap(currentGroup, seen) !== null;

    if (editing) {
      return (
        <div className="page padded">
          <Steps value={cursor} total={slots.length} />
          <h2>O'z savolingiz</h2>
          <p className="hint">Shu savol o'rniga chiqadi. Javob variantlarini ham o'zingiz yozasiz.</p>
          <CustomEditor
            onSave={(custom) => {
              replaceSlot(custom);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        </div>
      );
    }

    return (
      <div className="page padded">
        <Steps value={cursor} total={slots.length} />
        <h2 className="question">{q.q}</h2>
        <div className="options">
          {q.options.map((o, i) => (
            <button key={`${cursor}-${i}`} className={`option${answers[cursor] === i ? " on" : ""}`} disabled={busy} onClick={() => choose(i)}>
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
          {canSwap && (
            <button className="btn-quiet" disabled={busy} onClick={swapQuestion}>
              <Icon name="swap" size={18} />
              Boshqa savol
            </button>
          )}
          {(isCustom(current) || customCount < MAX_CUSTOM) && (
            <button className="btn-quiet" disabled={busy} onClick={() => setEditing(true)}>
              <Icon name="pen" size={18} />
              O'z savolim
            </button>
          )}
        </div>
        {err && <p className="error">{err}</p>}
      </div>
    );
  }

  return (
    <div className="page">
      <TownMap className="town-block" mode="still" code={code} owner={owner} crowd={NOBODY} skin={DEFAULT_SKIN} />
      <h1>Mahallangiz tayyor</h1>
      <p>
        Faqat qo'shnilar yetishmayapti. {WISH_UNLOCK} ta do'stingiz ko'chib kelsa, choyxona ochiladi va ular yozgan tilaklarni o'qiysiz.
      </p>
      <ShareActions
        link={link}
        cta="Do'stlarni chaqirish"
        shareText={`${name} o'zi haqida ${TOTAL_QUESTIONS} ta savolga javob berdi. Uni qanchalik bilasiz? Ko'p topsangiz, mahallasida yaqin qo'shni bo'lasiz.`}
        card={{
          title: `${name} mahallasida kim yashaydi?`,
          sub: `${TOTAL_QUESTIONS} ta savol. Meni qancha yaxshi bilsangiz, shuncha yaqin qo'shni bo'lasiz.`,
          footer: "Havola stikerini bosing",
          scene: { code, owner: name, crowd: NOBODY, skin: DEFAULT_SKIN },
        }}
      />
      <button className="btn btn-line" onClick={onDone}>
        Mahallamga o'tish
      </button>
    </div>
  );
}

/** Ten short segments: where you are in the questions. */
export function Steps({ value, total }: { value: number; total: number }) {
  return (
    <div className="steps" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={value + 1} aria-label={`${value + 1}-savol, jami ${total} ta`}>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < value ? "done" : i === value ? "now" : undefined} />
      ))}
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
      <label>
        <span>Savol</span>
        <input value={q} maxLength={LIMITS.questionMax} placeholder="Masalan: eng yaxshi ko'rgan komandam?" onChange={(e) => setQ(e.target.value)} />
      </label>
      {opts.map((o, i) => (
        <div key={i} className="opt-row">
          <input
            value={o}
            maxLength={LIMITS.optionMax}
            aria-label={`${i + 1}-variant`}
            placeholder={`${i + 1}-variant`}
            onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))}
          />
          {opts.length > LIMITS.optionsMin && (
            <button className="icon-btn" onClick={() => setOpts(opts.filter((_, j) => j !== i))} aria-label={`${i + 1}-variantni o'chirish`}>
              <Icon name="cross" size={18} />
            </button>
          )}
        </div>
      ))}
      {opts.length < LIMITS.optionsMax && (
        <button className="btn-quiet" onClick={() => setOpts([...opts, ""])}>
          Yana variant qo'shish
        </button>
      )}
      {err && <p className="error">{err}</p>}
      <div className="share-row">
        <button className="btn btn-line" onClick={onCancel}>
          Bekor qilish
        </button>
        <button className="btn btn-primary" onClick={save}>
          Saqlash
        </button>
      </div>
    </div>
  );
}
