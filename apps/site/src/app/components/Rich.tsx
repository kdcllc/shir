import { Fragment, type ReactNode } from "react";

/** Render `code` spans (backticks) as LTR-isolated code inside any-direction text. */
export function Rich({ text }: { text: string }): ReactNode {
  const parts = text.split("`");
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <code key={i} dir="ltr">
            {p}
          </code>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}
