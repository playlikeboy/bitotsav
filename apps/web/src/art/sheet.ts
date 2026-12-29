export interface Size {
  width: number;
  height: number;
}

/**
 * A drawing kept on its own canvas. A frame then only copies it, which is far quicker than
 * drawing it again, and lines cut out of it show whatever lies behind.
 */
export function sheet({ width, height }: Size, density: number, draw: (pen: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width * density));
  canvas.height = Math.max(1, Math.ceil(height * density));
  const pen = canvas.getContext("2d");
  if (pen) {
    pen.scale(density, density);
    pen.lineCap = "round";
    pen.lineJoin = "round";
    draw(pen);
  }
  return canvas;
}

/** Work that is done a piece at a time. Each `yield` is a chance for the page to answer a tap first. */
export type Steps<Result> = Generator<undefined, Result>;

/** Does the work in between everything else, and hands over the result. The answer stops it. */
export function inSteps<Result>(steps: Steps<Result>, onDone: (result: Result) => void): () => void {
  let task = 0;
  const step = () => {
    const { done, value } = steps.next();
    if (done) onDone(value);
    else task = window.setTimeout(step);
  };
  task = window.setTimeout(step);
  return () => clearTimeout(task);
}
