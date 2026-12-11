import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ArrowSquareOut,
  Bus,
  Compass,
  Crosshair,
  Info,
  MapPin,
  Train,
  X,
} from '@phosphor-icons/react';
import {
  formatDec,
  formatInt,
  getChoroplethColor,
  getStopStyle,
  getTierMeta,
} from '../utils/formatters.js';
import { EmptyFilterState } from './StateViews.jsx';

const LAYER_OPTIONS = [
  {
    key: 'service_gap_index',
    label: 'Service Gap Index',
    legend: [
      { color: '#991B1B', label: '>= +10 (Kesenjangan Kritis)' },
      { color: '#DC2626', label: '0 s.d. +9,99 (Defisit Layanan)' },
      { color: '#D97706', label: '-10 s.d. -0,01 (Menengah)' },
      { color: '#0D9488', label: '-25 s.d. -10,01 (Terlayani)' },
      { color: '#047857', label: '< -25 (Surplus Layanan)' },
    ],
  },
  {
    key: 'potential_demand_index',
    label: 'Potential Demand Index',
    legend: [
      { color: '#7F1D1D', label: '>= 50 (Kebutuhan Sangat Tinggi)' },
      { color: '#B91C1C', label: '35 s.d. 49,99 (Tinggi)' },
      { color: '#D97706', label: '20 s.d. 34,99 (Menengah)' },
      { color: '#65A30D', label: '10 s.d. 19,99 (Rendah)' },
      { color: '#D6D3CD', label: '< 10 (Sangat Rendah)' },
    ],
  },
  {
    key: 'transport_supply_index',
    label: 'Transport Supply Index',
    legend: [
      { color: '#065F46', label: '>= 60 (Layanan Tinggi)' },
      { color: '#0F766E', label: '45 s.d. 59,99 (Memadai)' },
      { color: '#14B8A6', label: '30 s.d. 44,99 (Menengah)' },
      { color: '#D97706', label: '15 s.d. 29,99 (Terbatas)' },
      { color: '#B91C1C', label: '< 15 (Minim Layanan)' },
    ],
  },
];

