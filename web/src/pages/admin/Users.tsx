import { useState } from "react";
import { api } from "../../lib/api";
import { Loading } from "../../components/Loading";
import { Badge, ErrorLine, fmtDate, MoreButton, SearchBox, usePaged, who, type Open } from "./common";

export function Users({ open }: { open: Open }) {
  const [q, setQ] = useState("");
  const list = usePaged((offset) => api.admin.users(q, offset), [q]);

  return (
    <>
      <SearchBox placeholder="Ism, @username, ID yoki mahalla kodi" onSearch={setQ} />
      <ErrorLine err={list.err} />
      {!list.items ? (
        !list.err && <Loading />
      ) : list.items.length === 0 ? (
        <p className="hint">Hech kim topilmadi.</p>
      ) : (
        <ul className="rows">
          {list.items.map((u) => (
            <li key={u.id}>
              <button className="row-item" onClick={() => open({ kind: "user", id: u.id })}>
                <span className="row-main">
                  <b>{who(u)}</b>
                  <small>
                    {u.id} · {fmtDate(u.createdAt)}
                    {u.mahallaCode ? ` · ${u.mahallaCode}` : ""}
                  </small>
                </span>
                {u.banned && <Badge tone="bad">Bloklangan</Badge>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <MoreButton show={list.more} busy={list.busy} onClick={list.loadMore} />
    </>
  );
}
