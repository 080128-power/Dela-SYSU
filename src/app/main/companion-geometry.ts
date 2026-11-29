import type { Rectangle } from 'electron';

const inset = 12;

export const petWindowSize = (size: number) => ({ width: size + 38, height: size + 46 });

export function companionBounds(
  work: Rectangle,
  anchor: { x: number; y: number } | null,
  size: number,
  expanded: boolean,
): Rectangle {
  const { width: compactWidth, height: compactHeight } = petWindowSize(size);
  const width = Math.min(work.width, expanded ? 396 : compactWidth);
  const height = Math.min(work.height, expanded ? 630 : compactHeight);
  const x = anchor ? anchor.x + compactWidth - width : work.x + work.width - width - inset;
  const y = anchor ? anchor.y + compactHeight - height : work.y + work.height - height - inset;
  return {
    x: Math.max(work.x, Math.min(x, work.x + work.width - width)),
    y: Math.max(work.y, Math.min(y, work.y + work.height - height)),
    width,
    height,
  };
}
