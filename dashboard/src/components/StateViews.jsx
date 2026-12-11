import React from 'react';
import {
  ArrowCounterClockwise,
  CircleNotch,
  Funnel,
  WarningCircle,
} from '@phosphor-icons/react';

export function LoadingState() {
  return (
    <div
      className="min-h-screen bg-[#F7F6F2] flex items-center justify-center p-6"
      role="status"
      aria-live="polite"
    >
      <div className="max-w-md w-full bg-white border border-[#E5E2DC] rounded-lg p-8 text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] mb-4">
          <CircleNotch size={24} weight="bold" className="animate-spin" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-semibold text-[#111827] mb-2">
          Memuat Data Spasial &amp; Statistik
        </h1>
        <p className="text-sm text-[#4B5563] leading-relaxed">
          Sedang mengambil dataset terverifikasi untuk 67 kecamatan, batas administratif GeoJSON, dan simpul transportasi publik metropolitan Surabaya.
        </p>
      </div>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div
      className="min-h-screen bg-[#F7F6F2] flex items-center justify-center p-6"
      role="alert"
    >
      <div className="max-w-lg w-full bg-white border border-[#FECACA] rounded-lg p-8">
        <div className="flex items-start gap-4">
          <div className="shrink-0 w-11 h-11 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center text-[#B91C1C]">
            <WarningCircle size={24} weight="fill" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-semibold text-[#111827] mb-1">
              Gagal Memuat Dataset Dashboard
            </h1>
            <p className="text-sm text-[#4B5563] mb-4 break-words">
              {message || 'Berkas JSON atau GeoJSON tidak dapat diakses dari ./data/.'}
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md bg-[#0F766E] text-white text-sm font-medium hover:bg-[#115E59] transition-colors"
            >
              <ArrowCounterClockwise size={18} weight="bold" aria-hidden="true" />
              <span>Coba Muat Ulang</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function EmptyFilterState({
  title = 'Tidak ada kecamatan yang sesuai filter',
  description = 'Kombinasi wilayah administratif, tier prioritas, atau kata kunci pencarian tidak menghasilkan kecamatan.',
  onReset,
}) {
  return (
    <div className="bg-white border border-[#E5E2DC] rounded-lg p-8 text-center my-4">
      <div className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-[#F7F6F2] border border-[#E5E2DC] text-[#4B5563] mb-3">
        <Funnel size={22} weight="regular" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-[#111827] mb-1">{title}</h3>
      <p className="text-sm text-[#4B5563] max-w-md mx-auto mb-5">{description}</p>
      <button
        type="button"
        onClick={onReset}
        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-md bg-[#0F766E] text-white text-sm font-medium hover:bg-[#115E59] transition-colors"
      >
        <ArrowCounterClockwise size={18} weight="bold" aria-hidden="true" />
        <span>Reset Filter</span>
      </button>
    </div>
  );
}
