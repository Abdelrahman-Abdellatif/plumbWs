// Serve Excalidraw fonts from our own server so everything works offline.
(window as any).EXCALIDRAW_ASSET_PATH = window.location.origin + "/";

import React from "react";
import ReactDOM from "react-dom/client";
import "./styles.css";
import "./lib/theme";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
