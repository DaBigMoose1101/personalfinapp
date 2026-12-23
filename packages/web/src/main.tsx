import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { App } from "./App.tsx";
import { takeToken } from "./session.ts";
import "./styles.css";

// FACTORY:BEGIN render-app
/**
 * Takes the token with takeToken(window.location, window.history, window.sessionStorage), then
 * renders into `root`: <StrictMode><App key={token} token={token} /></StrictMode>. The key makes
 * a new token remount the page, so it loads again. (A null token needs a key too: use "".)
 */
function renderApp(root: Root): void {
  const token = takeToken(window.location, window.history, window.sessionStorage);
  root.render(<StrictMode><App key={token ?? ""} token={token} /></StrictMode>);
}
// FACTORY:END render-app

const element = document.getElementById("root");
if (!element) throw new Error("index.html has no #root element");

const root = createRoot(element);
renderApp(root);
// A new link pasted into an open tab changes only the part after "#".
window.addEventListener("hashchange", () => renderApp(root));
