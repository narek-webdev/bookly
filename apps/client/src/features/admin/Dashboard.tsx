import {
  Activity,
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarX,
  CheckCircle2,
  Plus,
  Scissors,
} from "lucide-react";
import { formatInstant } from "../../shared/format";
import {
  ButtonLink,
  Card,
  Empty,
  ErrorState,
  Loading,
  PageHeader,
  StatusBadge,
  Table,
} from "../../shared/ui";
import { useAdminBookingsQuery } from "../bookings/bookingsApi";
import { useDashboardQuery } from "./dashboardApi";

const stats = [
  ["totalBookings", "Total bookings", CalendarDays, "indigo"],
  ["pendingBookings", "Pending", CalendarClock, "amber"],
  ["confirmedBookings", "Confirmed", CalendarCheck, "green"],
  ["completedBookings", "Completed", CheckCircle2, "blue"],
  ["cancelledBookings", "Cancelled", CalendarX, "slate"],
  ["activeServices", "Active services", Scissors, "indigo"],
] as const;

export function DashboardPage() {
  const dashboard = useDashboardQuery();
  const recent = useAdminBookingsQuery({ page: 1, limit: 5 });
  return (
    <>
      <PageHeader
        title="Overview"
        description="Monitor bookings and manage your appointment schedule."
        action={
          <ButtonLink to="/admin/services?create=1">
            <Plus size={18} aria-hidden /> Create service
          </ButtonLink>
        }
      />
      {dashboard.isError ? (
        <ErrorState error={dashboard.error} retry={dashboard.refetch} />
      ) : !dashboard.data ? (
        <Loading count={3} label="Loading dashboard statistics" />
      ) : (
        <div className="stat-grid">
          {stats.map(([key, label, Icon, color]) => (
            <Card className="stat" key={key}>
              <span className={`icon-tile stat-${color}`}>
                <Icon size={21} aria-hidden />
              </span>
              <div>
                <p>{label}</p>
                <strong>{dashboard.data[key]}</strong>
              </div>
            </Card>
          ))}
        </div>
      )}
      <div className="dashboard-links">
        <ButtonLink variant="secondary" to="/admin/slots">
          <CalendarDays size={17} aria-hidden /> Manage time slots
        </ButtonLink>
        <ButtonLink variant="secondary" to="/admin/bookings?status=PENDING">
          <Activity size={17} aria-hidden /> Review pending bookings
        </ButtonLink>
      </div>
      <section className="dashboard-recent">
        <div className="section-heading">
          <h2>Recent bookings</h2>
          <ButtonLink variant="quiet" to="/admin/bookings">
            All bookings <ArrowRight size={17} aria-hidden />
          </ButtonLink>
        </div>
        {recent.isError ? (
          <ErrorState error={recent.error} retry={recent.refetch} />
        ) : !recent.currentData ? (
          <Loading label="Loading recent bookings" />
        ) : recent.currentData.items.length ? (
          <Table
            label="Recent bookings"
            headings={["Customer", "Service", "Appointment", "Status"]}
          >
            {recent.currentData.items.map((booking) => (
              <tr key={booking.id}>
                <td>
                  <strong>
                    {booking.customer.firstName} {booking.customer.lastName}
                  </strong>
                </td>
                <td>{booking.service.name}</td>
                <td>{formatInstant(booking.slot.startTime)}</td>
                <td>
                  <StatusBadge status={booking.status} />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty title="No bookings yet">New appointments will appear here.</Empty>
        )}
      </section>
    </>
  );
}
