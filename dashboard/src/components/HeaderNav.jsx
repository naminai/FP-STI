import React from 'react';
import {
  ChartScatter,
  Clock,
  Database,
  MapTrifold,
  Table,
} from '@phosphor-icons/react';
import { formatTimestampWib } from '../utils/formatters.js';

const TABS = [
  { id: 'map', label: 'Peta & Kesenjangan', icon: MapTrifold },
  { id: 'comparison', label: 'Kebutuhan vs Layanan', icon: ChartScatter },
  { id: 'data', label: 'Data Wilayah & Penumpang', icon: Table },
  { id: 'sources', label: 'Sumber Data & Batasan', icon: Database },
];

export function HeaderNav({ metadata, activeTab, onTabChange }) {
  return (
    <header className="bg-white border-b border-[#E5E2DC]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-0">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[#111827]">
                {metadata.project_title}
              </h1>
              <span className="inline-flex items-center px-2 py-0.5 rounded border border-[#E5E2DC] bg-[#F7F6F2] text-xs font-medium text-[#4B5563] font-mono-num">
                {metadata.total_kecamatan} Kecamatan
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#4B5563] mt-1">
              Cakupan: {metadata.geographic_scope}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B5563]">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#F7F6F2] border border-[#E5E2DC]">
              <Clock size={14} weight="regular" className="text-[#0F766E] shrink-0" aria-hidden="true" />
              <span className="font-mono-num">
                Pembaruan: {formatTimestampWib(metadata.generated_at_wib || metadata.generated_at_utc)}
              </span>
            </div>
            <div className="inline-flex items-center px-2.5 py-1.5 rounded-md bg-[#F7F6F2] border border-[#E5E2DC] font-mono-num">
              {metadata.crs_storage} / {metadata.crs_metric_calculation}
            </div>
          </div>
        </div>

        <nav
          aria-label="Navigasi utama dashboard"
          className="grid grid-cols-2 md:flex md:flex-wrap gap-1.5 md:gap-1 pb-2 md:pb-0"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onTabChange(tab.id)}
                className={`min-h-[44px] px-3 sm:px-4 py-2 text-left md:text-center text-xs sm:text-sm font-medium rounded-md md:rounded-b-none md:rounded-t-md border md:border-b-2 transition-colors inline-flex items-center gap-2 ${
                  isActive
                    ? 'bg-[#F0FDFA] md:bg-transparent text-[#0F766E] border-[#0F766E] md:border-transparent md:border-b-[#0F766E]'
                    : 'bg-[#F7F6F2] md:bg-transparent text-[#4B5563] border-[#E5E2DC] md:border-transparent hover:text-[#111827] hover:bg-[#F7F6F2]'
                }`}
              >
                <Icon
                  size={18}
                  weight={isActive ? 'fill' : 'regular'}
                  className="shrink-0"
                  aria-hidden="true"
                />
                <span className="leading-snug">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
