// One small icon set, drawn on a 24 grid with the same stroke everywhere.

const PATHS = {
  send: "M21 3L10.5 13.5M21 3l-6.6 18-3.9-7.5L3 9.6 21 3Z",
  copy: "M9 9h10v11H9zM5 15V4h10",
  check: "M5 12.5l4.5 4.5L19 7.5",
  cross: "M6 6l12 12M18 6L6 18",
  lock: "M6.5 11h11v9h-11zM9 11V8a3 3 0 0 1 6 0v3",
  swap: "M4 8h13l-3.5-3.5M20 16H7l3.5 3.5",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9.5h.01",
  story: "M12 3a9 9 0 1 1-6.4 2.7M12 8v8M8 12h8",
  pen: "M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19 4 20ZM14 6.5l3.5 3.5",
  back: "M14.5 5.5L8 12l6.5 6.5",
  home: "M4 11.5L12 4l8 7.5M6.5 10v9.5h11V10M10 19.5v-5h4v5",
  users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.6a3.5 3.5 0 0 1 0 6.3M18 14.6c1.8.8 3 2.7 3 5.4",
  mail: "M4 6h16v12H4zM4 7.5l8 5.5 8-5.5",
  palette: "M12 3a9 9 0 1 0 0 18c1 0 1.6-.7 1.6-1.6 0-1-.9-1.4-.9-2.4 0-.9.7-1.6 1.6-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3ZM7.5 12h.01M9.5 7.5h.01M14.5 7.5h.01",
  star: "M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9L6.7 20l1.1-6L3.4 9.8l6-.8L12 3.5Z",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.3 15.3L20 20",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}
