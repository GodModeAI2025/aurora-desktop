import { clamp } from './base.js';

export function bounds(raw, stage, min = {}) {
  const w = Math.min(stage.w, Math.max(min.w || 330, Math.round(raw.w || 740)));
  const h = Math.min(stage.h, Math.max(min.h || 235, Math.round(raw.h || 480)));
  return {
    x: clamp(Math.round(raw.x || 0), 0, stage.w - w),
    y: clamp(Math.round(raw.y || 0), 0, stage.h - h),
    w,
    h,
  };
}
export function initial(view, config, offset = 0) {
  const w = Math.min(config.width || 960, view.w - 56);
  const h = Math.min(config.height || 660, view.h - 42);
  return bounds({ x: (view.w - w) / 2 + offset, y: (view.h - h) / 2 + offset, w, h }, view, config.min);
}
const gap = 6;
// Share of the stage as [left, right, top, bottom]. Thirds follow the longer side, see tile().
const cells = {
  max: [0, 1, 0, 1],
  left: [0, 1 / 2, 0, 1],
  right: [1 / 2, 1, 0, 1],
  top: [0, 1, 0, 1 / 2],
  bottom: [0, 1, 1 / 2, 1],
  'left-top': [0, 1 / 2, 0, 1 / 2],
  'right-top': [1 / 2, 1, 0, 1 / 2],
  'left-bottom': [0, 1 / 2, 1 / 2, 1],
  'right-bottom': [1 / 2, 1, 1 / 2, 1],
  'third-1': [0, 1 / 3, 0, 1],
  'third-2': [1 / 3, 2 / 3, 0, 1],
  'third-3': [2 / 3, 1, 0, 1],
  'two-1': [0, 2 / 3, 0, 1],
  'two-2': [1 / 6, 5 / 6, 0, 1],
  'two-3': [1 / 3, 1, 0, 1],
};
export const modes = ['', ...Object.keys(cells)];
export const upright = ({ w, h }) => h > w;
export function tile(mode, view) {
  let [l, r, t, b] = cells[mode];
  if (/^(third|two)/.test(mode) && upright(view)) [l, r, t, b] = [t, b, l, r];
  // The tiny offset keeps thirds such as 2/3 * 3n from landing one pixel short.
  const at = (share, size) => Math.floor(share * (size + gap) + 1e-6);
  const x = at(l, view.w),
    y = at(t, view.h);
  return { x, y, w: at(r, view.w) - gap - x, h: at(b, view.h) - gap - y };
}
export const smallest = { w: 288, h: 235 };
export function fits(mode, view) {
  if (['', 'max', 'left', 'right'].includes(mode)) return true;
  const { w, h } = tile(mode, view);
  return w >= smallest.w && h >= smallest.h;
}
export function resize(start, handle, dx, dy, view, min = {}) {
  let { x, y, w, h } = start;
  if (handle.includes('e')) w = clamp(w + dx, min.w || 330, view.w - x);
  if (handle.includes('s')) h = clamp(h + dy, min.h || 235, view.h - y);
  if (handle.includes('w')) {
    const right = x + w;
    x = clamp(x + dx, 0, right - (min.w || 330));
    w = right - x;
  }
  if (handle.includes('n')) {
    const bottom = y + h;
    y = clamp(y + dy, 0, bottom - (min.h || 235));
    h = bottom - y;
  }
  return bounds({ x, y, w, h }, view, min);
}
// Edges and corners as in Magnet. The edge along the longer side offers thirds and two thirds.
// Upright, the sides also offer the upper and lower half. On a wide stage that zone would catch
// windows dragged straight to the side, so those two halves have keys and the chooser there.
export function targetFor(x, y, view) {
  const { w, h } = view,
    tall = upright(view),
    side = x < 17 ? 'left' : x > w - 17 ? 'right' : '';
  const step = (at, size) => {
    const row = ['third-1', 'two-1', 'third-2', 'two-3', 'third-3'].filter((mode) => fits(mode, view));
    return row[clamp(Math.floor((at / size) * row.length), 0, row.length - 1)];
  };
  let mode = y < 9 ? 'max' : y > h - 17 ? (tall ? 'bottom' : step(x, w)) : '';
  if (side) {
    if (y < 78) mode = side + '-top';
    else if (y > h - 78) mode = side + '-bottom';
    else if (!tall) mode = side;
    else if (y < 150) mode = 'top';
    else if (y > h - 150) mode = 'bottom';
    else mode = step(y - 150, h - 300);
  }
  return mode && fits(mode, view) ? mode : side;
}
