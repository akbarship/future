import { useState } from "react";
import { api } from "../../lib/api";
import { getSkin } from "../../../../shared/skins";
import { Loading } from "../../components/Loading";
import { Badge, ErrorLine, fmtDate, MoreButton, SearchBox, usePaged, who, type Open } from "./common";

export function Mahallas({ open }: { open: Open }) {
  const [q, setQ] = useState("");
  const list = usePaged((offset) => api.admin.mahallas(q, offset), [q]);

  return (
    <>
      <SearchBox placeholder="Kod, ism, @username yoki ID" onSearch={setQ} />
      <ErrorLine err={list.err} />
      {!list.items ? (
        !list.err && <Loading />
      ) : list.items.length === 0 ? (
        <p className="hint">Hech narsa topilmadi.</p>
      ) : (
        <ul className="rows">
          {list.items.map((m) => (
            <li key={m.code}>
              <button className="row-item" onClick={() => open({ kind: "mahalla", code: m.code })}>
                <span className="row-main">
                  <b>{who(m.owner)}</b>
                  <small>
                    {m.code} · {getSkin(m.skin)?.label ?? m.skin} · {fmtDate(m.createdAt)}
                  </small>
                </span>
                {m.owner.banned && <Badge tone="bad">Bloklangan</Badge>}
                <span className="row-end figure">{m.neighbours}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <MoreButton show={list.more} busy={list.busy} onClick={list.loadMore} />
    </>
  );
}
