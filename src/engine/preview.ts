import { fileOf, onBoard, rankOf, squareOf, type BoardGeometry } from './geometry';
import type { MoveComponent, Movement } from './movement';

export interface ComponentPreview {
  readonly component: MoveComponent;
  /** Target squares with their distance (in steps) from the origin. */
  readonly targets: readonly { sq: number; step: number }[];
}

/** Squares each movement component reaches from `from` on an empty board (White's perspective). */
export function previewMovement(g: BoardGeometry, movement: Movement, from: number): ComponentPreview[] {
  return movement.map((component) => {
    const targets: { sq: number; step: number }[] = [];
    const max = component.kind === 'leap' ? 1 : (component.maxRange ?? 1024);
    for (const [df, dr] of component.vectors) {
      let f = fileOf(g, from) + df;
      let r = rankOf(g, from) + dr;
      for (let step = 1; step <= max && onBoard(g, f, r); step++) {
        targets.push({ sq: squareOf(g, f, r), step });
        f += df;
        r += dr;
      }
    }
    return { component, targets };
  });
}
