import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router";
import { AppProvider, useApp } from "./context";
import { Layout } from "./components/Layout";
import type { Actor } from "./data/schema";
import { BuildingPage } from "./pages/BuildingPage";
import { BuyerPage } from "./pages/BuyerPage";
import { CalculatorPage } from "./pages/CalculatorPage";
import { ClientPage } from "./pages/ClientPage";
import { ClientsPage } from "./pages/ClientsPage";
import { ConstructionPage } from "./pages/ConstructionPage";
import { DebtorsPage } from "./pages/DebtorsPage";
import { DirectorPage } from "./pages/DirectorPage";
import { LogPage } from "./pages/LogPage";
import { LoginPage } from "./pages/LoginPage";
import { NotFound } from "./pages/NotFound";
import { AdminPage } from "./pages/AdminPage";
import { TelegramPage } from "./pages/TelegramPage";
import { IS_ADMIN_APP } from "./appMode";

function RequireRole({ only }: { only?: Actor }) {
  const { role } = useApp();
  if (!role) return <Navigate to="/kirish" replace />;
  if (only && role !== only) return <NotFound text="Bu sahifa faqat admin uchun." />;
  return <Outlet />;
}

export function Root() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/kirish" element={<LoginPage />} />
          {IS_ADMIN_APP ? (
            <Route element={<RequireRole only="director" />}>
              <Route element={<Layout />}>
                <Route index element={<AdminPage />} />
                <Route path="jurnal" element={<LogPage />} />
                <Route path="mijozlar/:id" element={<ClientPage />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Route>
          ) : (
          <>
          <Route path="/x/:code" element={<BuyerPage />} />
          <Route element={<RequireRole />}>
            <Route element={<Layout />}>
              <Route index element={<BuildingPage />} />
              <Route path="kalkulyator" element={<CalculatorPage />} />
              <Route path="mijozlar" element={<ClientsPage />} />
              <Route path="mijozlar/:id" element={<ClientPage />} />
              <Route path="qarzdorlar" element={<DebtorsPage />} />
              <Route path="qurilish" element={<ConstructionPage />} />
              <Route path="telegram" element={<TelegramPage />} />
              <Route element={<RequireRole only="director" />}>
                <Route path="direktor" element={<DirectorPage />} />
                <Route path="jurnal" element={<LogPage />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Route>
          </Route>
          </>
          )}
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
