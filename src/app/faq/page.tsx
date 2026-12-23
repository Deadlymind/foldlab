import { metaOf } from "../meta";
import "@/reading/reading.css";

export const metadata = metaOf("/faq/", "FAQ", "Answers about measuring, printing, cutting and folding a box with FoldLab.");

const answers = [
  ["Can I print large boxes?", "Yes. Print the PDF across several sheets and join them along the guides. Try it with a paper model first."],
  ["Which measurements do I enter?", "The outside of the closed box: a tray without its lid, a gable box without its roof. The editor also shows how much fits inside, because board has a thickness of its own."],
  ["Which board can I use?", "Anything from 0.2 mm paper to 5 mm corrugated board. Enter the thickness, and tabs and inner flaps are cut a little narrower so that they slide in."],
  ["Why is the glue flap blank?", "Ink keeps glue from holding. The flap is left out of the artwork in every file, and hatched so that you find it."],
  ["Which file does a cutting machine need?", "Most take DXF or SVG. Cut lines and crease lines lie on layers of their own, so each can get its own tool."],
  ["Why does my print have the wrong size?", "The print window has shrunk the page to fit the paper. Choose 100 % or actual size, then hold a ruler to the line at the foot of the page."],
  ["Where are my files processed?", "Your files are processed in this tab."],
  ["What does this browser remember?", "The box you worked on last, up to eight before it, the unit and paper you chose, your language, your theme and your choice of design. The privacy page shows the saved work and clears it."],
  ["How do I keep my work?", "The editor saves the box in this browser while you work. To keep it elsewhere, or to give it to somebody, download it as a FoldLab file and open that file again later."],
] as const;

export default function Page() {
  return (
    <article className="page answers">
      <div>
        <h1>Before you cut</h1>
        <p className="answers-links">
          <a className="button ink" href="/editor/">
            Open the editor
          </a>
          <a href="/guide/">How it works</a>
        </p>
      </div>
      <div className="answers-list">
        {answers.map(([question, answer], index) => (
          <details key={question} open={index === 0}>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </article>
  );
}
