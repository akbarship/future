import { Icon } from "./Icon";

export function Loading() {
  return (
    <div className="page center" role="status" aria-label="Yuklanmoqda">
      <span className="loading-mark">
        <Icon name="home" size={40} />
      </span>
    </div>
  );
}
