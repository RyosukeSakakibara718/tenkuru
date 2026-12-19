import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { StoreProvider } from "./store";
import { CatalogContext, InspectorProvider, Button } from "./ui";
import { loadCatalog } from "./catalog";
import "./style.css";
class Boundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    return this.state.error ? (
      <div className="boot">
        <h1>画面を開けませんでした</h1>
        <p>保存済みのデータは保持しています。</p>
        <pre>{this.state.error.message}</pre>
        <Button variant="primary" onClick={() => location.reload()}>
          再読み込み
        </Button>
      </div>
    ) : (
      this.props.children
    );
  }
}
function Root() {
  const [catalog, setCatalog] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    loadCatalog()
      .then(setCatalog)
      .catch((e) => setError(e.message));
  }, []);
  return catalog ? (
    <CatalogContext.Provider value={catalog}>
      <StoreProvider>
        <InspectorProvider>
          <App />
        </InspectorProvider>
      </StoreProvider>
    </CatalogContext.Provider>
  ) : (
    <div className="boot">
      <img src="./assets/icon.png" width="68" alt="" />
      <h2>TENKURU</h2>
      <p>{error || "カードと盤面を準備しています…"}</p>
      {error && <Button onClick={() => location.reload()}>再読み込み</Button>}
    </div>
  );
}
createRoot(document.getElementById("root")).render(
  <Boundary>
    <Root />
  </Boundary>,
);
