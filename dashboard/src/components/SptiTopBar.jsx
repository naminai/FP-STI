import React from 'react';
import {
  ArrowsClockwise,
  Funnel,
  Info,
  List,
  Warning,
  X,
} from '@phosphor-icons/react';
import { formatTimestampWib } from '../utils/sptiFormatters.js';

const YEAR_OPTIONS = [
  { value: 'Semua', label: 'Semua Tahun' },
  { value: '2026', label: '2026 (Jan-Nov)' },
  { value: '2025', label: '2025' },
  { value: '2024', label: '2024' },
  { value: '2023', label: '2023' },
  { value: '2018-2022', label: '2018-2022' },
];

const MONTH_OPTIONS = [
  { value: 'Semua', label: 'Semua Bulan' },
  { value: '01', label: '01 - Januari' },
  { value: '02', label: '02 - Februari' },
  { value: '03', label: '03 - Maret' },
  { value: '04', label: '04 - April' },
  { value: '05', label: '05 - Mei' },
  { value: '06', label: '06 - Juni' },
  { value: '07', label: '07 - Juli' },
  { value: '08', label: '08 - Agustus' },
  { value: '09', label: '09 - September' },
  { value: '10', label: '10 - Oktober' },
  { value: '11', label: '11 - November' },
  { value: '12', label: '12 - Desember' },
];

const SERVICE_OPTIONS = [
  { value: 'Semua', label: 'Semua Layanan' },
  { value: 'Suroboyo Bus', label: 'Suroboyo Bus' },
  { value: 'WiraWiri Suroboyo', label: 'WiraWiri Suroboyo' },
];

const VEHICLE_TYPE_OPTIONS = [
  { value: 'Semua', label: 'Semua Tipe Armada' },
  { value: 'Large Bus', label: 'Large Bus (65)' },
  { value: 'Daihatsu Gran Max', label: 'Daihatsu Gran Max (89)' },
  { value: 'Toyota HiAce', label: 'Toyota HiAce (18)' },
  { value: 'Microbus', label: 'Microbus (19)' },
];

const DATA_MODE_OPTIONS = [
  { value: 'actual_only', label: 'Actual Only' },
  { value: 'actual_estimated', label: 'Actual + Estimated' },
  { value: 'scenario', label: 'Scenario Simulation' },
];

const SCENARIO_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'base', label: 'Base' },
  { value: 'high', label: 'High' },
];

