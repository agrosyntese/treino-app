export type IconName = 'treino' | 'secagem' | 'corpo' | 'analise' | 'ajustes';

const PATHS: Record<IconName, preact.ComponentChildren> = {
  treino: <path d="M6 4v16M18 4v16M3 8v8M21 8v8M6 12h12" />,
  secagem: <path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-3 2-4 2-7 2 1 3 3 3 3" />,
  corpo: (<><circle cx="12" cy="5" r="2.5" /><path d="M5 9h14M12 9v6M9 21l3-6 3 6" /></>),
  analise: (<><path d="M3 3v18h18" /><path d="M7 15l4-4 3 3 5-6" /></>),
  ajustes: (<><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" /></>),
};

export function Icon({ name }: { name: IconName }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true">{PATHS[name]}</svg>;
}
