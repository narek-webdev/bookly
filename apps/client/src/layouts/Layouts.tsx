import { CalendarDays, LayoutDashboard, LogOut, Menu, Scissors, Ticket, X } from "lucide-react";
import { Suspense, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth, useLogoutMutation } from "../features/auth/authApi";
import { apiError } from "../shared/api";
import { useNotify } from "../shared/notifications";
import { Button, ButtonLink, Loading } from "../shared/ui";

function Brand() {
  return (
    <Link className="brand" to="/">
      <span>
        <CalendarDays size={20} aria-hidden />
      </span>
      Bookly<span className="brand-dot">.</span>
    </Link>
  );
}

function Logout() {
  const [logout, { isLoading }] = useLogoutMutation();
  const navigate = useNavigate();
  const notify = useNotify();
  async function signOut() {
    try {
      await logout().unwrap();
      navigate("/", { replace: true });
      notify("Signed out.");
    } catch (error) {
      notify(`Sign-out could not be verified. ${apiError(error).message}`, "error");
    }
  }
  return (
    <Button variant="quiet" busy={isLoading} onClick={() => void signOut()}>
      <LogOut size={17} aria-hidden /> Sign out
    </Button>
  );
}

function PublicNavigation() {
  const auth = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <header className="public-header">
      <div className="container public-bar">
        <Brand />
        <Button
          className="menu-toggle"
          variant="secondary"
          aria-expanded={open}
          aria-controls="public-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
        </Button>
        <nav
          id="public-nav"
          className={open ? "public-nav is-open" : "public-nav"}
          aria-label="Main navigation"
        >
          <div className="nav-links">
            <NavLink to="/" end>
              Home
            </NavLink>
            <NavLink to="/services">Services</NavLink>
            {auth.state === "authenticated" &&
              (auth.user.role === "ADMIN" ? (
                <NavLink to="/admin">Dashboard</NavLink>
              ) : (
                <NavLink to="/account/bookings">My Bookings</NavLink>
              ))}
          </div>
          <div className="nav-account">
            {auth.state === "guest" && (
              <>
                <NavLink to="/login">Sign in</NavLink>
                <ButtonLink to="/register">Create account</ButtonLink>
              </>
            )}
            {auth.state === "authenticated" && (
              <>
                <span className="account-name">
                  {auth.user.firstName} {auth.user.lastName}
                </span>
                <Logout />
              </>
            )}
            {auth.state === "error" && (
              <Button variant="quiet" onClick={() => void auth.retry()}>
                Retry session
              </Button>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}

export function PublicLayout() {
  const { pathname } = useLocation();
  return (
    <div className="public-layout">
      <a href="#main-content" className="skip">
        Skip to main content
      </a>
      <PublicNavigation key={pathname} />
      <main id="main-content" className="public-main">
        <Suspense fallback={<Loading label="Loading page" />}>
          <Outlet />
        </Suspense>
      </main>
      <footer className="public-footer">
        <div className="container footer-inner">
          <Brand />
          <p>Appointments in Yerevan, Armenia</p>
          <Link to="/services">Browse services</Link>
        </div>
      </footer>
    </div>
  );
}

const adminLinks = [
  ["/admin", "Overview", LayoutDashboard],
  ["/admin/services", "Services", Scissors],
  ["/admin/slots", "Time slots", CalendarDays],
  ["/admin/bookings", "Bookings", Ticket],
] as const;

function AdminNavigation() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="admin-brand">
        <Brand />
        <Button
          className="menu-toggle"
          variant="secondary"
          aria-label={open ? "Close admin menu" : "Open admin menu"}
          aria-expanded={open}
          aria-controls="admin-nav"
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
        </Button>
      </div>
      <nav
        id="admin-nav"
        className={open ? "admin-nav is-open" : "admin-nav"}
        aria-label="Administrator navigation"
      >
        {adminLinks.map(([path, name, Icon]) => (
          <NavLink key={path} to={path} end>
            <Icon size={19} aria-hidden /> {name}
          </NavLink>
        ))}
        <Link to="/services" className="admin-public">
          View public catalog
        </Link>
      </nav>
    </>
  );
}

export function AdminLayout() {
  const auth = useAuth();
  const { pathname } = useLocation();
  if (auth.state !== "authenticated") return null;
  const { firstName, lastName } = auth.user;
  return (
    <div className="admin-layout">
      <a href="#main-content" className="skip">
        Skip to main content
      </a>
      <aside className="admin-sidebar">
        <AdminNavigation key={pathname} />
      </aside>
      <div className="admin-workspace">
        <header className="admin-header">
          <span className="admin-header-title">Administrator workspace</span>
          <div className="admin-account">
            <span className="avatar" aria-hidden>
              {firstName[0]}
              {lastName[0]}
            </span>
            <div>
              <strong>
                {firstName} {lastName}
              </strong>
              <small>Administrator</small>
            </div>
            <Logout />
          </div>
        </header>
        <main id="main-content" className="admin-content">
          <Suspense fallback={<Loading label="Loading administrator page" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
