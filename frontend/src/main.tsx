import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import "./index.css";
import { AuthProvider } from "./auth/AuthProvider.tsx";
import App from "./App.tsx";
import { queryClient } from "./common/queryClient.ts";
import IntroScreen from "./components/IntroScreen.tsx";
import { watchForNewVersion } from "./updates.ts";

watchForNewVersion();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <App />
          <IntroScreen />
        </AuthProvider>
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>,
);
