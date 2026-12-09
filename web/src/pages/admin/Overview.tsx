import { api, type AdminOverview, type Period } from "../../lib/api";
import { Loading } from "../../components/Loading";
import { Icon } from "../../components/Icon";
import { ErrorLine, fmtNum, useLoad } from "./common";

const FUNNEL_LABEL: Record<AdminOverview["funnel"][number]["id"], string> = {
  users: "Foydalanuvchilar",
  created: "Mahalla qurgan",
  neighbour: "1+ qo'shni",
  choyxona: "3+ qo'shni (choyxona)",
  bought: "Ko'rinish sotib olgan",
};

function Stat({ label, p }: { label: string; p: Period }) {
  return (
    <div className="stat">
      <small>{label}</small>
      <b className="figure">{fmtNum(p.total)}</b>
      <span>
        Bugun {fmtNum(p.today)} · 7 kun {fmtNum(p.week)}
      </span>
    </div>
  );
}

export function Overview() {
  const { data, err } = useLoad(() => api.admin.overview(), []);
  if (!data) return err ? <ErrorLine err={err} /> : <Loading />;
  const top = Math.max(1, data.funnel[0]?.n ?? 1);

  return (
    <>
      <div className="stat-grid">
        <Stat label="Foydalanuvchi" p={data.users} />
        <Stat label="Mahalla" p={data.mahallas} />
        <Stat label="O'yin" p={data.plays} />
        <Stat label="Stars" p={data.stars} />
      </div>
      <p className="hint">Bugun va 7 kun Toshkent vaqti bilan. Stars qaytarilgan to'lovlarsiz.</p>

      <section className="section">
        <h2>Voronka</h2>
        <ul className="rows">
          {data.funnel.map((f, i) => {
            const prev = i > 0 ? data.funnel[i - 1].n : 0;
            return (
              <li key={f.id} className="funnel-row">
                <span className="funnel-head">
                  <span>{FUNNEL_LABEL[f.id]}</span>
                  <b>
                    {fmtNum(f.n)}
                    {i > 0 && <small> · {prev ? Math.round((f.n / prev) * 100) : 0}%</small>}
                  </b>
                </span>
                <span className="funnel-bar" aria-hidden>
                  <i style={{ width: `${(f.n / top) * 100}%` }} />
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="section">
        <h2>Sotilgan ko'rinishlar</h2>
        {data.skins.length === 0 ? (
          <p className="hint">Hali sotuv yo'q.</p>
        ) : (
          <ul className="rows">
            {data.skins.map((s) => (
              <li key={s.id} className="row-item">
                <span className="row-main">
                  <b>{s.label}</b>
                  <small>{fmtNum(s.n)} ta</small>
                </span>
                <span className="row-end figure">
                  {fmtNum(s.stars)} <Icon name="star" size={14} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="section">
        <h2>Savollar bo'yicha javoblar</h2>
        <ul className="rows">
          {data.questions
            .filter((q) => q.answered > 0)
            .sort((a, b) => b.answered - a.answered)
            .map((q) => (
              <li key={q.id} className="wish">
                <b>{q.q}</b>
                <ul className="qstat">
                  {q.options.map((o) => (
                    <li key={o.o}>
                      <span>{o.o}</span>
                      <b>{o.pct}%</b>
                    </li>
                  ))}
                </ul>
                <small>{fmtNum(q.answered)} ta javob</small>
              </li>
            ))}
        </ul>
        {data.questions.every((q) => q.answered === 0) && <p className="hint">Hali javob yo'q.</p>}
      </section>
    </>
  );
}