function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function TabMapView({
  boundaries,
  stops,
  filteredKecamatan,
  allKecamatan,
  selectedCode,
  onSelectCode,
  onResetFilters,
}) {
  const [activeLayer, setActiveLayer] = useState('service_gap_index');
  const [visibleStops, setVisibleStops] = useState({
    bus_stop: true,
    trans_jatim: true,
    railway_station: true,
  });
  const [includeBaweanInBounds, setIncludeBaweanInBounds] = useState(false);

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const polygonLayerRef = useRef(null);
  const stopsLayerRef = useRef(null);
  const canvasRendererRef = useRef(null);

  const filteredCodeSet = useMemo(
    () => new Set(filteredKecamatan.map((k) => k.bps_region_code)),
    [filteredKecamatan]
  );

  const kecByCode = useMemo(() => {
    const map = new Map();
    allKecamatan.forEach((k) => map.set(k.bps_region_code, k));
    return map;
  }, [allKecamatan]);

  const selectedKec = selectedCode ? kecByCode.get(selectedCode) || null : null;

  const stopCounts = useMemo(() => {
    const counts = { bus_stop: 0, trans_jatim: 0, railway_station: 0 };
    if (!stops?.features) return counts;
    for (const f of stops.features) {
      const code = f.properties?.bps_region_code;
      if (filteredCodeSet.size > 0 && !filteredCodeSet.has(code)) continue;
      const t = f.properties?.stop_type;
      if (t in counts) counts[t] += 1;
    }
    return counts;
  }, [stops, filteredCodeSet]);

  const activeLayerMeta =
    LAYER_OPTIONS.find((l) => l.key === activeLayer) || LAYER_OPTIONS[0];

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [-7.28, 112.68],
      zoom: 11,
      preferCanvas: false,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      maxZoom: 18,
    }).addTo(map);

    canvasRendererRef.current = L.canvas({ padding: 0.5 });
    polygonLayerRef.current = L.layerGroup().addTo(map);
    stopsLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      polygonLayerRef.current = null;
      stopsLayerRef.current = null;
      canvasRendererRef.current = null;
    };
  }, []);

  // Render choropleth polygons when boundaries, filter, layer, or selection changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    const polyGroup = polygonLayerRef.current;
    if (!map || !polyGroup || !boundaries?.features) return;

    polyGroup.clearLayers();

    const geoLayer = L.geoJSON(boundaries, {
      style: (feature) => {
        const props = feature.properties || {};
        const code = props.bps_region_code;
        const isMatched = filteredCodeSet.has(code);
        const isSelected = selectedCode === code;

        if (!isMatched) {
          return {
            fillColor: '#E5E2DC',
            fillOpacity: 0.25,
            color: '#9CA3AF',
            weight: 0.8,
          };
        }

        const val = props[activeLayer];
        return {
          fillColor: getChoroplethColor(activeLayer, val),
          fillOpacity: isSelected ? 0.88 : 0.72,
          color: isSelected ? '#111827' : '#FFFFFF',
          weight: isSelected ? 2.8 : 1.2,
        };
      },
      onEachFeature: (feature, layer) => {
        const props = feature.properties || {};
        const code = props.bps_region_code;
        const val = props[activeLayer];
        const formattedVal = formatDec(val, 2);

        layer.bindTooltip(
          `<div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:12px;">
            <strong>${escapeHtml(props.district)}</strong><br/>
            <span style="color:#4B5563;">${escapeHtml(props.regency_city)}</span><br/>
            <span style="font-family:'IBM Plex Mono',monospace;">${escapeHtml(
              activeLayerMeta.label
            )}: ${escapeHtml(formattedVal)}</span>
          </div>`,
          { sticky: true, direction: 'top' }
        );

        layer.on('click', () => {
          onSelectCode(code);
        });
      },
    });

    geoLayer.addTo(polyGroup);
  }, [boundaries, filteredCodeSet, activeLayer, activeLayerMeta.label, selectedCode, onSelectCode]);

  // Fit bounds when filter or Bawean framing toggle changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !boundaries?.features || filteredCodeSet.size === 0) return;

    const targetFeatures = boundaries.features.filter((f) => {
      const p = f.properties || {};
      if (!filteredCodeSet.has(p.bps_region_code)) return false;
      if (!includeBaweanInBounds && Number(p.nearest_bus_stop_km) > 50) {
        return false;
      }
      return true;
    });

    const featuresToFit =
      targetFeatures.length > 0
        ? targetFeatures
        : boundaries.features.filter((f) => filteredCodeSet.has(f.properties?.bps_region_code));

    if (featuresToFit.length > 0) {
      const boundsLayer = L.geoJSON({ type: 'FeatureCollection', features: featuresToFit });
      const bounds = boundsLayer.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [20, 20], maxZoom: 13 });
      }
    }
  }, [boundaries, filteredCodeSet, includeBaweanInBounds]);

  // Render transit stop markers
  useEffect(() => {
    const stopsGroup = stopsLayerRef.current;
    const renderer = canvasRendererRef.current;
    if (!stopsGroup || !renderer || !stops?.features) return;

    stopsGroup.clearLayers();

    for (const feature of stops.features) {
      const p = feature.properties || {};
      if (!visibleStops[p.stop_type]) continue;
      if (filteredCodeSet.size > 0 && !filteredCodeSet.has(p.bps_region_code)) continue;

      const coords = feature.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;

      const [lon, lat] = coords;
      const style = getStopStyle(p.stop_type);

      const marker = L.circleMarker([lat, lon], {
        renderer,
        radius: style.radius,
        color: style.color,
        fillColor: style.fillColor,
        weight: 1.2,
        fillOpacity: 0.88,
      });

      const corridorLine = p.corridor_or_network
        ? `<div><span style="color:#4B5563;">Koridor:</span> ${escapeHtml(
            p.corridor_or_network
          )}</div>`
        : '';
      const operatorLine = p.operator
        ? `<div><span style="color:#4B5563;">Operator:</span> ${escapeHtml(p.operator)}</div>`
        : '';

      marker.bindPopup(
        `<div style="min-width:190px;font-family:'Plus Jakarta Sans',sans-serif;">
          <div style="font-size:11px;font-weight:600;text-transform:uppercase;color:${style.color};margin-bottom:2px;">
            ${escapeHtml(style.label)}
          </div>
          <div style="font-size:13px;font-weight:700;color:#111827;margin-bottom:6px;">
            ${escapeHtml(p.stop_name || 'Tanpa Nama')}
          </div>
          <div style="font-size:12px;color:#111827;">
            <div><span style="color:#4B5563;">Kecamatan:</span> ${escapeHtml(p.district)}</div>
            <div><span style="color:#4B5563;">Wilayah:</span> ${escapeHtml(p.regency_city)}</div>
            ${corridorLine}
            ${operatorLine}
          </div>
        </div>`
      );

      marker.addTo(stopsGroup);
    }
  }, [stops, visibleStops, filteredCodeSet]);

  const handleZoomToSelected = () => {
    const map = mapInstanceRef.current;
    if (!map || !selectedCode || !boundaries?.features) return;
    const target = boundaries.features.find(
      (f) => f.properties?.bps_region_code === selectedCode
    );
    if (!target) return;
    const bounds = L.geoJSON(target).getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    }
  };

  const toggleStopLayer = (typeKey) => {
    setVisibleStops((prev) => ({ ...prev, [typeKey]: !prev[typeKey] }));
  };

  const quickPickTop = useMemo(() => {
    return [...filteredKecamatan]
      .sort((a, b) => a.priority_rank - b.priority_rank)
      .slice(0, 6);
  }, [filteredKecamatan]);

  const sourceLinks = useMemo(() => {
    if (!selectedKec?.demand_source_url) return [];
    return selectedKec.demand_source_url
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
  }, [selectedKec]);

  return (
    <div className="space-y-4">
      {filteredKecamatan.length === 0 && (
        <EmptyFilterState onReset={onResetFilters} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Map Canvas & Layer Controls */}
        <div className="lg:col-span-8 bg-white border border-[#E5E2DC] rounded-lg overflow-hidden">
          <div className="p-3 sm:p-4 border-b border-[#E5E2DC] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-semibold text-[#111827]">
                  Peta Koroplet Kecamatan &amp; Simpul Transportasi
                </h2>
                <p className="text-xs text-[#4B5563]">
                  Klik poligon kecamatan untuk inspeksi detail indikator kebutuhan dan layanan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIncludeBaweanInBounds((v) => !v)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-md border border-[#E5E2DC] bg-[#F7F6F2] text-xs font-medium text-[#111827] hover:bg-[#EFECE6] transition-colors shrink-0"
              >
                <Compass size={15} className="text-[#0F766E]" aria-hidden="true" />
                <span>
                  {includeBaweanInBounds
                    ? 'Fokus Daratan Metro'
                    : 'Sertakan Pulau Bawean'}
                </span>
              </button>
            </div>

            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              {/* Layer selector */}
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Pilih lapisan peta">
                {LAYER_OPTIONS.map((layer) => {
                  const isActive = activeLayer === layer.key;
                  return (
                    <button
                      key={layer.key}
                      type="button"
                      onClick={() => setActiveLayer(layer.key)}
                      aria-pressed={isActive}
                      className={`min-h-[44px] px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                        isActive
                          ? 'bg-[#0F766E] text-white border-[#0F766E]'
                          : 'bg-white text-[#111827] border-[#E5E2DC] hover:bg-[#F7F6F2]'
                      }`}
                    >
                      {layer.label}
                    </button>
                  );
                })}
              </div>

              {/* Transit point toggles */}
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lapisan titik transit">
                <button
                  type="button"
                  onClick={() => toggleStopLayer('bus_stop')}
                  aria-pressed={visibleStops.bus_stop}
                  className={`inline-flex items-center gap-1.5 min-h-[44px] px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                    visibleStops.bus_stop
                      ? 'bg-[#F0FDFA] text-[#0F766E] border-[#0F766E]'
                      : 'bg-white text-[#4B5563] border-[#E5E2DC]'
                  }`}
                >
                  <Bus size={15} aria-hidden="true" />
                  <span>Bus OSM ({formatInt(stopCounts.bus_stop)})</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleStopLayer('trans_jatim')}
                  aria-pressed={visibleStops.trans_jatim}
                  className={`inline-flex items-center gap-1.5 min-h-[44px] px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                    visibleStops.trans_jatim
                      ? 'bg-[#FFFBEB] text-[#B45309] border-[#B45309]'
                      : 'bg-white text-[#4B5563] border-[#E5E2DC]'
                  }`}
                >
                  <MapPin size={15} aria-hidden="true" />
                  <span>Trans Jatim ({formatInt(stopCounts.trans_jatim)})</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleStopLayer('railway_station')}
                  aria-pressed={visibleStops.railway_station}
                  className={`inline-flex items-center gap-1.5 min-h-[44px] px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                    visibleStops.railway_station
                      ? 'bg-[#F3F4F6] text-[#111827] border-[#111827]'
                      : 'bg-white text-[#4B5563] border-[#E5E2DC]'
                  }`}
                >
                  <Train size={15} aria-hidden="true" />
                  <span>Stasiun KA ({formatInt(stopCounts.railway_station)})</span>
                </button>
              </div>
            </div>
          </div>

          <div
            ref={mapContainerRef}
            className="w-full h-[400px] sm:h-[500px] lg:h-[540px]"
            aria-label="Peta interaktif kesenjangan transportasi publik metropolitan Surabaya"
          />

          {/* Map Legend */}
          <div className="p-3 sm:px-4 bg-[#F7F6F2] border-t border-[#E5E2DC]">
            <div className="text-xs font-semibold text-[#111827] mb-1.5">
              Legenda: {activeLayerMeta.label}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {activeLayerMeta.legend.map((item) => (
                <div key={item.label} className="inline-flex items-center gap-1.5 text-xs text-[#4B5563]">
                  <span
                    className="w-3 h-3 rounded-sm border border-[#111827]/20 shrink-0"
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Live Kecamatan Inspector */}
        <aside
          aria-label="Inspektor detail kecamatan"
          className="lg:col-span-4 bg-white border border-[#E5E2DC] rounded-lg p-4 sm:p-5"
        >
          {selectedKec ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E5E2DC]">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-xs font-mono-num font-semibold text-[#4B5563]">
                      Peringkat #{selectedKec.priority_rank}
                    </span>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded border text-xs font-semibold ${
                        getTierMeta(selectedKec.priority_tier).bgClass
                      } ${getTierMeta(selectedKec.priority_tier).textClass} ${
                        getTierMeta(selectedKec.priority_tier).borderClass
                      }`}
                    >
                      {selectedKec.priority_tier}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[#111827]">{selectedKec.district}</h3>
                  <p className="text-xs text-[#4B5563]">
                    {selectedKec.regency_city} | Tahun Referensi {selectedKec.reference_year}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectCode(null)}
                  aria-label="Tutup detail kecamatan"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-md border border-[#E5E2DC] text-[#4B5563] hover:text-[#111827] hover:bg-[#F7F6F2]"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleZoomToSelected}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-md border border-[#0F766E] bg-[#F0FDFA] text-xs font-medium text-[#0F766E] hover:bg-[#CCFBF1] transition-colors"
                >
                  <Crosshair size={15} aria-hidden="true" />
                  <span>Fokus Peta ke Wilayah</span>
                </button>
              </div>

              {/* Composite Index Scores */}
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-md bg-[#F7F6F2] border border-[#E5E2DC]">
                  <div className="text-[11px] text-[#4B5563]">Gap Index</div>
                  <div
                    className="text-base font-bold font-mono-num mt-0.5"
                    style={{ color: getTierMeta(selectedKec.priority_tier).color }}
                  >
                    {selectedKec.service_gap_index > 0 ? '+' : ''}
                    {formatDec(selectedKec.service_gap_index, 2)}
                  </div>
                </div>
                <div className="p-2.5 rounded-md bg-[#F7F6F2] border border-[#E5E2DC]">
                  <div className="text-[11px] text-[#4B5563]">Demand</div>
                  <div className="text-base font-bold font-mono-num text-[#111827] mt-0.5">
                    {formatDec(selectedKec.potential_demand_index, 2)}
                  </div>
                </div>
                <div className="p-2.5 rounded-md bg-[#F7F6F2] border border-[#E5E2DC]">
                  <div className="text-[11px] text-[#4B5563]">Supply</div>
                  <div className="text-base font-bold font-mono-num text-[#0F766E] mt-0.5">
                    {formatDec(selectedKec.transport_supply_index, 2)}
                  </div>
                </div>
              </div>

              {/* Detailed Metrics */}
              <div className="space-y-3 text-xs">
                <div>
                  <h4 className="font-semibold text-[#111827] mb-1.5">Demografi &amp; Luas</h4>
                  <dl className="grid grid-cols-2 gap-y-1.5 gap-x-2 border-t border-[#E5E2DC] pt-1.5">
                    <dt className="text-[#4B5563]">Populasi</dt>
                    <dd className="text-right font-mono-num font-medium text-[#111827]">
                      {formatInt(selectedKec.population)} jiwa
                    </dd>
                    <dt className="text-[#4B5563]">Luas Wilayah</dt>
                    <dd className="text-right font-mono-num font-medium text-[#111827]">
                      {formatDec(selectedKec.area_km2, 2)} km2
                    </dd>
                    <dt className="text-[#4B5563]">Kepadatan</dt>
                    <dd className="text-right font-mono-num font-medium text-[#111827]">
                      {formatInt(selectedKec.population_density)} jiwa/km2
                    </dd>
                  </dl>
                </div>

                <div>
                  <h4 className="font-semibold text-[#111827] mb-1.5">Pasokan Transit</h4>
                  <dl className="grid grid-cols-2 gap-y-1.5 gap-x-2 border-t border-[#E5E2DC] pt-1.5">
                    <dt className="text-[#4B5563]">Halte / Titik Bus OSM</dt>
                    <dd className="text-right font-mono-num font-medium text-[#111827]">
                      {formatInt(selectedKec.bus_stop_count)}
                    </dd>
                    <dt className="text-[#4B5563]">Stasiun Kereta Api</dt>
                    <dd className="text-right font-mono-num font-medium text-[#111827]">
                      {formatInt(selectedKec.railway_station_count)}
                    </dd>
                    <dt className="text-[#4B5563]">Halte Trans Jatim</dt>
                    <dd className="text-right font-mono-num font-medium text-[#111827]">
                      {formatInt(selectedKec.trans_jatim_stop_count)}
                    </dd>
                    <dt className="text-[#4B5563]">Jarak Halte Terdekat</dt>
                    <dd className="text-right font-mono-num font-medium text-[#111827]">
                      {formatDec(selectedKec.nearest_bus_stop_km, 3)} km
                    </dd>
                    <dt className="text-[#4B5563]">Jarak Stasiun Terdekat</dt>
                    <dd className="text-right font-mono-num font-medium text-[#111827]">
                      {formatDec(selectedKec.nearest_station_km, 3)} km
                    </dd>
                    <dt className="text-[#4B5563]">Rasio Simpul / km2</dt>
                    <dd className="text-right font-mono-num font-medium text-[#111827]">
                      {formatDec(selectedKec.stops_per_km2, 2)}
                    </dd>
                    <dt className="text-[#4B5563]">Rasio Simpul / 10rb Jiwa</dt>
                    <dd className="text-right font-mono-num font-medium text-[#111827]">
                      {formatDec(selectedKec.stops_per_10k_pop, 3)}
                    </dd>
                  </dl>
                </div>

                <div>
                  <h4 className="font-semibold text-[#111827] mb-1.5">Titik Tarikan Aktivitas (POI)</h4>
                  <dl className="grid grid-cols-2 gap-y-1.5 gap-x-2 border-t border-[#E5E2DC] pt-1.5">
                    <dt className="text-[#4B5563]">Sekolah / Pendidikan</dt>
                    <dd className="text-right font-mono-num font-medium text-[#111827]">
                      {formatInt(selectedKec.school_count)}
                    </dd>
                    <dt className="text-[#4B5563]">Fasilitas Kesehatan</dt>
                    <dd className="text-right font-mono-num font-medium text-[#111827]">
                      {formatInt(selectedKec.healthcare_facility_count)}
                    </dd>
                    <dt className="text-[#4B5563]">Pasar / Mal / Ritel</dt>
                    <dd className="text-right font-mono-num font-medium text-[#111827]">
                      {formatInt(selectedKec.market_count)}
                    </dd>
                    <dt className="text-[#4B5563]">Kepadatan POI / km2</dt>
                    <dd className="text-right font-mono-num font-medium text-[#111827]">
                      {formatDec(selectedKec.poi_density_per_km2, 2)}
                    </dd>
                  </dl>
                </div>

                <div className="p-2.5 rounded-md bg-[#F7F6F2] border border-[#E5E2DC] space-y-1">
                  <div className="flex items-center gap-1.5 font-medium text-[#111827]">
                    <Info size={14} className="text-[#0F766E] shrink-0" aria-hidden="true" />
                    <span>Kode &amp; Catatan Penumpang</span>
                  </div>
                  <div className="font-mono-num text-[#4B5563]">
                    BPS: {selectedKec.bps_region_code} | HDX: {selectedKec.adm3_pcode}
                  </div>
                  <div className="text-[#4B5563]">
                    Penumpang aktual per kecamatan:{' '}
                    <span className="font-mono-num font-medium text-[#111827]">
                      {selectedKec.actual_ridership_kecamatan === null
                        ? 'NULL (hanya agregat koridor kota)'
                        : formatInt(selectedKec.actual_ridership_kecamatan)}
                    </span>
                  </div>
                </div>

                {sourceLinks.length > 0 && (
                  <div className="pt-1">
                    <div className="font-semibold text-[#111827] mb-1">Tautan Sumber BPS</div>
                    <div className="flex flex-col gap-1">
                      {sourceLinks.map((url, idx) => (
                        <a
                          key={url}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#0F766E] hover:underline break-all"
                        >
                          <ArrowSquareOut size={13} className="shrink-0" aria-hidden="true" />
                          <span>Portal BPS Resmi #{idx + 1}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div>
              <h3 className="text-sm font-semibold text-[#111827] mb-1">
                Inspektor Kecamatan
              </h3>
              <p className="text-xs text-[#4B5563] mb-4 leading-relaxed">
                Pilih salah satu poligon pada peta atau pilih kecamatan prioritas di bawah ini untuk melihat rincian demografi, infrastruktur transit, dan skor kesenjangan.
              </p>

              {quickPickTop.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                    Prioritas Tertinggi (Hasil Filter)
                  </div>
                  <div className="space-y-1.5">
                    {quickPickTop.map((k) => {
                      const tierMeta = getTierMeta(k.priority_tier);
                      return (
                        <button
                          key={k.bps_region_code}
                          type="button"
                          onClick={() => onSelectCode(k.bps_region_code)}
                          className="w-full min-h-[44px] px-3 py-2 rounded-md border border-[#E5E2DC] bg-[#F7F6F2] hover:bg-[#EFECE6] text-left flex items-center justify-between gap-2 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#111827] truncate">
                              #{k.priority_rank} {k.district}
                            </div>
                            <div className="text-[11px] text-[#4B5563] truncate">
                              {k.regency_city}
                            </div>
                          </div>
                          <span
                            className="font-mono-num text-xs font-semibold shrink-0"
                            style={{ color: tierMeta.color }}
                          >
                            {k.service_gap_index > 0 ? '+' : ''}
                            {formatDec(k.service_gap_index, 2)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
