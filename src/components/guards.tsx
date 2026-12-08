import type { ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function FullPageLoading({ label = "加载中…" }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-sm text-slate-500">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
      <span>{label}</span>
    </div>
  );
}

export function RequireAuth() {
  const { session, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <FullPageLoading />;
  }
  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  const active = session.account.role === "admin" || session.account.status === "active";
  const allowed = location.pathname === "/pending" || location.pathname === "/forbidden";
  if (!active && !allowed) {
    return <Navigate to="/pending" replace />;
  }
  return <Outlet />;
}

export function RequirePage({ page, children }: { page: string; children: ReactNode }) {
  const { hasPage, loading } = useAuth();

  if (loading) {
    return <FullPageLoading />;
  }
  if (!hasPage(page)) {
    return <Navigate to="/forbidden" replace />;
  }
  return <>{children}</>;
}
