import React, { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Bus,
  ChartLineUp,
  CheckCircle,
  Info,
  MapPin,
  Pulse,
  Warning,
  WarningCircle,
} from '@phosphor-icons/react';
import { DataStatusBadge, SptiKpiCard } from '../SptiKpiCard.jsx';
import {
  formatDec,
  formatInt,
  formatPct,
  formatYearMonthLabel,
} from '../../utils/sptiFormatters.js';

const SERVICE_TABS = ['Suroboyo Bus', 'WiraWiri Suroboyo'];

function ForecastTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload || {};

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 shadow-sm text-xs max-w-[290px]">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="font-bold text-[#172B46]">{formatYearMonthLabel(label)}</span>
        <DataStatusBadge status={row.phase === 'forecast' ? 'FORECAST' : 'ACTUAL'} compact />
      </div>
      <div className="space-y-1 tabular-nums">
        {row.actual !== null && row.actual !== undefined && (
          <div className="flex justify-between gap-4">
            <span className="text-[#475569]">Ridership Aktual:</span>
            <span className="font-semibold text-[#172B46]">{formatInt(row.actual)} pax</span>
          </div>
        )}
        {row.backtest !== null && row.backtest !== undefined && (
          <div className="flex justify-between gap-4">
            <span className="text-[#475569]">Prediksi Backtest:</span>
            <span className="font-semibold text-[#D09B4E]">{formatInt(row.backtest)} pax</span>
          </div>
        )}
        {row.forecast !== null && row.forecast !== undefined && (
          <div className="flex justify-between gap-4">
            <span className="text-[#475569]">Proyeksi Model:</span>
            <span className="font-semibold text-[#5B21B6]">{formatInt(row.forecast)} pax</span>
          </div>
        )}
        {Array.isArray(row.ci80) && (
          <div className="flex justify-between gap-4 text-[11px] text-[#475569] border-t border-[#E2E8F0] pt-1 mt-1">
            <span>PI 80%:</span>
            <span className="font-medium text-[#172B46]">
              {formatInt(row.ci80[0])} s.d. {formatInt(row.ci80[1])}
            </span>
          </div>
        )}
        {Array.isArray(row.ci95) && (
          <div className="flex justify-between gap-4 text-[11px] text-[#475569]">
            <span>PI 95%:</span>
            <span className="font-medium text-[#172B46]">
              {formatInt(row.ci95[0])} s.d. {formatInt(row.ci95[1])}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function AnomalyTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload || {};

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 shadow-sm text-xs max-w-[280px]">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="font-bold text-[#172B46]">{formatYearMonthLabel(label)}</span>
        <DataStatusBadge status={row.is_anomaly ? 'DERIVED' : 'ACTUAL'} compact />
      </div>
      <div className="space-y-1 tabular-nums">
        <div className="flex justify-between gap-4">
          <span className="text-[#475569]">Penumpang Aktual:</span>
          <span className="font-semibold text-[#172B46]">{formatInt(row.passengers)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[#475569]">Rolling Mean 12M:</span>
          <span className="font-medium text-[#315B91]">{formatInt(row.rolling_mean_12m)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[#475569]">Rolling Z-Score:</span>
          <span
            className={`font-semibold ${
              Math.abs(Number(row.z_score || 0)) >= 2 ? 'text-[#C65353]' : 'text-[#0F172A]'
            }`}
          >
            {row.z_score !== null && row.z_score !== undefined ? formatDec(row.z_score, 2) : 'N/A'}
          </span>
        </div>
        {row.is_anomaly && (
          <div className="pt-1 mt-1 border-t border-[#E2E8F0] font-semibold text-[#991B1B]">
            Anomali: {row.anomaly_direction}
          </div>
        )}
      </div>
    </div>
  );
}

function AnomalyMarkerDot(props) {
  const { cx, cy, payload } = props;
  if (!cx || !cy || !payload?.is_anomaly) return null;
  const isDrop = String(payload.anomaly_direction || '').toLowerCase().includes('penurunan');
  return (
    <circle
      cx={cx}
      cy={cy}
      r={5}
      fill={isDrop ? '#C65353' : '#D09B4E'}
      stroke="#FFFFFF"
      strokeWidth={1.5}
    />
  );
}

export default function ForecastingPage({
  spti,
  filters,
  setFilters,
  onNavigatePage,
}) {
  const activeService =
    filters?.service === 'WiraWiri Suroboyo' ? 'WiraWiri Suroboyo' : 'Suroboyo Bus';

  const [windowMode, setWindowMode] = useState('recent_30m');
  const [anomalyScope, setAnomalyScope] = useState('all');

  const forecasting = spti?.forecasting || null;
  const svcForecast = forecasting?.services?.[activeService] || null;
  const anomalies = spti?.anomalies || null;
  const clusters = spti?.surabaya_clusters || null;

  const handleSelectService = (svc) => {
    if (setFilters) {
      setFilters((prev) => ({ ...prev, service: svc }));
    }
  };

  const chartSeries = useMemo(() => {
    if (!spti?.ridership_monthly || !svcForecast) return [];

    const backtestMap = new Map();
    for (const b of svcForecast.backtest_series || []) {
      backtestMap.set(b.year_month, b);
    }

    const histRows = [];
    for (const r of spti.ridership_monthly) {
      const val =
        activeService === 'Suroboyo Bus' ? r.suroboyo_bus_passengers : r.wirawiri_passengers;
      if (val === null || val === undefined) continue;
      const bt = backtestMap.get(r.year_month);
      histRows.push({
        year_month: r.year_month,
        phase: bt ? 'holdout' : 'train',
        actual: Number(val),
        backtest: bt ? Number(bt.predicted_winner) : null,
        forecast: null,
        ci80: null,
        ci95: null,
      });
    }

    const lastHist = histRows[histRows.length - 1];
    const fcRows = (svcForecast.forecast_series || []).map((f) => ({
      year_month: f.year_month,
      phase: 'forecast',
      actual: null,
      backtest: null,
      forecast: Number(f.forecast),
      ci80: [Number(f.lower_80), Number(f.upper_80)],
      ci95: [Number(f.lower_95), Number(f.upper_95)],
    }));

    // Bridge last actual point into forecast dashed line cleanly without duplicating month
    const combined = [...histRows, ...fcRows];
    if (lastHist && fcRows.length > 0) {
      lastHist.forecast = lastHist.actual;
    }

    if (windowMode === 'recent_30m' && combined.length > 36) {
      return combined.slice(-36);
    }
    return combined;
  }, [spti, svcForecast, activeService, windowMode]);

  const anomalyTimeline = useMemo(() => {
    const raw = anomalies?.timeline?.[activeService];
    return Array.isArray(raw) ? raw : [];
  }, [anomalies, activeService]);

  const filteredEvents = useMemo(() => {
    const evts = Array.isArray(anomalies?.events) ? anomalies.events : [];
    const list =
      anomalyScope === 'active'
        ? evts.filter((e) => e.service_name === activeService)
        : evts;
    return [...list].sort((a, b) => b.year_month.localeCompare(a.year_month));
  }, [anomalies, anomalyScope, activeService]);

  if (!forecasting || !svcForecast) {
    return (
      <div className="spti-card p-6 space-y-2">
        <div className="flex items-center gap-2 text-[#172B46] font-semibold">
          <WarningCircle size={18} weight="bold" className="text-[#C65353]" />
          <span>Data Forecasting Belum Tersedia</span>
        </div>
        <p className="text-sm text-[#475569]">
          Komponen peramalan pada berkas spti_dashboard_data.json tidak ditemukan. Jalankan pipeline build_spti_dataset.py lalu segarkan halaman.
        </p>
      </div>
    );
  }

  const winnerRow =
    (svcForecast.model_comparison || []).find((m) => m.is_winner) ||
    svcForecast.model_comparison?.[0];
  const latestForecast = svcForecast.forecast_series?.[svcForecast.forecast_series.length - 1];
  const firstForecast = svcForecast.forecast_series?.[0];
  const serviceColor = activeService === 'Suroboyo Bus' ? '#315B91' : '#15978C';

  return (
    <div className="space-y-6">
      {/* Service Selector & Chronological Split Disclosure */}
      <section className="spti-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-[#172B46]">
                Evaluasi Model Deret Waktu & Proyeksi 6 Bulan
              </h2>
              <DataStatusBadge status="ACTUAL" compact />
              <DataStatusBadge status="FORECAST" compact />
            </div>
            <p className="text-xs text-[#475569]">
              Pelatihan & evaluasi dilakukan per layanan secara terpisah pada data penumpang AKTUAL menggunakan holdout kronologis 6 bulan ({forecasting.holdout_window}) tanpa data sintetis.
            </p>
          </div>

          <div
            className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-1 self-start"
            role="group"
            aria-label="Pilih layanan untuk peramalan"
          >
            {SERVICE_TABS.map((svc) => {
              const active = activeService === svc;
              return (
                <button
                  key={svc}
                  type="button"
                  onClick={() => handleSelectService(svc)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? svc === 'Suroboyo Bus'
                        ? 'bg-[#315B91] text-white shadow-sm'
                        : 'bg-[#15978C] text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#172B46]'
                  }`}
                >
                  <Bus size={14} weight="bold" aria-hidden="true" />
                  <span>{svc}</span>
                </button>
              );
            })}
          </div>
        </div>

        {filters?.service === 'Semua' && (
          <div className="flex items-start gap-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2.5 text-xs text-[#172B46]">
            <Info size={16} weight="bold" className="text-[#315B91] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Filter global saat ini berada pada &quot;Semua Layanan&quot;. Karena Suroboyo Bus memiliki 104 bulan observasi (2018-04 s.d. 2026-11) dan WiraWiri 42 bulan (2023-06 s.d. 2026-11), masing-masing layanan dimodelkan terpisah. Gunakan tombol layanan di atas untuk beralih dan menyelaraskan filter.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <SptiKpiCard
            label="Model Terbaik (Holdout 6M)"
            value={svcForecast.winner_model}
            subValue={winnerRow?.notes || 'Evaluasi berbasis RMSE terkecil'}
            dataStatus="ACTUAL"
            variant="compact"
            accentColor={serviceColor}
          />
          <SptiKpiCard
            label="Akurasi Holdout (WAPE / MAPE)"
            value={winnerRow ? `${formatDec(winnerRow.wape_pct, 2)}%` : 'N/A'}
            subValue={
              winnerRow
                ? `MAPE ${formatDec(winnerRow.mape_pct, 2)}% | RMSE ${formatInt(winnerRow.rmse)}`
                : undefined
            }
            dataStatus="DERIVED"
            variant="compact"
            accentColor="#172B46"
          />
          <SptiKpiCard
            label="Split Data Latih / Uji"
            value={`${svcForecast.train_months} / ${svcForecast.holdout_months} bln`}
            subValue={`Total ${svcForecast.total_actual_months} bulan AKTUAL (0% sintetis)`}
            dataStatus="ACTUAL"
            variant="compact"
            accentColor="#15978C"
          />
          <SptiKpiCard
            label={`Proyeksi ${formatYearMonthLabel(latestForecast?.year_month)}`}
            value={latestForecast ? formatInt(latestForecast.forecast) : 'N/A'}
            subValue={
              firstForecast
                ? `Awal ${formatYearMonthLabel(firstForecast.year_month)}: ${formatInt(firstForecast.forecast)}`
                : undefined
            }
            dataStatus="FORECAST"
            variant="compact"
            accentColor="#5B21B6"
          />
        </div>
      </section>

      {/* Combined Actual + Backtest + 6M Forecast Chart with 80%/95% Prediction Intervals */}
      <section className="spti-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
                Aktual, Backtest Holdout ({forecasting.holdout_window}), & Proyeksi 6 Bulan ({forecasting.forecast_window})
              </h3>
              <DataStatusBadge status="FORECAST" compact />
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              Garis putus-putus ungu menunjukkan proyeksi {svcForecast.winner_model} dengan pita ketidakpastian 80% dan 95%.
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-0.5 text-xs self-start">
            <button
              type="button"
              onClick={() => setWindowMode('recent_30m')}
              className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors ${
                windowMode === 'recent_30m'
                  ? 'bg-[#172B46] text-white'
                  : 'text-[#475569] hover:text-[#172B46]'
              }`}
            >
              30 Bulan + Forecast
            </button>
            <button
              type="button"
              onClick={() => setWindowMode('all')}
              className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors ${
                windowMode === 'all'
                  ? 'bg-[#172B46] text-white'
                  : 'text-[#475569] hover:text-[#172B46]'
              }`}
            >
              Semua Riwayat ({svcForecast.total_actual_months} bln)
            </button>
          </div>
        </div>

        <div className="h-[340px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartSeries} margin={{ top: 10, right: 16, left: 6, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis
                dataKey="year_month"
                tick={{ fontSize: 11, fill: '#475569' }}
                minTickGap={22}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#475569' }}
                tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                width={52}
              />
              <Tooltip content={<ForecastTooltip />} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <ReferenceLine
                x="2026-06"
                stroke="#D09B4E"
                strokeDasharray="4 4"
                label={{ value: 'Holdout', position: 'top', fontSize: 10, fill: '#92400E' }}
              />
              <ReferenceLine
                x="2026-11"
                stroke="#5B21B6"
                strokeDasharray="4 4"
                label={{ value: 'Batas Aktual', position: 'top', fontSize: 10, fill: '#5B21B6' }}
              />
              <Area
                isAnimationActive={false}
                type="monotone"
                dataKey="ci95"
                name="Interval Prediksi 95%"
                stroke="none"
                fill="#DDD6FE"
                fillOpacity={0.45}
                connectNulls={false}
              />
              <Area
                isAnimationActive={false}
                type="monotone"
                dataKey="ci80"
                name="Interval Prediksi 80%"
                stroke="none"
                fill="#A78BFA"
                fillOpacity={0.35}
                connectNulls={false}
              />
              <Line
                isAnimationActive={false}
                type="monotone"
                dataKey="actual"
                name="Ridership Aktual"
                stroke={serviceColor}
                strokeWidth={2.4}
                dot={false}
                connectNulls={false}
              />
              <Line
                isAnimationActive={false}
                type="monotone"
                dataKey="backtest"
                name="Prediksi Backtest"
                stroke="#D09B4E"
                strokeWidth={2}
                strokeDasharray="4 3"
                dot={{ r: 3, fill: '#D09B4E' }}
                connectNulls={false}
              />
              <Line
                isAnimationActive={false}
                type="monotone"
                dataKey="forecast"
                name={`Forecast (${svcForecast.winner_model})`}
                stroke="#5B21B6"
                strokeWidth={2.4}
                strokeDasharray="6 4"
                dot={{ r: 3.5, fill: '#5B21B6' }}
                connectNulls={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* 6-Month Forecast Numeric Table */}
        <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F4F6F9] text-[#475569] uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Periode</th>
                <th className="px-3 py-2.5 font-semibold text-right">Horizon</th>
                <th className="px-3 py-2.5 font-semibold text-right">Proyeksi (Pax)</th>
                <th className="px-3 py-2.5 font-semibold text-right">PI 80% Bawah</th>
                <th className="px-3 py-2.5 font-semibold text-right">PI 80% Atas</th>
                <th className="px-3 py-2.5 font-semibold text-right">PI 95% Bawah</th>
                <th className="px-3 py-2.5 font-semibold text-right">PI 95% Atas</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] tabular-nums">
              {(svcForecast.forecast_series || []).map((row) => (
                <tr key={row.year_month} className="hover:bg-[#F8FAFC]">
                  <td className="px-3 py-2 font-semibold text-[#172B46]">
                    {formatYearMonthLabel(row.year_month)} ({row.year_month})
                  </td>
                  <td className="px-3 py-2 text-right text-[#475569]">t+{row.horizon_step}</td>
                  <td className="px-3 py-2 text-right font-bold text-[#5B21B6]">
                    {formatInt(row.forecast)}
                  </td>
                  <td className="px-3 py-2 text-right text-[#475569]">{formatInt(row.lower_80)}</td>
                  <td className="px-3 py-2 text-right text-[#475569]">{formatInt(row.upper_80)}</td>
                  <td className="px-3 py-2 text-right text-[#64748B]">{formatInt(row.lower_95)}</td>
                  <td className="px-3 py-2 text-right text-[#64748B]">{formatInt(row.upper_95)}</td>
                  <td className="px-3 py-2">
                    <DataStatusBadge status={row.data_status || 'FORECAST'} compact />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Model Comparison Table */}
      <section className="spti-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <ChartLineUp size={18} weight="bold" className="text-[#315B91]" aria-hidden="true" />
              <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
                Perbandingan 5 Model Deret Waktu ({activeService})
              </h3>
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              Dievaluasi pada 6 bulan holdout kronologis ({forecasting.holdout_window}) dengan metrik kesalahan absolut dan persentase simetris.
            </p>
          </div>
          <DataStatusBadge status="DERIVED" />
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F4F6F9] text-[#475569] uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Model</th>
                <th className="px-3 py-2.5 font-semibold text-right">MAE</th>
                <th className="px-3 py-2.5 font-semibold text-right">RMSE</th>
                <th className="px-3 py-2.5 font-semibold text-right">MAPE (%)</th>
                <th className="px-3 py-2.5 font-semibold text-right">sMAPE (%)</th>
                <th className="px-3 py-2.5 font-semibold text-right">WAPE (%)</th>
                <th className="px-3 py-2.5 font-semibold">Spesifikasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] tabular-nums">
              {(svcForecast.model_comparison || []).map((m) => (
                <tr
                  key={m.model_name}
                  className={m.is_winner ? 'bg-[#ECFDF5]/60 font-medium' : 'hover:bg-[#F8FAFC]'}
                >
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#172B46]">{m.model_name}</span>
                      {m.is_winner && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] text-[10px] font-bold uppercase">
                          <CheckCircle size={11} weight="bold" aria-hidden="true" />
                          <span>Best Model</span>
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#0F172A]">{formatDec(m.mae, 2)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-[#172B46]">
                    {formatDec(m.rmse, 2)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#0F172A]">{formatPct(m.mape_pct, 2)}</td>
                  <td className="px-3 py-2.5 text-right text-[#0F172A]">{formatPct(m.smape_pct, 2)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-[#315B91]">
                    {formatPct(m.wape_pct, 2)}
                  </td>
                  <td className="px-3 py-2.5 text-[#475569] font-sans">{m.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Rolling Z-Score & IQR Anomaly Detection */}
      <section className="spti-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Pulse size={18} weight="bold" className="text-[#C65353]" aria-hidden="true" />
              <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
                Deteksi Anomali Deret Waktu ({activeService})
              </h3>
              <DataStatusBadge status="DERIVED" compact />
            </div>
            <p className="text-xs text-[#475569] mt-0.5">{anomalies?.method}</p>
          </div>

          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-0.5 text-xs self-start">
            <button
              type="button"
              onClick={() => setAnomalyScope('all')}
              className={`px-2.5 py-1.5 rounded-md font-semibold ${
                anomalyScope === 'all' ? 'bg-[#172B46] text-white' : 'text-[#475569]'
              }`}
            >
              Semua Layanan ({anomalies?.total_events || 0})
            </button>
            <button
              type="button"
              onClick={() => setAnomalyScope('active')}
              className={`px-2.5 py-1.5 rounded-md font-semibold ${
                anomalyScope === 'active' ? 'bg-[#172B46] text-white' : 'text-[#475569]'
              }`}
            >
              {activeService}
            </button>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2.5 text-xs text-[#92400E]">
          <Warning size={16} weight="bold" className="shrink-0 mt-0.5" aria-hidden="true" />
          <span>{anomalies?.non_causal_warning}</span>
        </div>

        <div className="h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={anomalyTimeline} margin={{ top: 10, right: 16, left: 6, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={22} />
              <YAxis
                yAxisId="pax"
                tick={{ fontSize: 11, fill: '#475569' }}
                tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                width={50}
              />
              <YAxis
                yAxisId="z"
                orientation="right"
                domain={[-4, 4]}
                tick={{ fontSize: 11, fill: '#64748B' }}
                width={38}
              />
              <Tooltip content={<AnomalyTooltip />} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <ReferenceLine yAxisId="z" y={2} stroke="#D09B4E" strokeDasharray="3 3" />
              <ReferenceLine yAxisId="z" y={-2} stroke="#C65353" strokeDasharray="3 3" />
              <Bar
                isAnimationActive={false}
                yAxisId="z"
                dataKey="z_score"
                name="Rolling Z-Score"
                fill="#CBD5E1"
                fillOpacity={0.55}
              />
              <Line
                isAnimationActive={false}
                yAxisId="pax"
                type="monotone"
                dataKey="rolling_mean_12m"
                name="Rolling Mean 12M"
                stroke="#94A3B8"
                strokeWidth={1.8}
                strokeDasharray="4 3"
                dot={false}
              />
              <Line
                isAnimationActive={false}
                yAxisId="pax"
                type="monotone"
                dataKey="passengers"
                name="Penumpang Aktual (Titik = Anomali)"
                stroke={serviceColor}
                strokeWidth={2.2}
                dot={<AnomalyMarkerDot />}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg max-h-[300px] overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F4F6F9] text-[#475569] uppercase tracking-wider text-[11px] sticky top-0">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Periode</th>
                <th className="px-3 py-2.5 font-semibold">Layanan</th>
                <th className="px-3 py-2.5 font-semibold text-right">Aktual (Pax)</th>
                <th className="px-3 py-2.5 font-semibold text-right">Rolling Mean 12M</th>
                <th className="px-3 py-2.5 font-semibold text-right">Z-Score</th>
                <th className="px-3 py-2.5 font-semibold">Kriteria</th>
                <th className="px-3 py-2.5 font-semibold">Arah Deviasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] tabular-nums">
              {filteredEvents.map((ev) => {
                const isDrop = String(ev.anomaly_direction || '').toLowerCase().includes('penurunan');
                return (
                  <tr key={`${ev.service_name}-${ev.year_month}`} className="hover:bg-[#F8FAFC]">
                    <td className="px-3 py-2 font-semibold text-[#172B46]">{ev.year_month}</td>
                    <td className="px-3 py-2 text-[#0F172A]">{ev.service_name}</td>
                    <td className="px-3 py-2 text-right font-semibold">{formatInt(ev.passengers)}</td>
                    <td className="px-3 py-2 text-right text-[#475569]">
                      {formatInt(ev.rolling_mean_12m)}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-bold ${
                        isDrop ? 'text-[#C65353]' : 'text-[#D09B4E]'
                      }`}
                    >
                      {formatDec(ev.z_score, 2)}
                    </td>
                    <td className="px-3 py-2 text-[#475569]">
                      {ev.is_zscore_anomaly ? '|z| >= 2.0' : ''}
                      {ev.is_zscore_anomaly && ev.is_iqr_anomaly ? ' + ' : ''}
                      {ev.is_iqr_anomaly ? 'IQR 1.5x' : ''}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold ${
                          isDrop
                            ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                            : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
                        }`}
                      >
                        {ev.anomaly_direction}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Limitations & Surabaya Spatial Cluster Context */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="spti-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
              Batasan Model Peramalan
            </h3>
            <DataStatusBadge status="ACTUAL" compact />
          </div>
          <ul className="space-y-2 text-xs text-[#475569] leading-relaxed list-disc pl-4">
            {(svcForecast.limitations || []).map((lim, idx) => (
              <li key={idx}>{lim}</li>
            ))}
          </ul>
        </section>

        <section className="spti-card p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin size={18} weight="bold" className="text-[#15978C]" aria-hidden="true" />
              <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
                Konteks Klaster Spasial Surabaya (K={clusters?.k || 3})
              </h3>
            </div>
            <DataStatusBadge status="DERIVED" compact />
          </div>

          <p className="text-xs text-[#475569]">
            Segmentasi {clusters?.algorithm || 'KMeans'} pada 31 kecamatan Kota Surabaya (Silhouette{' '}
            <span className="font-semibold text-[#172B46] tabular-nums">
              {formatDec(clusters?.silhouette_score, 4)}
            </span>
            ) memetakan ketimpangan akses sebagai konteks interpretasi pertumbuhan koridor.
          </p>

          <div className="space-y-2">
            {(clusters?.profiles || []).map((prof) => (
              <div
                key={prof.cluster_id}
                className="flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#172B46] truncate">
                    Klaster {prof.cluster_id}: {prof.cluster_label}
                  </div>
                  <div className="text-[11px] text-[#475569] tabular-nums">
                    {prof.kecamatan_count} kecamatan | Cakupan 400m {formatDec(prof.avg_bus_400m_area_pct, 1)}% | Gap {formatDec(prof.avg_gap_index, 1)}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {onNavigatePage && (
            <button
              type="button"
              onClick={() => onNavigatePage('geospatial')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#172B46] text-white text-xs font-semibold hover:bg-[#233E63] transition-colors"
            >
              <span>Buka Geospatial Intelligence</span>
              <ArrowRight size={14} weight="bold" aria-hidden="true" />
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
