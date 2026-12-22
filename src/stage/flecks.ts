// The fibres in the board. One small tile, made once from a fixed seed, serves
// the page itself and the box in 3D, so both are the same sheet.
export const tile = 256;

/** Loads the tile into a canvas that WebGL can repeat. */
let made: Promise<HTMLCanvasElement> | undefined;
export function fleckTile(): Promise<HTMLCanvasElement> {
  made ??= (async () => {
    const image = new Image();
    image.src = "/board.svg";
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = tile * 2;
    canvas.height = tile * 2;
    canvas.getContext("2d")?.drawImage(image, 0, 0, tile * 2, tile * 2);
    return canvas;
  })();
  made.catch(() => {
    made = undefined;
  });
  return made;
}
