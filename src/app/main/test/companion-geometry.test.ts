import { expect, it } from 'vitest';
import { companionBounds } from '../companion-geometry';

it('keeps both window modes within negative-coordinate and resized work areas', () => {
  const second = { x: -1920, y: -210, width: 1920, height: 1040 };
  const compact = companionBounds(second, { x: -1910, y: -200 }, 104, false);
  expect(compact).toEqual({ x: -1910, y: -200, width: 142, height: 150 });
  expect(companionBounds(second, compact, 104, true)).toEqual({
    x: -1920,
    y: -210,
    width: 396,
    height: 630,
  });
  const removed = { x: 100, y: 40, width: 390, height: 540 };
  expect(companionBounds(removed, compact, 168, true)).toEqual({
    x: 100,
    y: 40,
    width: 390,
    height: 540,
  });
});
