import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "chord-render/fonts.css";
import "./styles/site.css";
import { App } from "./App";
import { readPageConfig } from "./paths";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App {...readPageConfig(document)} />
    </StrictMode>,
  );
}
