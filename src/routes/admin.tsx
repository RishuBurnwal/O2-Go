import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";

import { AdminAuthProvider, useAdminAuth } from "@/components/admin/AdminAuth";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin | O2 Go" }, { name: "robots", content: "noindex" }] }),
  component: AdminLayout,
});

function AdminGate() {
  const { ready, username } = useAdminAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isLoginPage = pathname === "/admin" || pathname === "/admin/";

  useEffect(() => {
    if (ready && !username && !isLoginPage) {
      void navigate({ to: "/admin" });
    }
  }, [ready, username, isLoginPage, navigate]);

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas text-sm font-semibold text-muted-foreground">
        Loading admin…
      </div>
    );
  }

  return <Outlet />;
}

function AdminLayout() {
  return (
    <AdminAuthProvider>
      <AdminGate />
    </AdminAuthProvider>
  );
}
