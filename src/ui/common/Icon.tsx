// Kleine Strich-Icons (eigene Pfade, keine Fremd-Assets).

const PATHS = {
  play: 'M7 4.5v15l12-7.5z',
  stop: 'M6 6h12v12H6z',
  loop: 'M4 12a6 6 0 0 1 6-6h8m-3-3 3 3-3 3M20 12a6 6 0 0 1-6 6H6m3 3-3-3 3-3',
  metronome: 'M9 3h6l4 18H5zM12 15l5-9M7.5 15h9',
  speaker: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  pencil: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  select: 'M4 4h4M12 4h4M20 4v4M20 12v4M20 20h-4M12 20H8M4 20v-4M4 12V8',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4',
  open: 'M3 7h6l2 2h10v10H3zM3 7V5h6',
  save: 'M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  magnet: 'M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4zM6 8h4M14 8h4',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  cursor: 'M5 3l14 8-6 1.5L10 19z',
  stretch: 'M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4M10 5v14M14 5v14',
  scissors: 'M6 7a2.5 2.5 0 1 0 .01 0M6 17a2.5 2.5 0 1 0 .01 0M8 8.5 20 18M8 15.5 20 6',
  trim: 'M8 4H5v16h3M16 4h3v16h-3M10 12h4',
  eraser: 'M4 16l9-9 6 6-6 6H8zM9 11l6 6M13 19h7',
  copy: 'M8 8h11v11H8zM5 16V5h11',
  timeline: 'M3 6h8M13 6h8M3 12h5M10 12h11M3 18h12M17 18h4',
  follow: 'M4 5v14M4 12h11M11 8l4 4-4 4M20 5v14',
  mixer: 'M6 4v16M12 4v16M18 4v16M4 14h4M10 8h4M16 12h4',
  automation: 'M3 17l5-6 4 3 4-7 5 5M3 20h18',
  pads: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  monitor: 'M3 5h18v11H3zM8 20h8M12 16v4',
  history: 'M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4M12 8v4l3 2',
  layers: 'M12 4 3 9l9 5 9-5zM3 14l9 5 9-5',
  wand: 'M5 19 15 9M14 4v3M19 9h-3M17.5 5.5 16 7M9 4l.7 1.6L11 6l-1.3.4L9 8l-.7-1.6L7 6l1.3-.4z',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const filled = name === 'play' || name === 'stop';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
