import { api } from "../../lib/api";
import { tierLabel } from "../../../../shared/score";
import { getSkin } from "../../../../shared/skins";
import { Loading } from "../../components/Loading";
import { Badge, ErrorLine, fmtDate, useAction, useLoad, who, type Open } from "./common";
import { PaymentRow } from "./PaymentRow";

export function UserDetail({ id, open }: { id: number; open: Open }) {
  const { data, err, reload } = useLoad(() => api.admin.user(id), [id]);
  const action = useAction();
  if (!data) return err ? <ErrorLine err={err} /> : <Loading />;

  async function toggleBan() {
    const ban = !data!.banned;
    const ok = await action.run(
      () => api.admin.setBanned(id, ban),
      ban
        ? `${data!.name} bloklansinmi? U mahalla qura olmaydi, o'ynay olmaydi va hech narsa sotib ololmaydi.`
        : `${data!.name} blokdan chiqarilsinmi?`,
    );
    if (ok) await reload();
  }

  return (
    <>
      <div className="title">
        <h1>{who(data)}</h1>
        <p className="hint">
          ID {data.id} · {fmtDate(data.createdAt)}
        </p>
        <span className="badges">
          {data.isAdmin && <Badge tone="ok">Admin</Badge>}
          {data.banned && <Badge tone="bad">Bloklangan</Badge>}
          {data.skins.map((s) => (
            <Badge key={s}>{getSkin(s)?.label ?? s}</Badge>
          ))}
        </span>
      </div>

      {!data.isAdmin && (
        <button className={`btn ${data.banned ? "btn-line" : "btn-danger"}`} disabled={action.busy} onClick={toggleBan}>
          {data.banned ? "Blokdan chiqarish" : "Bloklash"}
        </button>
      )}
      <ErrorLine err={action.err} />

      <section className="section">
        <h2>Mahallasi</h2>
        {data.mahalla ? (
          <button className="row-item" onClick={() => open({ kind: "mahalla", code: data.mahalla!.code })}>
            <span className="row-main">
              <b>{data.mahalla.code}</b>
              <small>
                {getSkin(data.mahalla.skin)?.label ?? data.mahalla.skin} · {fmtDate(data.mahalla.createdAt)}
              </small>
            </span>
            <span className="row-end figure">{data.mahalla.neighbours}</span>
          </button>
        ) : (
          <p className="hint">Mahalla qurmagan.</p>
        )}
      </section>

      <section className="section">
        <h2>O'yinlari · {data.plays.length}</h2>
        {data.plays.length === 0 ? (
          <p className="hint">Hali o'ynamagan.</p>
        ) : (
          <ul className="rows">
            {data.plays.map((p) => (
              <li key={p.id} className={`wish${p.wishHidden ? " is-hidden" : ""}`}>
                <button className="admin-link" onClick={() => open({ kind: "mahalla", code: p.code })}>
                  <b>{p.owner} mahallasi</b>
                  <span className="figure">{p.score10}/10</span>
                </button>
                <small>
                  {tierLabel(p.tier)} · {fmtDate(p.createdAt)}
                </small>
                <p>{p.wish}</p>
                {p.wishHidden && (
                  <span className="badges">
                    <Badge tone="bad">Tilak yashirilgan</Badge>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="section">
        <h2>To'lovlari</h2>
        {data.payments.length === 0 ? (
          <p className="hint">To'lov yo'q.</p>
        ) : (
          <ul className="rows">
            {data.payments.map((p) => (
              <PaymentRow key={p.id} p={p} busy={action.busy} run={action.run} onDone={reload} showUser={false} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