export function SptiTopBar({
  pageTitle,
  pageSubtitle,
  filters,
  setFilters,
  onResetFilters,
  onOpenMobileMenu,
  onRefresh,
  isRefreshing,
  metadata,
  onNavigatePage,
}) {
  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const activeChips = [];
  if (filters.year !== 'Semua') {
    activeChips.push({ key: 'year', label: `Tahun: ${filters.year}`, resetVal: 'Semua' });
  }
  if (filters.month !== 'Semua') {
    activeChips.push({ key: 'month', label: `Bulan: ${filters.month}`, resetVal: 'Semua' });
  }
  if (filters.service !== 'Semua') {
    activeChips.push({ key: 'service', label: `Layanan: ${filters.service}`, resetVal: 'Semua' });
  }
  if (filters.vehicleType !== 'Semua') {
    activeChips.push({
      key: 'vehicleType',
      label: `Armada: ${filters.vehicleType}`,
      resetVal: 'Semua',
    });
  }
  if (filters.districtCode) {
    activeChips.push({
      key: 'districtCode',
      label: `Kecamatan: ${filters.districtCode}`,
      resetVal: null,
    });
  }

  const showVehicleGranularityNotice = filters.vehicleType !== 'Semua';
  const showActualOnlyNotice = filters.dataMode === 'actual_only';

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
      <div className="px-4 sm:px-6 py-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Buka menu navigasi"
              className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] text-[#172B46] hover:bg-[#E2E8F0]"
            >
              <List size={20} weight="bold" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-[#172B46] truncate">
                {pageTitle}
              </h1>
              <p className="text-xs text-[#475569] truncate">
                {pageSubtitle || 'Surabaya Public Transport Intelligence (31 Kecamatan Kota Surabaya)'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-0.5"
              role="group"
              aria-label="Mode visibilitas data"
            >
              {DATA_MODE_OPTIONS.map((opt) => {
                const active = filters.dataMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      updateFilter('dataMode', opt.value);
                      if (opt.value === 'scenario' && onNavigatePage) {
                        onNavigatePage('scenario');
                      }
                    }}
                    aria-pressed={active}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#172B46] text-white shadow-sm'
                        : 'text-[#475569] hover:text-[#172B46]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {filters.dataMode !== 'actual_only' && (
              <div
                className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-0.5"
                role="group"
                aria-label="Pilih skenario asumsi"
              >
                {SCENARIO_OPTIONS.map((sc) => {
                  const active = filters.scenario === sc.value;
                  return (
                    <button
                      key={sc.value}
                      type="button"
                      onClick={() => updateFilter('scenario', sc.value)}
                      aria-pressed={active}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#315B91] text-white'
                          : 'text-[#475569] hover:text-[#172B46]'
                      }`}
                    >
                      {sc.label}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              title={
                metadata?.generated_at_wib
                  ? `Pembaruan dataset: ${formatTimestampWib(metadata.generated_at_wib)}`
                  : 'Segarkan dataset'
              }
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#172B46] hover:bg-[#F4F6F9] disabled:opacity-60"
            >
              <ArrowsClockwise
                size={14}
                weight="bold"
                className={`text-[#315B91] ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">
                {isRefreshing ? 'Menyegarkan...' : 'Segarkan'}
              </span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#475569] mr-1">
            <Funnel size={14} weight="bold" className="text-[#315B91]" aria-hidden="true" />
            <span>Filter:</span>
          </div>

          <select
            aria-label="Filter Tahun"
            value={filters.year}
            onChange={(e) => updateFilter('year', e.target.value)}
            className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#0F172A]"
          >
            {YEAR_OPTIONS.map((y) => (
              <option key={y.value} value={y.value}>
                {y.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Bulan"
            value={filters.month}
            onChange={(e) => updateFilter('month', e.target.value)}
            className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#0F172A]"
          >
            {MONTH_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Layanan"
            value={filters.service}
            onChange={(e) => updateFilter('service', e.target.value)}
            className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#0F172A]"
          >
            {SERVICE_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Tipe Kendaraan"
            value={filters.vehicleType}
            onChange={(e) => updateFilter('vehicleType', e.target.value)}
            className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#0F172A]"
          >
            {VEHICLE_TYPE_OPTIONS.map((v) => (
              <option key={v.value} value={v.value}>
                {v.label}
              </option>
            ))}
          </select>

          {activeChips.length > 0 && (
            <button
              type="button"
              onClick={onResetFilters}
              className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#CBD5E1] bg-[#F4F6F9] text-xs font-semibold text-[#172B46] hover:bg-[#E2E8F0] transition-colors"
            >
              Reset Filter
            </button>
          )}
        </div>

        {(activeChips.length > 0 || showVehicleGranularityNotice || showActualOnlyNotice) && (
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {activeChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] text-[#315B91] font-medium"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={() => updateFilter(chip.key, chip.resetVal)}
                  aria-label={`Hapus filter ${chip.label}`}
                  className="hover:text-[#172B46]"
                >
                  <X size={12} weight="bold" />
                </button>
              </span>
            ))}

            {showVehicleGranularityNotice && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] font-medium">
                <Info size={13} weight="bold" className="shrink-0" aria-hidden="true" />
                <span>
                  Ridership resmi hanya tersedia per layanan (Suroboyo Bus / WiraWiri), bukan per tipe armada individual.
                </span>
              </span>
            )}

            {showActualOnlyNotice && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F1F5F9] border border-[#CBD5E1] text-[#172B46] font-medium">
                <Warning size={13} weight="bold" className="text-[#D09B4E] shrink-0" aria-hidden="true" />
                <span>
                  Mode Actual Only aktif: KPI operasional, finansial, dan valuasi aset berbasis estimasi disembunyikan.
                </span>
              </span>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
