import React, { useMemo, useState } from 'react';
import {
  ArrowSquareOut,
  CheckCircle,
  Database,
  ShieldCheck,
  WarningCircle,
} from '@phosphor-icons/react';
import { formatInt, formatTimestampWib } from '../utils/formatters.js';

export function TabSourcesView({ metadata, kecamatan }) {
  const [manifestQuery, setManifestQuery] = useState('');

  const bpsPortals = useMemo(() => {
    const byRegency = new Map();
    for (const k of kecamatan || []) {
      if (!byRegency.has(k.regency_city) && k.demand_source_url) {
        const urls = k.demand_source_url
          .split(';')
          .map((u) => u.trim())
          .filter(Boolean);
        byRegency.set(k.regency_city, {
          regency_city: k.regency_city,
          reference_year: k.reference_year,
          urls,
        });
      }
    }
    return Array.from(byRegency.values());
  }, [kecamatan]);

  const demandSources = metadata?.source_registries_summary?.demand_sources || [];
  const supplySources = metadata?.source_registries_summary?.supply_sources || [];
  const dedupEntries = Object.entries(metadata?.deduplication_summary || {});
  const shaEntries = useMemo(() => {
    const entries = Object.entries(metadata?.sha256_manifest || {});
    if (!manifestQuery.trim()) return entries;
    const q = manifestQuery.trim().toLowerCase();
    return entries.filter(
      ([path, hash]) => path.toLowerCase().includes(q) || hash.toLowerCase().includes(q)
    );
  }, [metadata, manifestQuery]);

  return (
    <div className="space-y-6">
      {/* Methodological Caveats */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-4 sm:p-5">
        <div className="flex items-start gap-3 mb-4">
          <div className="w-9 h-9 rounded-md bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-center text-[#92400E] shrink-0">
            <WarningCircle size={20} weight="fill" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Batasan Metodologi &amp; Transparansi Data
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Hal-hal yang wajib diperhatikan dalam menafsirkan indeks kebutuhan, pasokan layanan, dan data penumpang.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
          <div className="p-3.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
            <h3 className="text-xs font-semibold text-[#0F172A] mb-1">
              Potential Demand bukan Actual Demand
            </h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              Skor Potential Demand Index dibangun dari kepadatan penduduk dan kepadatan fasilitas tarikan perjalanan (sekolah, faskes, pasar), bukan hasil survei asal-tujuan penumpang (Origin-Destination matrix).
            </p>
          </div>

          <div className="p-3.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
            <h3 className="text-xs font-semibold text-[#0F172A] mb-1">
              actual_ridership_kecamatan bernilai NULL
            </h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              Data penumpang aktual Suroboyo Bus dan WiraWiri Suroboyo hanya dipublikasikan pada level agregat koridor Kota Surabaya. Tidak ada estimasi atau interpolasi sintetis ke tingkat 67 kecamatan.
            </p>
          </div>

          <div className="p-3.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
            <h3 className="text-xs font-semibold text-[#0F172A] mb-1">
              Tahun Referensi BPS Sidoarjo (2024) vs Surabaya &amp; Gresik (2025)
            </h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              Data penduduk dan luas wilayah Kota Surabaya dan Kabupaten Gresik bersumber dari publikasi tahun referensi 2025 (Dalam Angka 2026), sedangkan Kabupaten Sidoarjo menggunakan tahun referensi 2024 (Dalam Angka 2025).
            </p>
          </div>

          <div className="p-3.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
            <h3 className="text-xs font-semibold text-[#0F172A] mb-1">
              Kelengkapan Pemetaan OpenStreetMap (OSM)
            </h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              Jumlah titik bus dan fasilitas POI berasal dari HOTOSM dan Overpass API. Cakupan pemetaan komunitas di Kota Surabaya jauh lebih padat dibanding kecamatan pinggiran di Sidoarjo dan Gresik.
            </p>
          </div>
        </div>

        <div className="border-t border-[#E2E8F0] pt-3">
          <div className="text-xs font-semibold text-[#0F172A] mb-2">
            Catatan Teknis dari Metadata Dataset
          </div>
          <ul className="space-y-1.5 text-xs text-[#475569] list-disc pl-5">
            {(metadata?.data_caveats || []).map((caveat, i) => (
              <li key={i} className="leading-relaxed">
                {caveat}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Official Portals & Timestamp Metadata */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-4 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Portal Resmi BPS &amp; Sistem Koordinat Pemrosesan
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Seluruh luas, kepadatan, dan jarak ke simpul terdekat dihitung dalam proyeksi metrik {metadata?.crs_metric_calculation}.
            </p>
          </div>
          <div className="text-xs font-mono-num bg-[#F8FAFC] border border-[#E2E8F0] rounded-md px-3 py-2 text-[#0F172A]">
            <div>WIB: {formatTimestampWib(metadata?.generated_at_wib)}</div>
            <div className="text-[#475569]">UTC: {metadata?.generated_at_utc}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
          {bpsPortals.map((item) => (
            <div
              key={item.regency_city}
              className="p-3.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] flex flex-col justify-between gap-2"
            >
              <div>
                <div className="text-xs font-semibold text-[#0F172A]">{item.regency_city}</div>
                <div className="text-[11px] font-mono-num text-[#475569]">
                  Tahun Referensi: {item.reference_year}
                </div>
              </div>
              <div className="flex flex-col gap-1">
                {item.urls.map((url, idx) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-[#1D4ED8] font-medium hover:underline break-all"
                  >
                    <ArrowSquareOut size={14} className="shrink-0" aria-hidden="true" />
                    <span>Publikasi BPS #{idx + 1}</span>
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Source Registries: Demand & Supply */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-3">
            <Database size={18} className="text-[#1D4ED8]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#0F172A]">
              Registri Sumber Demand ({demandSources.length})
            </h2>
          </div>
          <div className="space-y-2.5">
            {demandSources.map((src) => (
              <div
                key={src.source_id}
                className="p-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <span className="font-mono-num font-semibold text-[#1D4ED8]">
                    {src.source_id}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] font-mono-num text-[11px]">
                    <CheckCircle size={12} weight="fill" aria-hidden="true" />
                    {src.access_status}
                  </span>
                </div>
                <div className="font-semibold text-[#0F172A]">{src.dataset_name}</div>
                <div className="text-[#475569] mt-0.5">
                  {src.institution} | Periode: {src.reference_period} | Baris:{' '}
                  <span className="font-mono-num">{formatInt(src.records_retrieved)}</span>
                </div>
                <div className="font-mono-num text-[11px] text-[#475569] mt-1 break-all">
                  SHA-256: {src.sha256_checksum}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-3">
            <Database size={18} className="text-[#1D4ED8]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#0F172A]">
              Registri Sumber Spasial &amp; Supply ({supplySources.length})
            </h2>
          </div>
          <div className="space-y-2.5">
            {supplySources.map((src) => {
              const isSkipped = src.access_status !== 'success';
              return (
                <div
                  key={src.source_id}
                  className="p-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <span className="font-mono-num font-semibold text-[#1D4ED8]">
                      {src.source_id}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono-num text-[11px] ${
                        isSkipped
                          ? 'bg-white text-[#475569] border-[#E2E8F0]'
                          : 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                      }`}
                    >
                      {src.access_status}
                    </span>
                  </div>
                  <div className="font-semibold text-[#0F172A]">{src.dataset_name}</div>
                  <div className="text-[#475569] mt-0.5">
                    {src.institution} | Periode: {src.reference_period} | Fitur:{' '}
                    <span className="font-mono-num">{formatInt(src.records_retrieved)}</span>
                  </div>
                  {src.sha256_checksum && (
                    <div className="font-mono-num text-[11px] text-[#475569] mt-1 break-all">
                      SHA-256: {src.sha256_checksum}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Deduplication & SHA-256 Manifest */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            Ringkasan Deduplikasi &amp; Verifikasi Integritas SHA-256
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Rekaman duplikat OSM ID dan halte dua arah Trans Jatim dibersihkan sebelum spatial join 1:1.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {dedupEntries.map(([layerName, counts]) => {
            const uniqueVal = counts.unique_id ?? counts.unique_sh_id ?? 0;
            return (
              <div
                key={layerName}
                className="p-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-xs"
              >
                <div className="font-mono-num font-semibold text-[#0F172A] truncate">
                  {layerName}
                </div>
                <div className="mt-1 font-mono-num text-[#475569]">
                  Mentah: <span className="text-[#0F172A]">{formatInt(counts.raw)}</span>
                </div>
                <div className="font-mono-num text-[#1D4ED8] font-medium">
                  Unik: {formatInt(uniqueVal)}
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-2 border-t border-[#E2E8F0]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
              <ShieldCheck size={16} className="text-[#1D4ED8]" aria-hidden="true" />
              <span>Manifes Checksum SHA-256 ({shaEntries.length} berkas)</span>
            </div>
            <input
              type="text"
              value={manifestQuery}
              onChange={(e) => setManifestQuery(e.target.value)}
              placeholder="Saring nama berkas atau hash..."
              aria-label="Saring manifes SHA-256"
              className="min-h-[44px] sm:w-72 px-3 py-1.5 rounded-md border border-[#E2E8F0] bg-white text-xs text-[#0F172A]"
            />
          </div>

          <div className="overflow-x-auto border border-[#E2E8F0] rounded-md max-h-72 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] sticky top-0">
                <tr>
                  <th className="px-3 py-2 font-semibold text-[#475569]">Path Berkas</th>
                  <th className="px-3 py-2 font-semibold text-[#475569]">SHA-256 Checksum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {shaEntries.map(([filePath, hash]) => (
                  <tr key={filePath} className="hover:bg-[#F8FAFC]">
                    <td className="px-3 py-2 font-mono-num text-[#0F172A] whitespace-nowrap">
                      {filePath}
                    </td>
                    <td className="px-3 py-2 font-mono-num text-[#475569] whitespace-nowrap">
                      {hash}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
