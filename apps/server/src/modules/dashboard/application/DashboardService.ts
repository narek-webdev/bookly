import { BookingStatus, type DashboardDTO } from "@bookly/shared";

export interface DashboardQuery {
  readCounts(): Promise<{
    bookings: { status: BookingStatus; count: number }[];
    activeServices: number;
  }>;
}

export class DashboardService {
  constructor(private readonly query: DashboardQuery) {}

  async getStatistics(): Promise<DashboardDTO> {
    const { bookings, activeServices } = await this.query.readCounts();
    const counts = new Map(bookings.map(({ status, count }) => [status, count]));
    const pendingBookings = counts.get(BookingStatus.PENDING) ?? 0;
    const confirmedBookings = counts.get(BookingStatus.CONFIRMED) ?? 0;
    const cancelledBookings = counts.get(BookingStatus.CANCELLED) ?? 0;
    const completedBookings = counts.get(BookingStatus.COMPLETED) ?? 0;
    return {
      totalBookings: pendingBookings + confirmedBookings + cancelledBookings + completedBookings,
      pendingBookings,
      confirmedBookings,
      cancelledBookings,
      completedBookings,
      activeServices,
    };
  }
}
