import React, { Suspense, lazy, useCallback, useState } from 'react';
import { ArrowCounterClockwise, CircleNotch, WarningCircle } from '@phosphor-icons/react';
import { useSptiData } from './hooks/useSptiData.js';
import { SptiSidebar } from './components/SptiSidebar.jsx';
import { SptiTopBar } from './components/SptiTopBar.jsx';
import ExecutiveOverviewPage from './components/pages/ExecutiveOverviewPage.jsx';
import { formatTimestampWib } from './utils/sptiFormatters.js';

const GeospatialPage = lazy(() => import('./components/pages/GeospatialPage.jsx'));
const RidershipAnalyticsPage = lazy(() => import('./components/pages/RidershipAnalyticsPage.jsx'));
const OperationalPerformancePage = lazy(() => import('./components/pages/OperationalPerformancePage.jsx'));
const FinancialPerformancePage = lazy(() => import('./components/pages/FinancialPerformancePage.jsx'));
const AssetManagementPage = lazy(() => import('./components/pages/AssetManagementPage.jsx'));
const ForecastingPage = lazy(() => import('./components/pages/ForecastingPage.jsx'));
const ScenarioAnalysisPage = lazy(() => import('./components/pages/ScenarioAnalysisPage.jsx'));
const DataExplorerPage = lazy(() => import('./components/pages/DataExplorerPage.jsx'));
const MethodologyPage = lazy(() => import('./components/pages/MethodologyPage.jsx'));

const PAGE_META = {
  overview: {
    title: 'Executive Overview',
    subtitle: 'Ringkasan kinerja operasional, finansial, ridership, dan aset transportasi publik Kota Surabaya',
  },
  geospatial: {
    title: 'Geospatial Intelligence',
    subtitle: 'Analisis spasial 31 kecamatan Kota Surabaya, 765 titik pemberhentian, 17 koridor aktif, dan cakupan 400m',
  },
  ridership: {
    title: 'Ridership Analytics',
    subtitle: 'Analisis boardings aktual Suroboyo Bus & WiraWiri Suroboyo across 17 koridor',
  },
  operational: {
    title: 'Operational Performance',
    subtitle: 'Utilisasi 180 armada aktif di 17 koridor, ritase, vehicle-km, dan produktivitas penumpang',
  },
  financial: {
    title: 'Financial Performance',
    subtitle: 'Pendapatan tarif Rp5.000/pax, biaya subsidi BBM & pemeliharaan, serta alokasi anggaran 2022-2027',
  },
  assets: {
    title: 'Fleet & Stop Inventory',
    subtitle: 'Inventaris 180 armada aktif di 17 koridor dan audit 765 titik pemberhentian terklasifikasi',
  },
  forecasting: {
    title: 'Forecasting & Anomaly Detection',
    subtitle: 'Evaluasi backtest holdout 6 bulan, proyeksi 2026-12..2027-05, dan deteksi anomali historis',
  },
  scenario: {
    title: 'Scenario Analysis',
    subtitle: 'Simulator kebijakan ekspansi armada, tarif efektif, efisiensi BBM, dan sensitivitas 6 driver',
  },
  explorer: {
    title: 'Data Explorer',
    subtitle: 'Inspeksi tabel terstruktur 10 dataset SPTI dengan pencarian, pengurutan, dan ekspor CSV',
  },
  methodology: {
    title: 'Data & Methodology',
    subtitle: 'Kerangka CRISP-DM, taksonomi keandalan data, formula matematis, dan registri sumber',
  },
};

const DEFAULT_FILTERS = {
  year: 'Semua',
  month: 'Semua',
  dateRange: null,
  service: 'Semua',
  vehicleType: 'Semua',
  scenario: 'base',
  districtCode: null,
};

