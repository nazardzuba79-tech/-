export type CardOpeningGesture = Pick<MouseEvent, 'clientX' | 'clientY' | 'detail' | 'timeStamp'>;

/** Compare two physical clicks on the same browser event clock. Touch often
 * reports detail=1 even for the second tap. Keyboard activation has detail=0. */
export function repeatsCardOpening(opening: CardOpeningGesture | undefined, click: CardOpeningGesture) {
  if (!opening?.detail || !click.detail) return false;
  const elapsed = click.timeStamp - opening.timeStamp;
  return elapsed >= 0 && elapsed <= 500 &&
    Math.hypot(click.clientX - opening.clientX, click.clientY - opening.clientY) <= 24;
}
