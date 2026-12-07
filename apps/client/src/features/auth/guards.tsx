import { Navigate, Outlet, useLocation } from "react-router-dom";
import { idParamsSchema, type UserRole } from "@bookly/shared";
import { ErrorState, Loading } from "../../shared/ui";
import { useAuth } from "./authApi";

export function safeCustomerDestination(value: unknown) {
  if (value === "/account/bookings" || value === "/services") return value;
  if (typeof value === "string" && value.startsWith("/book/")) {
    const id = value.slice(6);
    if (idParamsSchema.safeParse({ id }).success) return value;
  }
  return "/services";
}

export function RequireAuth() {
  const auth = useAuth();
  const { pathname } = useLocation();
  if (auth.state === "loading") return <Loading label="Checking your session" />;
  if (auth.state === "error") return <ErrorState error={auth.error} retry={auth.retry} />;
  if (auth.state === "guest")
    return <Navigate to="/login" replace state={{ returnTo: pathname }} />;
  return <Outlet key={auth.user.id} />;
}

export function RequireRole({ role }: { role: UserRole }) {
  const auth = useAuth();
  if (auth.state !== "authenticated") return null;
  return auth.user.role === role ? <Outlet /> : <Navigate to="/forbidden" replace />;
}

export function GuestOnly() {
  const auth = useAuth();
  const { state } = useLocation();
  if (auth.state === "loading") return <Loading label="Checking your session" />;
  if (auth.state === "error") return <ErrorState error={auth.error} retry={auth.retry} />;
  if (auth.state === "authenticated") {
    return (
      <Navigate
        to={auth.user.role === "ADMIN" ? "/admin" : safeCustomerDestination(state?.returnTo)}
        replace
      />
    );
  }
  return <Outlet />;
}
