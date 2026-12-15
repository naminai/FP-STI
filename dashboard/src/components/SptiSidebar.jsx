import React from 'react';
import {
  ArrowSquareOut,
  Bus,
  CaretLeft,
  CaretRight,
  ChartBar,
  GitBranch,
  Kanban,
  MapTrifold,
  Notebook,
  Package,
  SlidersHorizontal,
  TrendUp,
  UsersThree,
  X,
} from '@phosphor-icons/react';
import { resolveIntegrationLinks } from '../utils/integrationLinks.js';

export const SPTI_NAV_SECTIONS = [
  {
    section: 'INTELLIGENCE',
    items: [
      { id: 'overview', label: 'Executive Overview', icon: ChartBar },
      { id: 'geospatial', label: 'Geospatial Intelligence', icon: MapTrifold },
      { id: 'ridership', label: 'Ridership Analytics', icon: UsersThree },
      { id: 'operational', label: 'Operational Performance', icon: Bus },
      { id: 'assets', label: 'Asset Management', icon: Package },
      { id: 'forecasting', label: 'Forecasting', icon: TrendUp },
      { id: 'scenario', label: 'Scenario Analysis', icon: SlidersHorizontal },
    ],
  },
];

function SidebarContent({
  activePage,
  onSelectPage,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  latestPeriod,
  sync,
}) {
  const links = resolveIntegrationLinks(sync);
  const externalLinks = [
    { id: 'colab', label: 'Google Colab', href: links.colab, icon: Notebook },
    { id: 'github', label: 'Repositori GitHub', href: links.repo, icon: GitBranch },
    { id: 'project', label: 'Project Board', href: links.project, icon: Kanban },
  ];
  return (
    <div className="flex flex-col h-full bg-[#172B46] text-white select-none">
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        {!collapsed && (
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#315B91] flex items-center justify-center shrink-0">
              <Bus size={18} weight="bold" className="text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold tracking-wide text-white truncate">
                SPTI SURABAYA
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                Public Transport BI
              </div>
            </div>
          </div>
        )}

        {collapsed && (
          <div className="mx-auto w-8 h-8 rounded-lg bg-[#315B91] flex items-center justify-center">
            <Bus size={18} weight="bold" className="text-white" aria-hidden="true" />
          </div>
        )}

        {mobileOpen ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup menu navigasi"
            className="lg:hidden min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X size={18} weight="bold" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            className="hidden lg:flex min-w-[32px] min-h-[32px] items-center justify-center rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            {collapsed ? (
              <CaretRight size={16} weight="bold" />
            ) : (
              <CaretLeft size={16} weight="bold" />
            )}
          </button>
        )}
      </div>

      <nav
        aria-label="Navigasi utama SPTI"
        className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5"
      >
        {SPTI_NAV_SECTIONS.map((group) => (
          <div key={group.section}>
            {!collapsed && (
              <div className="px-2.5 mb-2 text-[10px] font-semibold tracking-wider uppercase text-slate-400">
                {group.section}
              </div>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPage(item.id);
                        if (mobileOpen && onCloseMobile) onCloseMobile();
                      }}
                      title={collapsed ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center gap-3 px-2.5 py-2.5 rounded-lg text-[13px] font-medium transition-colors min-h-[42px] ${
                        isActive
                          ? 'bg-[#315B91] text-white shadow-sm'
                          : 'text-slate-300 hover:text-white hover:bg-white/10'
                      } ${collapsed ? 'justify-center' : ''}`}
                    >
                      <Icon
                        size={18}
                        weight={isActive ? 'fill' : 'regular'}
                        className="shrink-0"
                        aria-hidden="true"
                      />
                      {!collapsed && (
                        <span className="truncate text-left">{item.label}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

        <div className="pt-3 border-t border-white/10">
          {!collapsed && (
            <div className="px-2.5 mb-2 text-[10px] font-semibold tracking-wider uppercase text-slate-400">
              EKOSISTEM DATA
            </div>
          )}
          <ul className="space-y-1">
            {externalLinks.map((ext) => {
              const Icon = ext.icon;
              return (
                <li key={ext.id}>
                  <a
                    href={ext.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={collapsed ? ext.label : undefined}
                    className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-[12px] font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors min-h-[40px] ${
                      collapsed ? 'justify-center' : 'justify-between'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon size={17} weight="regular" className="shrink-0" aria-hidden="true" />
                      {!collapsed && <span className="truncate">{ext.label}</span>}
                    </span>
                    {!collapsed && (
                      <ArrowSquareOut size={13} weight="bold" className="shrink-0 text-slate-400" aria-hidden="true" />
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>

      {!collapsed && (
        <div className="p-3.5 border-t border-white/10 text-[11px] text-slate-300 space-y-1 shrink-0">
          <div className="font-semibold text-white">Kota Surabaya (31 Kec.)</div>
          <div className="text-slate-400">Suroboyo Bus &amp; WiraWiri</div>
          {latestPeriod && (
            <div className="text-slate-400 tabular-nums">
              Periode Akhir: {latestPeriod}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function SptiSidebar({
  activePage,
  onSelectPage,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  latestPeriod,
  sync,
}) {
  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[240px]'
        }`}
      >
        <div className="sticky top-0 h-screen">
          <SidebarContent
            activePage={activePage}
            onSelectPage={onSelectPage}
            collapsed={collapsed}
            onToggleCollapse={onToggleCollapse}
            mobileOpen={false}
            latestPeriod={latestPeriod}
            sync={sync}
          />
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi SPTI"
        >
          <div
            className="fixed inset-0 bg-[#0F172A]/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-[260px] max-w-[85vw] h-full shadow-xl z-10">
            <SidebarContent
              activePage={activePage}
              onSelectPage={onSelectPage}
              collapsed={false}
              mobileOpen={true}
              onCloseMobile={onCloseMobile}
              latestPeriod={latestPeriod}
              sync={sync}
            />
          </div>
        </div>
      )}
    </>
  );
}
