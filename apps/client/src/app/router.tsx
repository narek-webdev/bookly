import { Component, lazy, type ReactNode } from "react";
import { Route, Routes } from "react-router-dom";
import { GuestOnly, RequireAuth, RequireRole } from "../features/auth/guards";
import { BookingPage } from "../features/bookings/BookingPage";
import { MyBookingsPage } from "../features/bookings/MyBookings";
import { HomePage, ServiceDetailsPage, ServicesPage } from "../features/services/PublicPages";
import { AdminLayout, PublicLayout } from "../layouts/Layouts";
import { ButtonLink, Empty } from "../shared/ui";

const LoginPage = lazy(() =>
  import("../features/auth/AuthPages").then(({ LoginPage }) => ({ default: LoginPage })),
);
const RegisterPage = lazy(() =>
  import("../features/auth/AuthPages").then(({ RegisterPage }) => ({ default: RegisterPage })),
);

const AdminBookingsPage = lazy(() =>
  import("../features/admin/AdminBookings").then(({ AdminBookingsPage }) => ({
    default: AdminBookingsPage,
  })),
);
const AdminServicesPage = lazy(() =>
  import("../features/admin/AdminServices").then(({ AdminServicesPage }) => ({
    default: AdminServicesPage,
  })),
);
const AdminSlotsPage = lazy(() =>
  import("../features/admin/AdminSlots").then(({ AdminSlotsPage }) => ({
    default: AdminSlotsPage,
  })),
);
const DashboardPage = lazy(() =>
  import("../features/admin/Dashboard").then(({ DashboardPage }) => ({ default: DashboardPage })),
);

class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <main className="container page">
          <Empty title="Bookly could not display this page">
            <a className="text-link" href="/">
              Return to Bookly
            </a>
          </Empty>
        </main>
      );
    return this.props.children;
  }
}

export function AppRoutes() {
  return (
    <PageBoundary>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<HomePage />} />
          <Route path="services" element={<ServicesPage />} />
          <Route path="services/:id" element={<ServiceDetailsPage />} />
          <Route element={<GuestOnly />}>
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
          </Route>
          <Route element={<RequireAuth />}>
            <Route element={<RequireRole role="CUSTOMER" />}>
              <Route path="book/:serviceId" element={<BookingPage />} />
              <Route path="account/bookings" element={<MyBookingsPage />} />
            </Route>
          </Route>
          <Route
            path="forbidden"
            element={
              <div className="container page">
                <Empty title="Access restricted">
                  <p>This page requires a different account role.</p>
                  <ButtonLink to="/services" variant="secondary">
                    Browse services
                  </ButtonLink>
                </Empty>
              </div>
            }
          />
          <Route
            path="*"
            element={
              <div className="container page">
                <Empty title="Page not found">
                  <ButtonLink to="/" variant="secondary">
                    Go home
                  </ButtonLink>
                </Empty>
              </div>
            }
          />
        </Route>
        <Route element={<RequireAuth />}>
          <Route element={<RequireRole role="ADMIN" />}>
            <Route path="admin" element={<AdminLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="services" element={<AdminServicesPage />} />
              <Route path="slots" element={<AdminSlotsPage />} />
              <Route path="bookings" element={<AdminBookingsPage />} />
            </Route>
          </Route>
        </Route>
      </Routes>
    </PageBoundary>
  );
}
