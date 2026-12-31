export const dynamic = "force-dynamic";
import { 
  getDashboardStats, 
  getWeeklyTrend, 
  getMethodDistribution, 
  getRecentScans,
} from "./actions";
import { getDashboardPoin } from "./poin-actions";
import { DashboardClient } from "./DashboardClient";
import { enforceCabangFilter, requireAdminPage } from "@/lib/auth-guard";
import { getDashboardNotificationsOverview } from "@/lib/admin-notifications";
import { isFeatureLocked } from "@/lib/features";
import { getTenantLockedFeaturesById } from "@/lib/tenant";

export default async function DashboardPage(props: { searchParams: Promise<any> }) {
  const session = await requireAdminPage();
  const enforcedCabang = enforceCabangFilter(session);
  const lockedFeatures = await getTenantLockedFeaturesById(enforcedCabang);
  const isPoinLocked = isFeatureLocked(lockedFeatures, "laporan.poin");
  const searchParams = await props.searchParams;
  // Extract date range from search params if any
  const start = searchParams?.start || null;
  const end = searchParams?.end || null;
  const filterParams = { start, end };

  // Fetch initial data on the server side
  const [stats, trend, distribution, recentScans, poinStats, notifOverview] = await Promise.all([
    getDashboardStats(filterParams),
    getWeeklyTrend(filterParams),
    getMethodDistribution(filterParams),
    getRecentScans(filterParams),
    isPoinLocked ? Promise.resolve({ top3: [], bottom3: [] }) : getDashboardPoin(),
    getDashboardNotificationsOverview(enforcedCabang, lockedFeatures),
  ]);

  return (
    <div className="p-4 md:p-8">
      <DashboardClient 
        initialStats={stats}
        initialTrend={trend}
        initialDistribution={distribution}
        initialRecentScans={recentScans}
        initialPoinStats={poinStats}
        initialStart={start}
        initialEnd={end}
        initialNotifOverview={notifOverview}
        lockedFeatures={lockedFeatures}
      />
    </div>
  );
}

