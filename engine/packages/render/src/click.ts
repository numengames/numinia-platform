// One rule for «click or drag», shared by the camera and by whatever acts when a pointer is released: a press is a drag once
// it has EVER been too far from its start, even if it comes back. A mouse turns the camera from DRAG_PX, so no click of a
// mouse reaches that; a finger or a pen keeps the looser tolerance of whoever asks.
export const DRAG_PX = 5;

type Point = { clientX: number; clientY: number; pointerId?: number; pointerType?: string; button?: number };

export function trackPress(down: Point) {
  const { clientX: x, clientY: y, pointerId: id, button } = down;
  let far = 0, cancelled = false;
  const reach = (e: Point) => { far = Math.max(far, Math.hypot(e.clientX - x, e.clientY - y)); };
  return {
    cancel(e: Point): void { if (e.pointerId === id) cancelled = true; },
    move(e: Point): void { if (e.pointerId === id) reach(e); },
    /** Is the release `up` a click? `tolerance` = how far (px, inclusive) a finger or pen may wander. */
    isClick(up: Point, tolerance: number): boolean {
      // another pointer, or another button (two were chorded): not the release of this press
      if (cancelled || up.pointerId !== id || up.button !== button) return false;
      reach(up);
      return up.pointerType === "mouse" ? far < DRAG_PX : far <= tolerance;
    },
  };
}
