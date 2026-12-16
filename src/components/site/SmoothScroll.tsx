import { useEffect } from "react";

/** Eased wheel scrolling with a short momentum tail. Falls back to native scroll
 *  for reduced-motion users, horizontal gestures and nested scroll areas.
 *  Programmatic jumps are instant so the global `scroll-behavior: smooth`
 *  cannot fight the animation loop. */
const SMOOTHING = 0.2; // how much of the remaining distance each frame covers
const VELOCITY_GAIN = 0.12; // share of a wheel delta kept as momentum
const VELOCITY_DECAY = 0.82; // per-frame decay keeps the tail short, not floaty
const MOMENTUM = 0.03; // how strongly the tail is applied
const MAX_VELOCITY = 36; // px/frame cap
const NATIVE_SCROLL_TOLERANCE = 1.5; // px of drift before a scroll is treated as native

export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let target = window.scrollY;
    let current = target;
    let velocity = 0;
    let running = false;
    let frame = 0;
    let lastWritten = current;

    // getComputedStyle() and scrollHeight reads flush layout, so the ancestor walk is
    // cached per element rather than repeated for every wheel event. Un-cached it ran
    // dozens of forced layouts per event on deep pages like checkout and stuttered.
    let scrollerCache = new WeakMap<Element, boolean>();

    const maxScroll = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    const insideNestedScroller = (node: Element) => {
      const cached = scrollerCache.get(node);
      if (cached !== undefined) return cached;

      let result = false;
      let parent: HTMLElement | null = node as HTMLElement;
      while (parent && parent !== document.body) {
        const style = getComputedStyle(parent);
        if (
          /(auto|scroll)/.test(style.overflowY) &&
          parent.scrollHeight > parent.clientHeight + 2
        ) {
          result = true;
          break;
        }
        parent = parent.parentElement;
      }
      scrollerCache.set(node, result);
      return result;
    };

    const jump = (top: number) => {
      lastWritten = top;
      window.scrollTo({ top, left: window.scrollX, behavior: "instant" as ScrollBehavior });
    };

    const stop = () => {
      running = false;
      velocity = 0;
      cancelAnimationFrame(frame);
    };

    const tick = () => {
      const limit = maxScroll();

      // Short deceleration tail: momentum dies away quickly instead of stopping dead.
      velocity *= VELOCITY_DECAY;
      if ((current <= 0 && velocity < 0) || (current >= limit && velocity > 0)) velocity = 0;

      const diff = target - current;
      if (Math.abs(diff) < 0.5 && Math.abs(velocity) < 0.6) {
        stop();
        return;
      }

      current = Math.max(0, Math.min(limit, current + diff * SMOOTHING + velocity * MOMENTUM));
      jump(current);
      frame = requestAnimationFrame(tick);
    };

    const start = () => {
      if (running) return;
      running = true;
      current = window.scrollY;
      target = Math.max(0, Math.min(maxScroll(), target));
      frame = requestAnimationFrame(tick);
    };

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.deltaY === 0) return;
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;

      const node = event.target instanceof Element ? event.target : null;
      if (!node) return;
      if (node.closest("input, textarea, select, [role='dialog'], [data-no-smooth]")) return;

      // Let a real inner scroll area (drawer, gallery strip, table) scroll itself.
      if (insideNestedScroller(node)) return;

      event.preventDefault();

      // Normalize wheel delta modes (line / page) to pixels.
      const delta =
        event.deltaMode === 1
          ? event.deltaY * 16
          : event.deltaMode === 2
            ? event.deltaY * window.innerHeight
            : event.deltaY;

      if (!running) {
        current = window.scrollY;
        target = current;
      }
      target = Math.max(0, Math.min(maxScroll(), target + delta));
      velocity = Math.max(-MAX_VELOCITY, Math.min(MAX_VELOCITY, velocity + delta * VELOCITY_GAIN));
      start();
    };

    const onScroll = () => {
      const actual = window.scrollY;

      if (!running) {
        // Keep target in sync while the user scrolls by other means (anchors, keys, scrollbar).
        current = actual;
        target = actual;
        return;
      }

      // We did not write this position, so something else scrolled — a text field, the
      // scrollbar, the keyboard or an anchor. Adopt it instead of dragging the viewport
      // back to our stale target, which is what made form-heavy pages feel stuck.
      if (Math.abs(actual - lastWritten) > NATIVE_SCROLL_TOLERANCE) {
        current = actual;
        target = actual;
        velocity = 0;
      }
    };

    // Any layout change can invalidate the cached "is this a nested scroller" answers.
    const onResize = () => {
      scrollerCache = new WeakMap();
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      stop();
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return null;
}
