import type { ReactNode } from 'react';
import type { Icon, IconWeight } from '@phosphor-icons/react';

/** Action button of the selection sheet: large icon with a short label below. */
export function SheetAction({
  icon: Glyph,
  iconWeight = 'light',
  active = false,
  onClick,
  children,
}: {
  icon: Icon;
  iconWeight?: IconWeight;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button className={`sheet-action${active ? ' active' : ''}`} aria-pressed={active || undefined} onClick={onClick}>
      <Glyph size={24} weight={iconWeight} />
      {children}
    </button>
  );
}
