import { DesignNote } from "@/design/DesignSwitch";
import { KeptHere } from "@/reading/kept";
import { metaOf } from "../meta";
import "@/reading/reading.css";

export const metadata = metaOf("/privacy/", "Privacy", "What FoldLab stores, where it stores it, and how to clear it.");

const parts = [
  ["Files stay on your device", "Pictures and logos are placed, folded and printed by this page itself. There is no server that could receive them, no account and no tracking."],
  ["Browser storage", "The box you are working on and the last eight before it are kept in the storage of this browser, with the pictures on them, so that a closed tab loses nothing. So are your unit, your paper, your language and your theme. Clearing the data of this site removes them all."],
  ["Without a connection", "Once you have opened the editor, the browser keeps a copy of the program. It then works offline, and nothing about your box is sent when you are online either."],
  ["Links to a box", "A link that you copy in the editor contains the structure and the measurements, not the artwork."],
  ["Downloads", "A file that you download is made by this page and goes straight to your device. Look through it for anything personal before you pass it on."],
] as const;

export default function Page() {
  return (
    <article className="page privacy">
      <h1>Your box never leaves this browser</h1>
      <div className="privacy-parts">
        <div className="privacy-text">
          {parts.map(([title, text]) => (
            <section key={title}>
              <h2>{title}</h2>
              <p>{text}</p>
              {title === "Browser storage" && <DesignNote />}
            </section>
          ))}
        </div>
        <KeptHere />
      </div>
    </article>
  );
}
