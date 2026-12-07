import type { PrismaClient } from "../../../generated/prisma/client.js";
import type { DashboardQuery } from "../application/DashboardService.js";

type CountSnapshot = Awaited<ReturnType<DashboardQuery["readCounts"]>>;

export class PrismaDashboardQuery implements DashboardQuery {
  constructor(private readonly database: PrismaClient) {}

  async readCounts(): Promise<CountSnapshot> {
    // One statement gives booking counts and active services the same PostgreSQL snapshot.
    const [snapshot] = await this.database.$queryRaw<
      { bookings: CountSnapshot["bookings"]; activeServices: bigint }[]
    >`
      SELECT
        COALESCE(jsonb_agg(jsonb_build_object('status', status, 'count', count)), '[]'::jsonb) AS bookings,
        (SELECT count(*) FROM services WHERE is_active) AS "activeServices"
      FROM (SELECT status, count(*) AS count FROM bookings GROUP BY status) AS status_counts
    `;
    if (!snapshot) throw new Error("Dashboard aggregate returned no row.");
    return { bookings: snapshot.bookings, activeServices: Number(snapshot.activeServices) };
  }
}
