import { api } from "../../lib/api";
import { Loading } from "../../components/Loading";
import { ErrorLine, MoreButton, useAction, usePaged } from "./common";
import { PaymentRow } from "./PaymentRow";

export function Payments() {
  const list = usePaged((offset) => api.admin.payments(offset), []);
  const action = useAction();

  return (
    <>
      <ErrorLine err={list.err ?? action.err} />
      {!list.items ? (
        !list.err && <Loading />
      ) : list.items.length === 0 ? (
        <p className="hint">Hali to'lov yo'q.</p>
      ) : (
        <ul className="rows">
          {list.items.map((p) => (
            <PaymentRow key={p.id} p={p} busy={action.busy} run={action.run} onDone={list.reload} />
          ))}
        </ul>
      )}
      <MoreButton show={list.more} busy={list.busy} onClick={list.loadMore} />
    </>
  );
}
