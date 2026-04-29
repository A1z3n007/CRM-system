import { Suspense, lazy, useEffect, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";

import SideBar from "./components/SideBar.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import ConnectionBadge from "./components/ConnectionBadge.jsx";
import ChatWidget from "./components/ChatWidget.jsx";

const DealsList = lazy(() => import("./pages/DealsList.jsx"));
const DealDetail = lazy(() => import("./pages/DealDetail.jsx"));
const Kpi = lazy(() => import("./pages/Kpi.jsx"));
const Login = lazy(() => import("./pages/Login.jsx"));
const TasksPage = lazy(() => import("./pages/Tasks.jsx"));
const CustomersPage = lazy(() => import("./pages/Customers.jsx"));
const UserAdminPage = lazy(() => import("./pages/UserAdmin.jsx"));
const PlanFactPage = lazy(() => import("./pages/PlanFact.jsx"));
const ReferenceManagerPage = lazy(() => import("./pages/ReferenceManager.jsx"));
const DataImportPage = lazy(() => import("./pages/DataImport.jsx"));
const ProfilePage = lazy(() => import("./pages/ProfilePage.jsx"));

function AppLayout() {
  const location = useLocation();
  const showSidebar = location.pathname !== "/login";
  const [sidebarPinnedCollapsed, setSidebarPinnedCollapsed] = useState(false);
  const [sidebarHover, setSidebarHover] = useState(false);

  useEffect(() => {
    if (!showSidebar) {
      setSidebarHover(false);
    }
  }, [showSidebar]);

  const isSidebarCollapsed =
    showSidebar && sidebarPinnedCollapsed && !sidebarHover;

  const appClassNames = [
    "app",
    showSidebar ? "" : "app--no-sidebar",
    isSidebarCollapsed ? "app--sidebar-collapsed" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const handleToggleCollapse = () => {
    setSidebarPinnedCollapsed((prev) => {
      const next = !prev;
      if (!next) {
        setSidebarHover(false);
      }
      return next;
    });
  };

  const handleHoverChange = (hovering) => {
    if (!sidebarPinnedCollapsed) {
      setSidebarHover(false);
      return;
    }
    setSidebarHover(Boolean(hovering));
  };

  return (
    <div className={appClassNames}>
      {showSidebar && (
        <SideBar
          collapsed={isSidebarCollapsed}
          pinnedCollapsed={sidebarPinnedCollapsed}
          onToggleCollapse={handleToggleCollapse}
          onHoverChange={handleHoverChange}
        />
      )}

      <main className="main">
        {showSidebar && <ConnectionBadge />}
        <Suspense fallback={<div className="page page-loading">Загрузка...</div>}>
          <Routes>
            <Route path="/login" element={<Login />} />

            <Route element={<ProtectedRoute />}>
              <Route index element={<DealsList />} />
              <Route path="deals/:id" element={<DealDetail />} />
              <Route path="kpi" element={<Kpi />} />
              <Route path="reports/plan-fact" element={<PlanFactPage />} />
              <Route path="admin/users" element={<UserAdminPage />} />
              <Route path="tasks" element={<TasksPage />} />
              <Route path="customers" element={<CustomersPage />} />
              <Route path="references" element={<ReferenceManagerPage />} />
              <Route path="data/import" element={<DataImportPage />} />
              <Route path="profile" element={<ProfilePage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        {showSidebar && <ChatWidget />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppLayout />
    </BrowserRouter>
  );
}
