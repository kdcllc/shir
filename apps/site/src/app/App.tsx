import { Landing, Verify, type PageProps } from "./components/Pages";
import type { PageId } from "./paths";

export function App({ page, ...props }: PageProps & { page: PageId }) {
  return page === "verify" ? (
    <Verify lang={props.lang} />
  ) : (
    <Landing {...props} />
  );
}
