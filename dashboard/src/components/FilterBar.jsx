import React from 'react';
import { ArrowCounterClockwise, Funnel, MagnifyingGlass, X } from '@phosphor-icons/react';

export function FilterBar({
  regencyOptions,
  tierOptions,
  selectedRegency,
  onRegencyChange,
  selectedTier,
  onTierChange,
  searchQuery,
  onSearchChange,
  filteredCount,
  totalCount,
  onReset,
}) {
  const hasActiveFilter =
    selectedRegency !== 'Semua' || selectedTier !== 'Semua' || searchQuery.trim() !== '';

  return (
    <section
      aria-label="Filter wilayah dan prioritas"
      className="bg-white border border-[#E2E8F0] rounded-lg p-3 sm:p-4"
    >
      <div className="flex flex-col lg:flex-row lg:items-end gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
          <div>
            <label
              htmlFor="filter-regency"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Kabupaten / Kota
            </label>
            <select
              id="filter-regency"
              value={selectedRegency}
              onChange={(e) => onRegencyChange(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-md border border-[#E2E8F0] bg-white text-sm text-[#0F172A] hover:border-[#9CA3AF]"
            >
              <option value="Semua">Semua Kab/Kota</option>
              {regencyOptions.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-tier"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Tier Prioritas
            </label>
            <select
              id="filter-tier"
              value={selectedTier}
              onChange={(e) => onTierChange(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-md border border-[#E2E8F0] bg-white text-sm text-[#0F172A] hover:border-[#9CA3AF]"
            >
              <option value="Semua">Semua Tier</option>
              {tierOptions.map((tier) => (
                <option key={tier} value={tier}>
                  {tier}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-search"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Cari Kecamatan / Kode BPS
            </label>
            <div className="relative">
              <MagnifyingGlass
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#475569] pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="filter-search"
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Contoh: Tambaksari, 35.78..."
                className="w-full min-h-[44px] pl-9 pr-10 py-2 rounded-md border border-[#E2E8F0] bg-white text-sm text-[#0F172A] placeholder:text-[#6B7280] hover:border-[#9CA3AF]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Hapus kata kunci pencarian"
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
                >
                  <X size={15} weight="bold" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-3 pt-1 lg:pt-0">
          <div className="inline-flex items-center gap-1.5 text-xs text-[#475569] font-mono-num">
            <Funnel size={14} className="text-[#1D4ED8]" aria-hidden="true" />
            <span>
              {filteredCount} / {totalCount} kecamatan
            </span>
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] transition-colors"
            >
              <ArrowCounterClockwise size={15} weight="bold" aria-hidden="true" />
              <span>Reset Filter</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
