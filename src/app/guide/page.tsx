import { FoldingOrder, NamedPattern, SizedBox } from "@/reading/figures";
import { metaOf } from "../meta";
import "@/draw/draw.css";
import "@/reading/reading.css";

export const metadata = metaOf("/guide/", "How it works", "From three measurements to a folded box: measuring, print, printing at actual size, cutting and the folding order of every structure.");

export default function Page() {
  return (
    <article className="page manual">
      <header>
        <h1>From flat to box</h1>
        <p className="page-lead">You need a printer, a knife, a steel ruler and something blunt to score with, such as an empty ballpoint. Allow half an hour for the first one.</p>
      </header>

      <section className="manual-step">
        <div>
          <h2>Measure the outside</h2>
          <p>Choose a structure and type width, depth and height of the closed box. The pattern is worked out from them, with every flap and tab.</p>
          <p>Enter the thickness of your board too. The pattern allows for it at every fold, so the outside of the closed box has the size you typed.</p>
        </div>
        <SizedBox />
      </section>

      <section className="manual-step">
        <div>
          <h2>Print where it will be seen</h2>
          <p>Every panel takes text, marks and pictures, and shows them the right way up on the closed box. Print can also run around all four walls.</p>
          <p>The hatched flap is for glue. It stays blank, because glue does not hold on ink.</p>
        </div>
        <NamedPattern />
      </section>

      <section className="manual-step">
        <div>
          <h2>Print at 100 %</h2>
          <p>Choose actual size in the print window, not fit to page. Then hold a ruler to the line at the foot of the page. If it is not as long as it says, the scale is wrong.</p>
          <p>A pattern that needs several pages repeats 8 mm at every join. Where a page says so, cut off its margin, lay the edge on the dashed line of the page before it and tape the two together. The half squares in the margins then meet.</p>
        </div>
        <div>
          <h2>Score, then cut</h2>
          <p>Go over the blue lines with the blunt tool and the ruler, on the printed side. Board that has been scored folds straight; board that has not breaks.</p>
          <p>Cut along the red lines last. Once the blank is loose, it is hard to score.</p>
        </div>
      </section>

      <FoldingOrder />
    </article>
  );
}
