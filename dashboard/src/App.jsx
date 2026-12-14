import React, { useCallback, useMemo, useState } from 'react';
import { useDashboardData } from './hooks/useDashboardData.js';
import { ErrorState, LoadingState } from './components/StateViews.jsx';
import { HeaderNav } from './components/HeaderNav.jsx';
import { KpiHeroStrip } from './components/KpiHeroStrip.jsx';
import { FilterBar } from './components/FilterBar.jsx';
import { TabMapView } from './components/TabMapView.jsx';
import { TabComparisonView } from './components/TabComparisonView.jsx';
import { TabDataRidershipView } from './components/TabDataRidershipView.jsx';
import { TabSourcesView } from './components/TabSourcesView.jsx';
import { formatTimestampWib } from './utils/formatters.js';

export default function App() {
  const {
    status,
    isRefreshing,
    data,
    boundaries,
    stops,
    routes,
    sync,
    autoSync,
    setAutoSync,
    refreshNow,
    error,
    retry,
  } = useDashboardData();

  const [activeTab, setActiveTab] = useState('map');
  const [selectedRegency, setSelectedRegency] = useState('Semua');
  const [selectedTier, setSelectedTier] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCode, setSelectedCode] = useState(null);

  const regencyOptions = useMemo(() => {
    if (!data?.regency_summary) return [];
    return data.regency_summary.map((r) => r.regency_city);
  }, [data]);

  const tierOptions = useMemo(() => {
    if (!data?.kecamatan) return [];
    const seen = new Set();
    for (const k of data.kecamatan) {
      if (k.priority_tier) seen.add(k.priority_tier);
    }
    const order = ['Prioritas Tinggi', 'Prioritas Menengah', 'Relatif Terlayani'];
    return Array.from(seen).sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b, 'id');
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  }, [data]);

  const filteredKecamatan = useMemo(() => {
    if (!data?.kecamatan) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.kecamatan.filter((k) => {
      if (selectedRegency !== 'Semua' && k.regency_city !== selectedRegency) {
        return false;
      }
      if (selectedTier !== 'Semua' && k.priority_tier !== selectedTier) {
        return false;
      }
      if (q) {
        const matchDistrict = (k.district || '').toLowerCase().includes(q);
        const matchRegency = (k.regency_city || '').toLowerCase().includes(q);
        const matchCode = (k.bps_region_code || '').toLowerCase().includes(q);
        if (!matchDistrict && !matchRegency && !matchCode) return false;
      }
      return true;
    });
  }, [data, selectedRegency, selectedTier, searchQuery]);

  const isFiltered =
    selectedRegency !== 'Semua' || selectedTier !== 'Semua' || searchQuery.trim() !== '';

  const handleResetFilters = useCallback(() => {
    setSelectedRegency('Semua');
    setSelectedTier('Semua');
    setSearchQuery('');
  }, []);

  const handleInspectOnMap = useCallback((bpsCode) => {
    setSelectedCode(bpsCode);
    setActiveTab('map');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (status === 'loading') {
    return <LoadingState />;
  }

  if (status === 'error' || !data || !boundaries || !stops) {
    return <ErrorState message={error} onRetry={retry} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A] overflow-x-hidden">
      <HeaderNav
        metadata={data.metadata}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        sync={sync}
        isRefreshing={isRefreshing}
        autoSync={autoSync}
        onToggleAutoSync={() => setAutoSync((v) => !v)}
        onRefresh={refreshNow}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5">
        <KpiHeroStrip
          kpis={data.kpis}
          kecamatan={data.kecamatan}
          filteredCount={filteredKecamatan.length}
          isFiltered={isFiltered}
        />

        {activeTab !== 'sources' && (
          <FilterBar
            regencyOptions={regencyOptions}
            tierOptions={tierOptions}
            selectedRegency={selectedRegency}
            onRegencyChange={setSelectedRegency}
            selectedTier={selectedTier}
            onTierChange={setSelectedTier}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            filteredCount={filteredKecamatan.length}
            totalCount={data.kpis.total_kecamatan}
            onReset={handleResetFilters}
          />
        )}

        {activeTab === 'map' && (
          <TabMapView
            boundaries={boundaries}
            stops={stops}
            routes={routes}
            filteredKecamatan={filteredKecamatan}
            allKecamatan={data.kecamatan}
            selectedCode={selectedCode}
            onSelectCode={setSelectedCode}
            onResetFilters={handleResetFilters}
          />
        )}

        {activeTab === 'comparison' && (
          <TabComparisonView
            regencySummary={data.regency_summary}
            kpis={data.kpis}
            metadata={data.metadata}
            crispDmModel={data.crisp_dm_model}
            filteredKecamatan={filteredKecamatan}
            onInspectOnMap={handleInspectOnMap}
            onResetFilters={handleResetFilters}
          />
        )}

        {activeTab === 'data' && (
          <TabDataRidershipView
            filteredKecamatan={filteredKecamatan}
            ridershipAnnual={data.ridership_annual}
            ridershipMonthly={data.ridership_monthly}
            onInspectOnMap={handleInspectOnMap}
            onResetFilters={handleResetFilters}
          />
        )}

        {activeTab === 'sources' && (
          <TabSourcesView
            metadata={data.metadata}
            kecamatan={data.kecamatan}
            sync={sync}
            crispDmModel={data.crisp_dm_model}
          />
        )}
      </main>

      <footer className="bg-white border-t border-[#E2E8F0] mt-8">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#475569]">
          <div>
            {data.metadata.project_title} ({data.metadata.geographic_scope})
          </div>
          <div className="font-mono-num">
            {data.metadata.crs_storage} / {data.metadata.crs_metric_calculation} |{' '}
            {formatTimestampWib(data.metadata.generated_at_wib || data.metadata.generated_at_utc)}
          </div>
        </div>
      </footer>
    </div>
  );
}
