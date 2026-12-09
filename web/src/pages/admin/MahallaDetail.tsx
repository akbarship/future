import { api } from "../../lib/api";
import { tierLabel } from "../../../../shared/score";
import { getSkin } from "../../../../shared/skins";
import { Loading } from "../../components/Loading";
import { Badge, ErrorLine, fmtDate, useAction, useLoad, who, type Open } from "./common";

export function MahallaDetail({ code, open }: { code: string; open: Open }) {
  const { data, err, reload } = useLoad(() => api.admin.mahalla(code), [code]);
  const action = useAction();
  if (!data) return err ? <ErrorLine err={err} /> : <Loading />;

  async function toggleQuestion(idx: number, hide: boolean) {
    const ok = await action.run(
      () => api.admin.setQuestionHidden(code, idx, hide),
      hide ? "Savol yashirilsinmi? Qo'shnilar balli qayta hisoblanadi." : "Savol qayta ko'rsatilsinmi? Shikoyatlar tozalanadi.",
    );
    if (ok) await reload();
  }

  async function toggleWish(id: number, hide: boolean) {
    if (await action.run(() => api.admin.setWishHidden(id, hide))) await reload();
  }

  return (
    <>
      <div className="title">
        <h1>{who(data.owner)}</h1>
        <p className="hint">
          {data.code} · {getSkin(data.skin)?.label ?? data.skin} · {fmtDate(data.createdAt)}
        </p>
      </div>
      <button className="btn btn-line" onClick={() => open({ kind: "user", id: data.owner.id })}>
        Egasining profili{data.owner.banned ? " (bloklangan)" : ""}
      </button>
      <ErrorLine err={action.err} />

      <section className="section">
        <h2>Savollar</h2>
        <ul className="rows">
          {data.questions.map((q) => (
            <li key={q.idx} className={`wish${q.hidden ? " is-hidden" : ""}`}>
              <span className="badges">
                <Badge>{q.idx + 1}</Badge>
                {q.custom && <Badge tone="warn">Shaxsiy</Badge>}
                {q.hidden && <Badge tone="bad">Yashirilgan</Badge>}
                {q.reports > 0 && <Badge tone="bad">{q.reports} shikoyat</Badge>}
              </span>
              <b>{q.q}</b>
              <p className="hint">Javob: {q.answer}</p>
              {q.custom && (
                <button className="btn-quiet" disabled={action.busy} onClick={() => toggleQuestion(q.idx, !q.hidden)}>
                  {q.hidden ? "Ko'rsatish" : "Yashirish"}
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="section">
        <h2>Qo'shnilar · {data.neighbours.length}</h2>
        {data.neighbours.length === 0 ? (
          <p className="hint">Hali hech kim yo'q.</p>
        ) : (
          <ul className="rows">
            {data.neighbours.map((n) => (
              <li key={n.id} className={`wish${n.wishHidden ? " is-hidden" : ""}`}>
                <button className="admin-link" onClick={() => open({ kind: "user", id: n.user.id })}>
                  <b>{who(n.user)}</b>
                  <span className="figure">{n.score10}/10</span>
                </button>
                <small>
                  {tierLabel(n.tier)} · {fmtDate(n.createdAt)}
                </small>
                <p>{n.wish}</p>
                <span className="badges">
                  {n.wishHidden && <Badge tone="bad">Tilak yashirilgan</Badge>}
                  <button className="btn-quiet" disabled={action.busy} onClick={() => toggleWish(n.id, !n.wishHidden)}>
                    {n.wishHidden ? "Tilakni ko'rsatish" : "Tilakni yashirish"}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
