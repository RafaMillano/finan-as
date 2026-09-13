import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import App from "./App.tsx";
import { AuthProvider } from "@/contexts/AuthContext";
import { FamilyProvider } from "@/contexts/FamilyContext";
import { FinanceDataProvider } from "@/contexts/FinanceDataContext";
import { RecurringBillsProvider } from "@/contexts/RecurringBillsContext";
import { AssistantProvider } from "@/contexts/AssistantContext";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <FamilyProvider>
          <FinanceDataProvider>
            <RecurringBillsProvider>
              <AssistantProvider>
                <App />
              </AssistantProvider>
            </RecurringBillsProvider>
          </FinanceDataProvider>
        </FamilyProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
