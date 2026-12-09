import { TIERS } from "../../../shared/score";

export interface SceneFriend {
  name: string;
  photo: string | null;
  score10: number;
  me?: boolean;
}

function hash(s: string): number {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** Friends float at a height set by their score. 0 = ground, 10 = planet 2027. */
export function RocketScene({ friends, ownerName }: { friends: SceneFriend[]; ownerName: string }) {
  return (
    <div className="scene">
      <div className="scene-planet">2027</div>
      <div className="scene-clouds" />
      <div className="scene-ground" />
      {TIERS.map((t) => (
        <div key={t.id} className="scene-zone" style={{ bottom: `${t.min * 7.6 + 4}%` }}>
          {t.label}
        </div>
      ))}
      <div className="scene-rocket" aria-hidden>
        🚀
        <span className="scene-rocket-name">{ownerName}</span>
      </div>
      {friends.map((f, i) => {
        const h = hash(f.name + i);
        const left = 30 + (h % 50); // keep clear of the zone labels on the left
        const bottom = 4 + f.score10 * 7.6;
        return (
          <div
            key={i}
            className={`scene-friend${f.me ? " me" : ""}`}
            style={{ left: `${left}%`, bottom: `${bottom}%`, animationDelay: `${(h % 20) / 10}s` }}
            title={`${f.name}: ${f.score10}/10`}
          >
            {f.photo ? <img src={f.photo} alt="" /> : <span>{f.name.slice(0, 1).toUpperCase()}</span>}
            <em>{f.me ? "Siz" : f.name}</em>
          </div>
        );
      })}
    </div>
  );
}
