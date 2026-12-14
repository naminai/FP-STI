import React from 'react';
import {
  ArrowsClockwise,
  ChartScatter,
  Clock,
  CloudCheck,
  Database,
  GitBranch,
  HardDrive,
  Kanban,
  MapTrifold,
  Notebook,
  Table,
} from '@phosphor-icons/react';
import { formatTimestampWib } from '../utils/formatters.js';

const DEFAULT_LINKS = {
  repo: 'https://github.com/naminai/FP-STI',
  project: 'https://github.com/users/naminai/projects/4',
  colab: 'https://colab.research.google.com/drive/1jAUSYABlaBsfFw_qgFEdiI3o4lEbzHrg?usp=sharing',
};

const TABS = [
  { id: 'map', label: 'Peta & Kesenjangan', icon: MapTrifold },
  { id: 'comparison', label: 'Kebutuhan vs Layanan', icon: ChartScatter },
  { id: 'data', label: 'Data Wilayah & Penumpang', icon: Table },
  { id: 'sources', label: 'Sumber Data & Batasan', icon: Database },
];

export function HeaderNav({
  metadata,
  activeTab,
  onTabChange,
  sync,
  isRefreshing,
  autoSync,
  onToggleAutoSync,
  onRefresh,
}) {
  const isLiveGitHub = sync?.mode === 'github-live';
  const links = {
    repo: sync?.links?.repo || metadata?.integration_links?.github_repo || DEFAULT_LINKS.repo,
    project:
      sync?.links?.project || metadata?.integration_links?.github_project || DEFAULT_LINKS.project,
    colab: sync?.links?.colab || metadata?.integration_links?.google_colab || DEFAULT_LINKS.colab,
  };

  return (
    <header className="bg-white border-b border-[#E2E8F0]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-0">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 pb-4">
          <div className="min-w-0 flex items-start sm:items-center gap-3">
            <div
              className="w-10 h-10 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <circle cx="6" cy="18" r="2.5" stroke="#1D4ED8" strokeWidth="2" />
                <circle cx="12" cy="6" r="2.5" stroke="#1D4ED8" strokeWidth="2" />
                <circle cx="18" cy="16" r="2.5" fill="#1D4ED8" />
                <path
                  d="M7.5 16L10.8 8.2M13.5 8.2L16.8 13.8M8.5 17.6L15.5 16.4"
                  stroke="#1D4ED8"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="text-base sm:text-xl font-bold tracking-tight text-[#0F172A] break-words">
                  {metadata.project_title}
                </h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded border border-[#E2E8F0] bg-[#F1F5F9] text-xs font-medium text-[#1E293B] font-mono-num">
                  {metadata.total_kecamatan} Kecamatan
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
                Cakupan: {metadata.geographic_scope}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border font-medium ${
                isLiveGitHub
                  ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                  : 'bg-[#F1F5F9] text-[#1E293B] border-[#CBD5E1]'
              }`}
              title={
                isLiveGitHub
                  ? `Tersinkron langsung dari GitHub ${sync.owner}/${sync.repo}@${sync.branch}`
                  : 'Menggunakan bundel data statis yang di-deploy dari GitHub'
              }
            >
              {isLiveGitHub ? (
                <CloudCheck size={15} weight="bold" className="shrink-0" aria-hidden="true" />
              ) : (
                <HardDrive size={15} weight="regular" className="shrink-0" aria-hidden="true" />
              )}
              <span className="font-mono-num">
                {isLiveGitHub
                  ? `GitHub Live${sync?.commitSha ? ` (${sync.commitSha})` : ''}`
                  : 'GitHub Bundle Sync'}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
              <Clock size={14} weight="regular" className="text-[#1D4ED8] shrink-0" aria-hidden="true" />
              <span className="font-mono-num">
                {formatTimestampWib(metadata.generated_at_wib || metadata.generated_at_utc)}
              </span>
            </div>

            <button
              type="button"
              onClick={onToggleAutoSync}
              aria-pressed={autoSync}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-md border font-medium transition-colors ${
                autoSync
                  ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]'
                  : 'bg-white text-[#475569] border-[#E2E8F0] hover:bg-[#F8FAFC]'
              }`}
            >
              <span>Auto-Sync: {autoSync ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              aria-label="Segarkan data dari GitHub"
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F1F5F9] font-medium transition-colors disabled:opacity-60"
            >
              <ArrowsClockwise
                size={15}
                weight="bold"
                className={`text-[#1D4ED8] ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isRefreshing ? 'Memuat...' : 'Segarkan'}</span>
            </button>

            <div
              className="inline-flex flex-wrap items-center gap-1.5"
              aria-label="Tautan cepat repositori dan notebook"
            >
              <a
                href={links.repo}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Buka repositori GitHub FP-STI"
                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-md border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F1F5F9] font-medium transition-colors"
              >
                <GitBranch size={14} className="text-[#1D4ED8] shrink-0" aria-hidden="true" />
                <span>GitHub</span>
              </a>
              <a
                href={links.project}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Buka GitHub Project 4"
                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-md border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F1F5F9] font-medium transition-colors"
              >
                <Kanban size={14} className="text-[#1D4ED8] shrink-0" aria-hidden="true" />
                <span>Project</span>
              </a>
              <a
                href={links.colab}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Buka notebook Google Colab CRISP-DM"
                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-md border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F1F5F9] font-medium transition-colors"
              >
                <Notebook size={14} className="text-[#92400E] shrink-0" aria-hidden="true" />
                <span>Colab</span>
              </a>
            </div>
          </div>
        </div>

        <nav
          aria-label="Navigasi utama dashboard"
          className="grid grid-cols-1 sm:grid-cols-2 md:flex md:flex-wrap gap-1.5 md:gap-1 pb-2 md:pb-0"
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
                className={`min-h-[44px] px-3 sm:px-4 py-2 text-left md:text-center text-xs sm:text-sm font-semibold rounded-md md:rounded-b-none md:rounded-t-md border md:border-b-2 transition-colors inline-flex items-center gap-2 ${
                  isActive
                    ? 'bg-[#EFF6FF] md:bg-transparent text-[#1D4ED8] border-[#1D4ED8] md:border-transparent md:border-b-[#1D4ED8]'
                    : 'bg-[#F8FAFC] md:bg-transparent text-[#475569] border-[#E2E8F0] md:border-transparent hover:text-[#0F172A] hover:bg-[#F1F5F9]'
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
