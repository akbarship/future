import { useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { Loading } from "../../components/Loading";
import { Badge, ErrorLine, useAction, useLoad } from "./common";

export function Sponsors() {
  const { data, err, reload } = useLoad(() => api.admin.sponsors(), []);
  const action = useAction();
  const [channel, setChannel] = useState("");
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");

  async function add(e: FormEvent) {
    e.preventDefault();
    const ok = await action.run(() => api.admin.addSponsor(channel.trim(), url.trim(), title.trim()));
    if (ok) {
      setChannel("");
      setUrl("");
      setTitle("");
      await reload();
    }
  }

  async function toggle(id: string, active: boolean) {
    const ok = await action.run(
      () => api.admin.setSponsorActive(id, active),
      active ? `${id} yoqilsinmi? Do'stlar o'ynashdan oldin shu kanalga obuna bo'lishi kerak bo'ladi.` : undefined,
    );
    if (ok) await reload();
  }

  return (
    <>
      <p className="hint">Faol homiy kanallariga obuna bo'lmagan do'st o'ynay olmaydi. Bot har bir kanalda admin bo'lishi shart.</p>
      <ErrorLine err={err ?? action.err} />
      {!data ? (
        !err && <Loading />
      ) : data.items.length === 0 ? (
        <p className="hint">Homiy yo'q.</p>
      ) : (
        <ul className="rows">
          {data.items.map((s) => (
            <li key={s.channel_id} className={`wish${s.active ? "" : " is-hidden"}`}>
              <span className="admin-link">
                <b>{s.title}</b>
                <Badge tone={s.active ? "ok" : "muted"}>{s.active ? "Faol" : "O'chiq"}</Badge>
              </span>
              <small>
                {s.channel_id} · {s.url}
              </small>
              <button className="btn-quiet" disabled={action.busy} onClick={() => toggle(s.channel_id, !s.active)}>
                {s.active ? "O'chirish" : "Yoqish"}
              </button>
            </li>
          ))}
        </ul>
      )}

      <section className="section">
        <h2>Yangi homiy</h2>
        <form className="admin-form" onSubmit={add}>
          <input value={channel} onChange={(e) => setChannel(e.target.value)} placeholder="@kanal yoki -100..." autoCapitalize="off" />
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://t.me/kanal" inputMode="url" autoCapitalize="off" />
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Kanal nomi" maxLength={60} />
          <button className="btn btn-primary" type="submit" disabled={action.busy || !channel.trim() || !url.trim() || !title.trim()}>
            Qo'shish
          </button>
        </form>
      </section>
    </>
  );
}
