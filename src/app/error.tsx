"use client";
import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <section className="notice">
      <h1>The page came unglued</h1>
      <p>Something went wrong while it was drawn. Your box is saved in this browser, so trying again loses nothing.</p>
      <p className="notice-links">
        <button className="button ink" type="button" onClick={reset}>
          Try again
        </button>
        <a href="/privacy/#clear">Clear saved work</a>
      </p>
    </section>
  );
}
