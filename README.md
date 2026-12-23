![FoldLab: the page itself, folded into a carton beside the hole it was cut from](.github/screenshot.jpg)

# FoldLab

Draw a box from three measurements, watch it fold, put your artwork on its panels and print the pattern at actual size.

**[Open FoldLab](https://foldlab.deadlymind.com)** or see [more free tools](https://deadlymind.com/en/loadout).

## What it does

- **Seven structures**: tuck-end carton, mailer that locks without glue, tray with lid, pillow box, gable box with handles, open box and sleeve. Each is worked out from width, depth, height and the thickness of the board.
- **Pattern and box side by side.** Point at a panel in one and it lights up in the other. Type the measures on the drawing or pull at the ends of the lines. Fold with the slider, turn with the mouse, a finger or the arrow keys.
- **Print on every panel**: text that fills the width, pictures, marks, a colour for each panel, and print that runs around the corners. Drag it across the pattern and it lands on the panel under it, the right way up for the closed box.
- **Checks before you print**: type that is too small, pictures that are too coarse, words that hardly stand out.
- **A board calculator**: how many blanks one sheet takes, how many sheets a run needs, the waste, the metres of cutting and creasing, the weight.
- **Files for the next step**: PDF at actual size on A4, A3, US Letter or one large page, with joining marks and a page that shows the folding order; SVG with layers; DXF for one blank or a full sheet; PNG of the folded box; and a FoldLab file to go on with later.
- Undo and redo, the last box and eight earlier ones kept in the browser, links that carry structure and measures, a command palette, dark theme, offline use, 20 languages.

## Privacy

Everything happens in the browser. There is no server that could receive a picture, no account and no tracking. The one cookie there is remembers the design if you change it. What else is kept, and how to clear it, is on the [privacy page](https://foldlab.deadlymind.com/privacy/).

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and this new one. The button in the header changes between them, and a cookie remembers the choice. The branch `new-design` holds the finished state of this design, [`main`](https://github.com/Deadlymind/foldlab/tree/main) the classic one, and both are published together. `src/design/` explains how the change works. The classic design saves nothing, so there is nothing to take over from it, and links to a box that are copied in this design open in this design.

## How it is built

A static site with Next.js, React and TypeScript. The interesting parts have no dependency:

- **The folding model** (`src/box/blank.ts`, `src/box/structures`). A blank is a tree of rigid panels that hang on each other by creases. `pose(t)` gives every piece its place in space for any moment between flat and closed. Where creases form a closed loop, as in the roof of the gable box, the angles are solved instead of animated. The curved flaps of the pillow box follow the exact solution for a cylinder that is creased along a plane.
- **What the tests hold it to.** For every structure, in several sizes and thicknesses and at 81 moments of the folding: panels never stretch, never come apart at a crease and never pass through each other. The board folds about its middle, and the closed box has the size that was typed in, measured over its thickness.
- **Lines** (`src/box/lines.ts`). Cuts and creases are found from the panels alone: an edge that two joined panels share is a crease, every other edge is a cut, and where two flaps touch the board is cut once.
- **Nesting** (`src/box/nest.ts`). Blanks are described by their edges at each height and move together until those edges nearly touch, so the flaps of one reach into the hollows of the next.
- **The view** (`src/stage`). A small WebGL 2 renderer: print, light, a soft shadow and the cut edge of the board in three shaders. It times itself and draws more coarsely in motion on slow machines. Without WebGL the same box is drawn as SVG, sorted back to front by a tree of planes (`src/box/solid.ts`).
- **One list of marks** (`src/box/print.ts`) feeds the drawing on the screen, the texture of the box, the PDF, the SVG and the picture, so they cannot differ.
- **DXF** (`src/box/dxf.ts`) is written as plain R12 text in millimetres, with the layers `CUT`, `CREASE` and `GLUE`.

pdf-lib is the only library for files, and it is loaded when somebody asks for a PDF.

## Working on it

Node.js 26 and npm 12.

```
npm ci
npm run dev      # http://localhost:3000
npm run check    # lint, types, unit tests and the static build
npm run e2e      # the journeys in a real browser, against the build in out/
```

| Folder | What is in it |
| --- | --- |
| `src/box` | The engine: structures, folding, lines, print, nesting, SVG and DXF |
| `src/stage` | The 3D view and everything that is painted on a canvas |
| `src/draw` | The pattern, its rulers and the fold control |
| `src/home`, `src/editor`, `src/reading` | The three kinds of pages |
| `src/output` | The files that leave the app |
| `src/kit` | What this app shares with the others: palette, drafts, files in and out |
| `e2e` | Browser tests |

`npm run build` writes the site to `out/`; any static host can serve it. On a push to `main`, GitHub Actions checks the project and publishes the site as a release, without any secrets.
