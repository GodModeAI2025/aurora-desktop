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
export function tile(mode, { w, h }) {
  if (mode === 'max') return { x: 0, y: 0, w, h };
  const split = Math.floor((w - 6) / 2),
    level = Math.floor((h - 6) / 2);
  return {
    x: mode.includes('right') ? split + 6 : 0,
    y: mode.includes('bottom') ? level + 6 : 0,
    w: mode.includes('right') ? w - split - 6 : split,
    h: mode.includes('bottom') ? h - level - 6 : mode.includes('top') ? level : h,
  };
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
export function targetFor(x, y, view) {
  const side = x < 17 ? 'left' : x > view.w - 17 ? 'right' : '';
  if (!side) return y < 9 ? 'max' : '';
  return side + (view.h < 480 ? '' : y < 78 ? '-top' : y > view.h - 78 ? '-bottom' : '');
}
