import { api } from "../../lib/api";
import { Loading } from "../../components/Loading";
import { Badge, ErrorLine, fmtDate, useAction, useLoad, type Open } from "./common";

export function Reports({ open }: { open: Open }) {
  const { data, err, reload } = useLoad(() => api.admin.reports(), []);
  const action = useAction();
  if (!data) return err ? <ErrorLine err={err} /> : <Loading />;

  async function decide(code: string, idx: number, hide: boolean) {
    const ok = await action.run(
      () => api.admin.setQuestionHidden(code, idx, hide),
      hide ? "Savol yashirilsinmi?" : "Savol qoldirilsinmi? Shikoyatlar tozalanadi.",
    );
    if (ok) await reload();
  }

  return (
    <>
      <p className="hint">3 ta shikoyatdan keyin savol o'zi yashiriladi. "Qoldirish" savolni qaytaradi va shikoyatlarni tozalaydi.</p>
      <ErrorLine err={action.err} />
      {data.items.length === 0 ? (
        <p className="hint">Shikoyat yo'q.</p>
      ) : (
        <ul className="rows">
          {data.items.map((r) => (
            <li key={`${r.code}:${r.idx}`} className={`wish${r.hidden ? " is-hidden" : ""}`}>
              <span className="badges">
                <Badge tone="bad">{r.reports} shikoyat</Badge>
                {r.hidden && <Badge tone="warn">Yashirilgan</Badge>}
              </span>
              <b>{r.q}</b>
              <p className="hint">{r.options.join(" · ")}</p>
              <button className="admin-link" onClick={() => open({ kind: "mahalla", code: r.code })}>
                <small>
                  {r.owner} · {r.code} · {fmtDate(r.lastAt)}
                </small>
              </button>
              <span className="admin-actions">
                {!r.hidden && (
                  <button className="btn btn-line" disabled={action.busy} onClick={() => decide(r.code, r.idx, true)}>
                    Yashirish
                  </button>
                )}
                <button className="btn btn-line" disabled={action.busy} onClick={() => decide(r.code, r.idx, false)}>
                  Qoldirish
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
