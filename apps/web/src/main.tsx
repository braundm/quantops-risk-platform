import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./App";
import "./styles/global.css";
import "./styles/tangwesta.css";

const rootElement = document.getElementById("root");

if (rootElement === null) {
  throw new Error("Tangwesta root element is missing");
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
