import { api, type AdminPayment } from "../../lib/api";
import { Icon } from "../../components/Icon";
import { Badge, fmtDate, who } from "./common";

/** One payment with its refund button. `run` is a useAction().run, so the parent shows errors and the busy state. */
export function PaymentRow({
  p,
  busy,
  run,
  onDone,
  showUser = true,
}: {
  p: AdminPayment;
  busy: boolean;
  run: (fn: () => Promise<unknown>, confirm?: string) => Promise<boolean>;
  onDone: () => void;
  showUser?: boolean;
}) {
  async function refund() {
    const ok = await run(
      () => api.admin.refund(p.id),
      `${p.amount} Stars ${p.user.name}ga qaytarilsinmi? "${p.skinLabel}" ko'rinishi undan olinadi.`,
    );
    if (ok) onDone();
  }

  return (
    <li className={`wish${p.refundedAt ? " is-hidden" : ""}`}>
      <span className="admin-link">
        <b>{showUser ? who(p.user) : p.skinLabel}</b>
        <span className="figure">
          {p.amount} <Icon name="star" size={14} />
        </span>
      </span>
      <small>
        {showUser ? `${p.skinLabel} · ` : ""}
        {fmtDate(p.createdAt)}
      </small>
      {p.refundedAt ? (
        <span className="badges">
          <Badge tone="warn">Qaytarilgan {fmtDate(p.refundedAt)}</Badge>
        </span>
      ) : (
        p.provider === "stars" && (
          <button className="btn-quiet" disabled={busy} onClick={refund}>
            Pulni qaytarish
          </button>
        )
      )}
    </li>
  );
}
