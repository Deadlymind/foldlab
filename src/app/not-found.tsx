import { metaOf } from "./meta";

export const metadata = { ...metaOf("/404/", "Page not found"), robots: { index: false } };
export default function NotFound() {
  return (
    <section className="notice">
      <h1>This page is an offcut</h1>
      <p>Nothing was printed at this address. The boxes are in the editor.</p>
      <p className="notice-links">
        <a className="button ink" href="/editor/">
          Open the editor
        </a>
        <a href="/">Home</a>
      </p>
    </section>
  );
}