function SptiLoadingState() {
  return (
    <div
      className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-6"
      role="status"
      aria-live="polite"
    >
      <div className="max-w-md w-full spti-card p-8 text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#315B91] mb-4">
          <CircleNotch size={24} weight="bold" className="animate-spin" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-bold text-[#172B46] mb-2">
          Memuat Surabaya Public Transport Intelligence
        </h1>
        <p className="text-sm text-[#475569] leading-relaxed">
          Mengambil dataset tervalidasi untuk 31 kecamatan Kota Surabaya, 180 armada aktif di 17 koridor, serta data operasional dan anggaran.
        </p>
      </div>
    </div>
  );
}

function SptiErrorState({ message, onRetry }) {
  return (
    <div
      className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-6"
      role="alert"
    >
      <div className="max-w-lg w-full spti-card border-[#FECACA] p-8">
        <div className="flex items-start gap-4">
          <div className="shrink-0 w-11 h-11 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center text-[#C65353]">
            <WarningCircle size={24} weight="fill" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-bold text-[#172B46] mb-1">
              Gagal Memuat Dataset SPTI
            </h1>
            <p className="text-sm text-[#475569] mb-4 break-words">
              {message || 'Berkas JSON/GeoJSON SPTI tidak dapat diakses dari ./data/.'}
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#315B91] text-white text-sm font-semibold hover:bg-[#172B46] transition-colors"
            >
              <ArrowCounterClockwise size={16} weight="bold" aria-hidden="true" />
              <span>Coba Muat Ulang</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function PageSuspenseFallback() {
  return (
    <div className="spti-card p-10 flex items-center justify-center gap-3 text-sm font-medium text-[#475569]">
      <CircleNotch size={20} weight="bold" className="animate-spin text-[#315B91]" />
      <span>Memuat modul halaman...</span>
    </div>
  );
}

export default function App() {
  const {
    status,
    isRefreshing,
    spti,
    boundaries,
    stopsAssets,
    routes,
    sync,
    refreshNow,
    retry,
    error,
  } = useSptiData();

  const [activePage, setActivePage] = useState('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);

  const handleResetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
  }, []);

  const handleNavigatePage = useCallback((pageId) => {
    setActivePage(pageId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleInspectDistrict = useCallback((districtCode) => {
    setFilters((prev) => ({ ...prev, districtCode: districtCode || null }));
    setActivePage('geospatial');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (status === 'loading') {
    return <SptiLoadingState />;
  }

  if (status === 'error' || !spti || !boundaries || !stopsAssets) {
    return <SptiErrorState message={error} onRetry={retry} />;
  }

  const pageMeta = PAGE_META[activePage] || PAGE_META.overview;
  const sharedPageProps = {
    spti,
    boundaries,
    stopsAssets,
    routes,
    sync,
    filters,
    setFilters,
    onNavigatePage: handleNavigatePage,
    onInspectDistrict: handleInspectDistrict,
  };

  return (
    <div className="min-h-screen flex bg-[#F4F6F9] text-[#0F172A]">
      <SptiSidebar
        activePage={activePage}
        onSelectPage={handleNavigatePage}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        latestPeriod={spti.metadata?.ridership_latest_month}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <SptiTopBar
          pageTitle={pageMeta.title}
          pageSubtitle={pageMeta.subtitle}
          filters={filters}
          setFilters={setFilters}
          onResetFilters={handleResetFilters}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onRefresh={refreshNow}
          isRefreshing={isRefreshing}
          metadata={spti.metadata}
          onNavigatePage={handleNavigatePage}
        />

        <main className="flex-1 px-4 sm:px-6 py-5 max-w-[1440px] w-full mx-auto">
          <Suspense fallback={<PageSuspenseFallback />}>
            {activePage === 'overview' && <ExecutiveOverviewPage {...sharedPageProps} />}
            {activePage === 'geospatial' && <GeospatialPage {...sharedPageProps} />}
            {activePage === 'ridership' && <RidershipAnalyticsPage {...sharedPageProps} />}
            {activePage === 'operational' && <OperationalPerformancePage {...sharedPageProps} />}
            {activePage === 'financial' && <FinancialPerformancePage {...sharedPageProps} />}
            {activePage === 'assets' && <AssetManagementPage {...sharedPageProps} />}
            {activePage === 'forecasting' && <ForecastingPage {...sharedPageProps} />}
            {activePage === 'scenario' && <ScenarioAnalysisPage {...sharedPageProps} />}
            {activePage === 'explorer' && <DataExplorerPage {...sharedPageProps} />}
            {activePage === 'methodology' && <MethodologyPage {...sharedPageProps} />}
          </Suspense>
        </main>

        <footer className="bg-white border-t border-[#E2E8F0] mt-6">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#475569]">
            <div>
              Surabaya Public Transport Intelligence | Kota Surabaya (31 Kecamatan) | Suroboyo Bus &amp; WiraWiri Suroboyo
            </div>
            <div className="tabular-nums">
              {spti.metadata?.crs_storage || 'EPSG:4326'} /{' '}
              {spti.metadata?.crs_metric_calculation || 'EPSG:32749'} |{' '}
              {formatTimestampWib(spti.metadata?.generated_at_wib || spti.metadata?.generated_at_utc)}
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
