import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./styles/tokens.css";
import "./styles/global.css";
import { CONTENT } from "./content";
import { App } from "./components/App";

for (const [key, value] of Object.entries(CONTENT.vars)) {
  document.documentElement.style.setProperty(key, value);
}

document.title = CONTENT.title;
const desc = document.querySelector('meta[name="description"]');
if (desc) desc.setAttribute("content", CONTENT.description);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);
