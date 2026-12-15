import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Bus,
  Compass,
  Crosshair,
  Info,
  MagnifyingGlass,
  MapPin,
  MapTrifold,
  Stack,
  Train,
  X,
} from '@phosphor-icons/react';
import { DataStatusBadge } from '../SptiKpiCard.jsx';
import {
  formatDec,
  formatInt,
  getSurabayaChoroplethColor,
  getSurabayaTierMeta,
} from '../../utils/sptiFormatters.js';

const CHOROPLETH_LAYERS = [
  {
    key: 'surabaya_gap_index',
    label: 'Surabaya Gap Index',
    status: 'DERIVED',
    legend: [
      { color: '#C65353', label: '>= +15 (Gap Kritis)' },
      { color: '#DC7676', label: '0 s.d. +14,99 (Defisit)' },
      { color: '#D09B4E', label: '-15 s.d. -0,01 (Menengah)' },
      { color: '#315B91', label: '-30 s.d. -15,01 (Terlayani)' },
      { color: '#15978C', label: '< -30 (Surplus Layanan)' },
    ],
  },
  {
    key: 'surabaya_demand_index',
    label: 'Surabaya Demand Index',
    status: 'DERIVED',
    legend: [
      { color: '#172B46', label: '>= 60 (Sangat Tinggi)' },
      { color: '#315B91', label: '45 s.d. 59,99' },
      { color: '#5B84B5', label: '30 s.d. 44,99' },
      { color: '#94B2D3', label: '15 s.d. 29,99' },
      { color: '#D9E2EC', label: '< 15' },
    ],
  },
  {
    key: 'surabaya_supply_index',
    label: 'Surabaya Supply Index',
    status: 'DERIVED',
    legend: [
      { color: '#0E6B63', label: '>= 65 (Tinggi)' },
      { color: '#15978C', label: '45 s.d. 64,99' },
      { color: '#4DB5AC', label: '30 s.d. 44,99' },
      { color: '#D09B4E', label: '15 s.d. 29,99' },
      { color: '#C65353', label: '< 15 (Minim)' },
    ],
  },
  {
    key: 'population_density',
    label: 'Kepadatan Penduduk',
    status: 'ACTUAL',
    legend: [
      { color: '#172B46', label: '>= 20.000 jiwa/km2' },
      { color: '#315B91', label: '12.000 s.d. 19.999' },
      { color: '#6085B3', label: '7.000 s.d. 11.999' },
      { color: '#A3BCD8', label: '3.500 s.d. 6.999' },
      { color: '#DCE5F0', label: '< 3.500 jiwa/km2' },
    ],
  },
  {
    key: 'bus_400m_area_pct',
    label: 'Cakupan Buffer 400m (%)',
    status: 'DERIVED',
    legend: [
      { color: '#0E6B63', label: '>= 65%' },
      { color: '#15978C', label: '45% s.d. 64,9%' },
      { color: '#4DB5AC', label: '30% s.d. 44,9%' },
      { color: '#D09B4E', label: '15% s.d. 29,9%' },
      { color: '#C65353', label: '< 15%' },
    ],
  },
  {
    key: 'stops_per_km2',
    label: 'Kepadatan Halte (/km2)',
    status: 'DERIVED',
    legend: [
      { color: '#0E6B63', label: '>= 5,0 titik/km2' },
      { color: '#15978C', label: '3,0 s.d. 4,99' },
      { color: '#4DB5AC', label: '1,5 s.d. 2,99' },
      { color: '#D09B4E', label: '0,1 s.d. 1,49' },
      { color: '#C65353', label: '0 titik/km2' },
    ],
  },
  {
    key: 'dedup_bus_stops_count',
    label: 'Jumlah Titik Pemberhentian',
    status: 'DERIVED',
    legend: [
      { color: '#172B46', label: '>= 40 titik' },
      { color: '#315B91', label: '25 s.d. 39 titik' },
      { color: '#15978C', label: '12 s.d. 24 titik' },
      { color: '#D09B4E', label: '1 s.d. 11 titik' },
      { color: '#C65353', label: '0 titik' },
    ],
  },
];

const ASSET_STOP_STYLE = {
  'Halte Premium / Terminal': {
    color: '#172B46',
    fillColor: '#172B46',
    radius: 6.5,
    shortLabel: 'Halte Premium',
  },
  'Halte Standar Bershelter': {
    color: '#315B91',
    fillColor: '#315B91',
    radius: 5,
    shortLabel: 'Halte Standar',
  },
  'Bus Stop Sederhana (Rambu)': {
    color: '#15978C',
    fillColor: '#15978C',
    radius: 3.8,
    shortLabel: 'Bus Stop Sederhana',
  },
};

function escapeHtml(val) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default function GeospatialPage({
  spti,
  boundaries,
  stopsAssets,
  routes,
  filters,
  setFilters,
}) {
  const [activeLayer, setActiveLayer] = useState('surabaya_gap_index');
  const [districtSearch, setDistrictSearch] = useState('');
  const [routeServiceFilter, setRouteServiceFilter] = useState('Semua');
  const [showRoutes, setShowRoutes] = useState(true);
  const [showBusAssets, setShowBusAssets] = useState(true);
  const [showContextTransJatim, setShowContextTransJatim] = useState(false);
  const [showContextRail, setShowContextRail] = useState(true);
  const [showBufferOverlay, setShowBufferOverlay] = useState(false);
  const [bufferRadiusM, setBufferRadiusM] = useState(400);

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const polygonLayerRef = useRef(null);
  const bufferLayerRef = useRef(null);
  const routesLayerRef = useRef(null);
  const stopsLayerRef = useRef(null);
  const canvasRendererRef = useRef(null);

  const districts = useMemo(
    () => (Array.isArray(spti?.surabaya_districts) ? spti.surabaya_districts : []),
    [spti]
  );

  const districtByCode = useMemo(() => {
    const map = new Map();
    for (const d of districts) {
      map.set(d.bps_region_code, d);
    }
    return map;
  }, [districts]);

  const filteredDistricts = useMemo(() => {
    const q = districtSearch.trim().toLowerCase();
    return districts.filter((d) => {
      if (!q) return true;
      return (
        String(d.district || '').toLowerCase().includes(q) ||
        String(d.bps_region_code || '').toLowerCase().includes(q)
      );
    });
  }, [districts, districtSearch]);

  const filteredCodeSet = useMemo(
    () => new Set(filteredDistricts.map((d) => d.bps_region_code)),
    [filteredDistricts]
  );

  const selectedDistrict = filters.districtCode
    ? districtByCode.get(filters.districtCode) || null
    : null;

  const activeLayerMeta =
    CHOROPLETH_LAYERS.find((l) => l.key === activeLayer) || CHOROPLETH_LAYERS[0];

  const allRoutes = useMemo(
    () => (Array.isArray(routes?.features) ? routes.features : []),
    [routes]
  );

  const visibleRoutes = useMemo(() => {
    const effectiveFilter =
      filters.service !== 'Semua' ? filters.service : routeServiceFilter;

    return allRoutes.filter((f) => {
      const p = f.properties || {};
      const st = p.service_type || '';
      if (st === 'Trans Jatim' && !showContextTransJatim) return false;
      if (effectiveFilter !== 'Semua') {
        if (st === 'Trans Jatim') return showContextTransJatim;
        return st === effectiveFilter;
      }
      return true;
    });
  }, [allRoutes, filters.service, routeServiceFilter, showContextTransJatim]);

  const stopCounts = useMemo(() => {
    const counts = {
      premium: 0,
      standar: 0,
      sederhana: 0,
      trans_jatim: 0,
      railway_station: 0,
    };
    const features = Array.isArray(stopsAssets?.features) ? stopsAssets.features : [];
    for (const f of features) {
      const p = f.properties || {};
      if (p.stop_type === 'railway_station') counts.railway_station += 1;
      else if (p.stop_type === 'trans_jatim') counts.trans_jatim += 1;
      else if (p.asset_class === 'Halte Premium / Terminal') counts.premium += 1;
      else if (p.asset_class === 'Halte Standar Bershelter') counts.standar += 1;
      else counts.sederhana += 1;
    }
    return counts;
  }, [stopsAssets]);

  const selectDistrictCode = (code) => {
    setFilters((prev) => ({ ...prev, districtCode: code || null }));
  };

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [-7.265, 112.74],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri | Batas &amp; Simpul: OpenStreetMap &amp; HDX (31 Kec. Surabaya)',
        maxZoom: 18,
      }
    ).addTo(map);
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 18,
        pane: 'overlayPane',
      }
    ).addTo(map);

    canvasRendererRef.current = L.canvas({ padding: 0.5 });
    polygonLayerRef.current = L.layerGroup().addTo(map);
    bufferLayerRef.current = L.layerGroup().addTo(map);
    routesLayerRef.current = L.layerGroup().addTo(map);
    stopsLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    if (boundaries?.features?.length) {
      const bLayer = L.geoJSON(boundaries);
      const b = bLayer.getBounds();
      if (b.isValid()) {
        map.fitBounds(b, { padding: [18, 18], maxZoom: 13 });
      }
    }

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      polygonLayerRef.current = null;
      bufferLayerRef.current = null;
      routesLayerRef.current = null;
      stopsLayerRef.current = null;
      canvasRendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    const polyGroup = polygonLayerRef.current;
    if (!polyGroup || !boundaries?.features) return;

    polyGroup.clearLayers();

    const geoLayer = L.geoJSON(boundaries, {
      style: (feature) => {
        const p = feature.properties || {};
        const code = p.bps_region_code;
        const matched = filteredCodeSet.has(code);
        const isSelected = filters.districtCode === code;

        if (!matched) {
          return {
            fillColor: '#E2E8F0',
            fillOpacity: 0.2,
            color: '#94A3B8',
            weight: 0.8,
          };
        }

        const val = p[activeLayer];
        return {
          fillColor: getSurabayaChoroplethColor(activeLayer, val),
          fillOpacity: isSelected ? 0.86 : 0.68,
          color: isSelected ? '#172B46' : '#FFFFFF',
          weight: isSelected ? 3 : 1.3,
        };
      },
      onEachFeature: (feature, layer) => {
        const p = feature.properties || {};
        const code = p.bps_region_code;
        const val = p[activeLayer];
        const formatted =
          activeLayer === 'stops_per_km2'
            ? `${formatDec(val, 2)} titik/km2`
            : activeLayer === 'dedup_bus_stops_count'
            ? `${formatInt(val)} titik`
            : activeLayer === 'population_density'
            ? `${formatInt(val)} jiwa/km2`
            : activeLayer === 'bus_400m_area_pct'
            ? `${formatDec(val, 2)}%`
            : formatDec(val, 2);

        layer.bindTooltip(
          `<div style="font-family:'Inter',sans-serif;font-size:12px;">
            <strong>${escapeHtml(p.district)}</strong><br/>
            <span style="color:#475569;">${escapeHtml(activeLayerMeta.label)}: </span>
            <span style="font-weight:700;color:#172B46;">${escapeHtml(formatted)}</span>
          </div>`,
          { sticky: true, direction: 'top' }
        );

        layer.on('click', () => {
          selectDistrictCode(code);
        });
      },
    });

    geoLayer.addTo(polyGroup);
  }, [
    boundaries,
    filteredCodeSet,
    activeLayer,
    activeLayerMeta.label,
    filters.districtCode,
  ]);

  useEffect(() => {
    const routesGroup = routesLayerRef.current;
    if (!routesGroup) return;

    routesGroup.clearLayers();
    if (!showRoutes || visibleRoutes.length === 0) return;

    const layer = L.geoJSON(
      { type: 'FeatureCollection', features: visibleRoutes },
      {
        style: (feature) => {
          const p = feature.properties || {};
          const isTj = p.service_type === 'Trans Jatim';
          return {
            color: p.color || (p.service_type === 'WiraWiri Suroboyo' ? '#15978C' : '#315B91'),
            weight: isTj ? 2.5 : 3.2,
            opacity: isTj ? 0.65 : 0.88,
            dashArray: isTj ? '6 4' : undefined,
          };
        },
        onEachFeature: (feature, rLayer) => {
          const p = feature.properties || {};
          rLayer.bindPopup(
            `<div style="min-width:210px;font-family:'Inter',sans-serif;">
              <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
                <span style="padding:2px 6px;border-radius:4px;font-size:11px;font-weight:700;color:#fff;background:${escapeHtml(
                  p.color || '#315B91'
                )};">${escapeHtml(p.route_code || '-')}</span>
                <span style="font-size:11px;color:#475569;font-weight:600;">${escapeHtml(
                  p.service_type || ''
                )}</span>
              </div>
              <div style="font-size:13px;font-weight:700;color:#172B46;margin-bottom:4px;">${escapeHtml(
                p.route_name || ''
              )}</div>
              <div style="font-size:12px;color:#475569;">
                <div>Panjang: <strong style="color:#0F172A;">${formatDec(p.length_km, 2)} km</strong></div>
                <div>Jam Operasional: ${escapeHtml(p.operating_hours || 'N/A')}</div>
                <div>Kecamatan: ${escapeHtml(p.districts_crossed || 'N/A')}</div>
              </div>
            </div>`
          );
        },
      }
    );

    layer.addTo(routesGroup);
  }, [showRoutes, visibleRoutes]);

  useEffect(() => {
    const bufferGroup = bufferLayerRef.current;
    const renderer = canvasRendererRef.current;
    if (!bufferGroup || !renderer || !stopsAssets?.features) return;

    bufferGroup.clearLayers();
    if (!showBufferOverlay) return;

    for (const f of stopsAssets.features) {
      const p = f.properties || {};
      if (p.stop_type !== 'bus_stop_site') continue;
      if (filteredCodeSet.size > 0 && !filteredCodeSet.has(p.bps_region_code)) continue;
      const coords = f.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;

      L.circle([coords[1], coords[0]], {
        renderer,
        radius: bufferRadiusM,
        color: '#315B91',
        weight: 0.7,
        opacity: 0.45,
        fillColor: '#315B91',
        fillOpacity: 0.08,
        interactive: false,
      }).addTo(bufferGroup);
    }
  }, [stopsAssets, showBufferOverlay, bufferRadiusM, filteredCodeSet]);

  useEffect(() => {
    const stopsGroup = stopsLayerRef.current;
    const renderer = canvasRendererRef.current;
    if (!stopsGroup || !renderer || !stopsAssets?.features) return;

    stopsGroup.clearLayers();

    for (const f of stopsAssets.features) {
      const p = f.properties || {};
      const st = p.stop_type;

      if (st === 'bus_stop_site' && !showBusAssets) continue;
      if (st === 'trans_jatim' && !showContextTransJatim) continue;
      if (st === 'railway_station' && !showContextRail) continue;
      if (filteredCodeSet.size > 0 && p.bps_region_code && !filteredCodeSet.has(p.bps_region_code)) {
        continue;
      }

      const coords = f.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;

      const [lon, lat] = coords;
      let style = ASSET_STOP_STYLE[p.asset_class] || {
        color: '#15978C',
        fillColor: '#15978C',
        radius: 3.8,
      };
      if (st === 'railway_station') {
        style = { color: '#172B46', fillColor: '#FFFFFF', radius: 6 };
      } else if (st === 'trans_jatim') {
        style = { color: '#D09B4E', fillColor: '#D09B4E', radius: 4.8 };
      }

      const marker = L.circleMarker([lat, lon], {
        renderer,
        radius: style.radius,
        color: style.color,
        fillColor: style.fillColor,
        weight: st === 'railway_station' ? 2.2 : 1.2,
        fillOpacity: 0.9,
      });

      const categoryLabel =
        st === 'railway_station'
          ? 'Stasiun KAI (Konteks)'
          : st === 'trans_jatim'
          ? 'Halte Trans Jatim (Konteks)'
          : 'Titik Pemberhentian Surabaya';

      marker.bindPopup(
        `<div style="min-width:220px;font-family:'Inter',sans-serif;">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:${style.color};margin-bottom:2px;">
            ${escapeHtml(categoryLabel)}
          </div>
          <div style="font-size:13px;font-weight:700;color:#172B46;margin-bottom:6px;">
            ${escapeHtml(p.stop_name || 'Titik Tanpa Nama')}
          </div>
          <div style="font-size:12px;color:#0F172A;line-height:1.5;">
            <div><span style="color:#475569;">Klasifikasi:</span> <strong>${escapeHtml(p.asset_class || 'N/A')}</strong></div>
            <div><span style="color:#475569;">Kecamatan:</span> <strong>${escapeHtml(p.district || 'N/A')}</strong></div>
            ${
              p.dedup_count > 1
                ? `<div><span style="color:#475569;">Titik OSM Tergabung (35m):</span> ${escapeHtml(p.dedup_count)}</div>`
                : ''
            }
            ${
              p.osm_tags
                ? `<div style="margin-top:3px;font-size:11px;color:#475569;">OSM: ${escapeHtml(p.osm_tags)}</div>`
                : ''
            }
          </div>
        </div>`
      );

      marker.addTo(stopsGroup);
    }
  }, [
    stopsAssets,
    showBusAssets,
    showContextTransJatim,
    showContextRail,
    filteredCodeSet,
  ]);

  const zoomToSelected = () => {
    const map = mapInstanceRef.current;
    if (!map || !filters.districtCode || !boundaries?.features) return;
    const target = boundaries.features.find(
      (f) => f.properties?.bps_region_code === filters.districtCode
    );
    if (!target) return;
    const b = L.geoJSON(target).getBounds();
    if (b.isValid()) {
      map.fitBounds(b, { padding: [32, 32], maxZoom: 14 });
    }
  };

  const resetSurabayaView = () => {
    const map = mapInstanceRef.current;
    if (!map || !boundaries?.features) return;
    const b = L.geoJSON(boundaries).getBounds();
    if (b.isValid()) {
      map.fitBounds(b, { padding: [18, 18], maxZoom: 13 });
    }
  };

  const topGapDistricts = useMemo(
    () =>
      [...districts]
        .sort((a, b) => Number(a.surabaya_priority_rank || 99) - Number(b.surabaya_priority_rank || 99))
        .slice(0, 6),
    [districts]
  );

  return (
    <div className="space-y-4">
      <div className="spti-card p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <MagnifyingGlass
              size={15}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#475569]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={districtSearch}
              onChange={(e) => setDistrictSearch(e.target.value)}
              placeholder="Cari kecamatan Surabaya..."
              aria-label="Cari kecamatan Surabaya"
              className="min-h-[38px] pl-8 pr-3 py-1 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] text-xs text-[#0F172A] w-56"
            />
          </div>

          <select
            aria-label="Pilih Kecamatan Kota Surabaya"
            value={filters.districtCode || ''}
            onChange={(e) => selectDistrictCode(e.target.value || null)}
            className="min-h-[38px] px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#172B46]"
          >
            <option value="">Semua 31 Kecamatan Surabaya</option>
            {[...districts]
              .sort((a, b) => String(a.district).localeCompare(String(b.district), 'id'))
              .map((d) => (
                <option key={d.bps_region_code} value={d.bps_region_code}>
                  {d.district} (#{d.surabaya_priority_rank} Gap)
                </option>
              ))}
          </select>

          <button
            type="button"
            onClick={resetSurabayaView}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] text-xs font-semibold text-[#172B46] hover:bg-[#E2E8F0]"
          >
            <Compass size={14} weight="bold" className="text-[#315B91]" />
            <span>Reset Zoom Surabaya</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[#475569] font-medium">Cakupan Spasial:</span>
          <span className="px-2 py-1 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] text-[#315B91] font-semibold">
            Kota Surabaya Only (31 Kecamatan)
          </span>
          <DataStatusBadge status="DERIVED" compact />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 spti-card overflow-hidden">
          <div className="p-3 sm:p-4 border-b border-[#E2E8F0] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapTrifold size={18} weight="bold" className="text-[#315B91]" />
                <h2 className="text-sm font-bold text-[#172B46]">
                  Peta Spasial, 17 Koridor &amp; Titik Pemberhentian Surabaya
                </h2>
              </div>
              <DataStatusBadge status={activeLayerMeta.status} compact />
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Pilih metrik koroplet">
              {CHOROPLETH_LAYERS.map((layer) => {
                const active = activeLayer === layer.key;
                return (
                  <button
                    key={layer.key}
                    type="button"
                    onClick={() => setActiveLayer(layer.key)}
                    aria-pressed={active}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-[#315B91] text-white border-[#315B91]'
                        : 'bg-white text-[#475569] border-[#E2E8F0] hover:bg-[#F4F6F9] hover:text-[#172B46]'
                    }`}
                  >
                    {layer.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setShowBusAssets((v) => !v)}
                aria-pressed={showBusAssets}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                  showBusAssets
                    ? 'bg-[#EFF6FF] text-[#315B91] border-[#315B91]'
                    : 'bg-white text-[#475569] border-[#E2E8F0]'
                }`}
              >
                <Bus size={14} weight="bold" />
                <span>
                  Titik Pemberhentian ({formatInt(stopCounts.premium + stopCounts.standar + stopCounts.sederhana)})
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowRoutes((v) => !v)}
                aria-pressed={showRoutes}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                  showRoutes
                    ? 'bg-[#ECFDF5] text-[#15978C] border-[#15978C]'
                    : 'bg-white text-[#475569] border-[#E2E8F0]'
                }`}
              >
                <Stack size={14} weight="bold" />
                <span>Koridor Aktif ({formatInt(visibleRoutes.length)})</span>
              </button>

              <button
                type="button"
                onClick={() => setShowContextRail((v) => !v)}
                aria-pressed={showContextRail}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                  showContextRail
                    ? 'bg-[#F1F5F9] text-[#172B46] border-[#172B46]'
                    : 'bg-white text-[#475569] border-[#E2E8F0]'
                }`}
              >
                <Train size={14} weight="bold" />
                <span>Stasiun KA Konteks ({formatInt(stopCounts.railway_station)})</span>
              </button>

              <button
                type="button"
                onClick={() => setShowContextTransJatim((v) => !v)}
                aria-pressed={showContextTransJatim}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                  showContextTransJatim
                    ? 'bg-[#FFFBEB] text-[#92400E] border-[#D09B4E]'
                    : 'bg-white text-[#475569] border-[#E2E8F0]'
                }`}
              >
                <MapPin size={14} weight="bold" />
                <span>Trans Jatim Konteks ({formatInt(stopCounts.trans_jatim)})</span>
              </button>

              <button
                type="button"
                onClick={() => setShowBufferOverlay((v) => !v)}
                aria-pressed={showBufferOverlay}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                  showBufferOverlay
                    ? 'bg-[#EFF6FF] text-[#315B91] border-[#315B91]'
                    : 'bg-white text-[#475569] border-[#E2E8F0]'
                }`}
              >
                <Crosshair size={14} weight="bold" />
                <span>Buffer Euclidean ({bufferRadiusM}m)</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-[#475569] font-medium">Filter Rute Peta:</span>
                {['Semua', 'Suroboyo Bus', 'WiraWiri Suroboyo'].map((svc) => {
                  const active =
                    (filters.service !== 'Semua' ? filters.service : routeServiceFilter) === svc;
                  return (
                    <button
                      key={svc}
                      type="button"
                      onClick={() => {
                        setRouteServiceFilter(svc);
                        if (filters.service !== 'Semua') {
                          setFilters((prev) => ({ ...prev, service: svc }));
                        }
                      }}
                      className={`px-2 py-1 rounded-md border text-[11px] font-semibold ${
                        active
                          ? 'bg-[#172B46] text-white border-[#172B46]'
                          : 'bg-[#F4F6F9] text-[#475569] border-[#E2E8F0]'
                      }`}
                    >
                      {svc}
                    </button>
                  );
                })}
              </div>

              {showBufferOverlay && (
                <label className="flex items-center gap-2 text-xs text-[#172B46] font-medium tabular-nums">
                  <span>Radius Aksesibilitas:</span>
                  <input
                    type="range"
                    min={250}
                    max={800}
                    step={50}
                    value={bufferRadiusM}
                    onChange={(e) => setBufferRadiusM(Number(e.target.value))}
                    className="w-28 accent-[#315B91]"
                  />
                  <span className="font-bold text-[#315B91]">{bufferRadiusM} m</span>
                </label>
              )}
            </div>
          </div>

          <div
            ref={mapContainerRef}
            className="w-full h-[420px] sm:h-[520px]"
            aria-label="Peta Spasial 31 Kecamatan Kota Surabaya"
          />

          <div className="p-3 sm:px-4 bg-[#F4F6F9] border-t border-[#E2E8F0] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#172B46]">
                Legenda: {activeLayerMeta.label}
              </span>
              <span className="text-[11px] text-[#475569]">
                Halte Surabaya: {formatInt(stopCounts.premium)} Premium |{' '}
                {formatInt(stopCounts.standar)} Standar | {formatInt(stopCounts.sederhana)} Sederhana
              </span>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {activeLayerMeta.legend.map((item) => (
                <div key={item.label} className="inline-flex items-center gap-1.5 text-xs text-[#475569]">
                  <span
                    className="w-3 h-3 rounded-sm border border-[#0F172A]/20 shrink-0"
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <aside
          aria-label="Inspektor Kecamatan Surabaya"
          className="lg:col-span-4 spti-card p-4 sm:p-5 space-y-4"
        >
          {selectedDistrict ? (
            <>
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-xs font-bold tabular-nums text-[#475569]">
                      Rank #{selectedDistrict.surabaya_priority_rank} / 31
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                        getSurabayaTierMeta(selectedDistrict.surabaya_priority_tier).bgClass
                      } ${getSurabayaTierMeta(selectedDistrict.surabaya_priority_tier).textClass} ${
                        getSurabayaTierMeta(selectedDistrict.surabaya_priority_tier).borderClass
                      }`}
                    >
                      {selectedDistrict.surabaya_priority_tier}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[#172B46]">
                    Kecamatan {selectedDistrict.district}
                  </h3>
                  <p className="text-xs text-[#475569]">
                    Kode BPS {selectedDistrict.bps_region_code} | {selectedDistrict.cluster_label}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => selectDistrictCode(null)}
                  aria-label="Tutup inspektor kecamatan"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:text-[#172B46]"
                >
                  <X size={16} weight="bold" />
                </button>
              </div>

              <button
                type="button"
                onClick={zoomToSelected}
                className="w-full inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-[#315B91] bg-[#EFF6FF] text-xs font-semibold text-[#315B91] hover:bg-[#DBEAFE]"
              >
                <Crosshair size={14} weight="bold" />
                <span>Fokus Peta ke Kecamatan {selectedDistrict.district}</span>
              </button>

              <div className="grid grid-cols-3 gap-2 tabular-nums">
                <div className="p-2.5 rounded-lg bg-[#F4F6F9] border border-[#E2E8F0]">
                  <div className="text-[11px] text-[#475569]">Gap Index</div>
                  <div
                    className="text-base font-bold mt-0.5"
                    style={{
                      color: getSurabayaTierMeta(selectedDistrict.surabaya_priority_tier).color,
                    }}
                  >
                    {selectedDistrict.surabaya_gap_index > 0 ? '+' : ''}
                    {formatDec(selectedDistrict.surabaya_gap_index, 2)}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F4F6F9] border border-[#E2E8F0]">
                  <div className="text-[11px] text-[#475569]">Demand</div>
                  <div className="text-base font-bold text-[#172B46] mt-0.5">
                    {formatDec(selectedDistrict.surabaya_demand_index, 2)}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F4F6F9] border border-[#E2E8F0]">
                  <div className="text-[11px] text-[#475569]">Supply</div>
                  <div className="text-base font-bold text-[#315B91] mt-0.5">
                    {formatDec(selectedDistrict.surabaya_supply_index, 2)}
                  </div>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <h4 className="font-bold text-[#172B46] mb-1.5">Demografi &amp; Cakupan 400m</h4>
                  <dl className="grid grid-cols-2 gap-y-1.5 border-t border-[#E2E8F0] pt-1.5 tabular-nums">
                    <dt className="text-[#475569]">Populasi (2025)</dt>
                    <dd className="text-right font-semibold">{formatInt(selectedDistrict.population)} jiwa</dd>
                    <dt className="text-[#475569]">Luas &amp; Kepadatan</dt>
                    <dd className="text-right font-semibold">
                      {formatDec(selectedDistrict.area_km2, 2)} km2 ({formatInt(selectedDistrict.population_density)}/km2)
                    </dd>
                    <dt className="text-[#475569]">Cakupan Area 400m</dt>
                    <dd className="text-right font-semibold text-[#15978C]">
                      {formatDec(selectedDistrict.bus_400m_area_pct, 2)}%
                    </dd>
                    <dt className="text-[#475569]">Populasi Tercakup 400m</dt>
                    <dd className="text-right font-semibold">
                      {formatInt(selectedDistrict.est_pop_400m)} jiwa
                    </dd>
                  </dl>
                </div>

                <div>
                  <h4 className="font-bold text-[#172B46] mb-1.5">Audit Titik Pemberhentian Kecamatan</h4>
                  <dl className="grid grid-cols-2 gap-y-1.5 border-t border-[#E2E8F0] pt-1.5 tabular-nums">
                    <dt className="text-[#475569]">Halte Premium</dt>
                    <dd className="text-right font-semibold">{formatInt(selectedDistrict.halte_premium_count)}</dd>
                    <dt className="text-[#475569]">Halte Standar Bershelter</dt>
                    <dd className="text-right font-semibold">{formatInt(selectedDistrict.halte_standar_count)}</dd>
                    <dt className="text-[#475569]">Bus Stop Sederhana</dt>
                    <dd className="text-right font-semibold">{formatInt(selectedDistrict.bus_stop_sederhana_count)}</dd>
                    <dt className="text-[#475569]">Total Titik Fisik</dt>
                    <dd className="text-right font-bold text-[#315B91]">
                      {formatInt(selectedDistrict.dedup_bus_stops_count)} lokasi
                    </dd>
                    <dt className="text-[#475569]">Kepadatan Halte</dt>
                    <dd className="text-right font-semibold">
                      {formatDec(selectedDistrict.stops_per_km2, 2)} /km2
                    </dd>
                    <dt className="text-[#475569]">Koridor SB/WW</dt>
                    <dd className="text-right font-semibold">
                      {selectedDistrict.sby_routes_serving_codes || 'Belum terlayani'}
                    </dd>
                  </dl>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-[#172B46] mb-1">
                  Inspektor Kecamatan Kota Surabaya
                </h3>
                <p className="text-xs text-[#475569]">
                  Klik salah satu poligon dari 31 kecamatan atau pilih dari daftar prioritas gap tertinggi di bawah ini.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                <div className="p-2.5 rounded-lg bg-[#F4F6F9] border border-[#E2E8F0]">
                  <div className="text-[11px] text-[#475569]">Titik Pemberhentian</div>
                  <div className="text-base font-bold text-[#172B46] mt-0.5">
                    {formatInt(spti?.stop_points_summary?.total_physical_sites || 765)} lokasi
                  </div>
                  <div className="text-[10px] text-[#475569]">
                    {formatInt(stopCounts.premium)} Prem · {formatInt(stopCounts.standar)} Std · {formatInt(stopCounts.sederhana)} Sed
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F4F6F9] border border-[#E2E8F0]">
                  <div className="text-[11px] text-[#475569]">17 Koridor Aktif</div>
                  <div className="text-base font-bold text-[#315B91] mt-0.5">
                    {formatInt(spti?.active_fleet_corridors?.total_active || 180)} unit
                  </div>
                  <div className="text-[10px] text-[#475569]">
                    {formatInt(spti?.active_fleet_corridors?.suroboyo_bus_active || 40)} SB · {formatInt(spti?.active_fleet_corridors?.wirawiri_active || 140)} WW
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                  6 Kecamatan Gap Tertinggi Surabaya
                </div>
                {topGapDistricts.map((d) => {
                  const tier = getSurabayaTierMeta(d.surabaya_priority_tier);
                  return (
                    <button
                      key={d.bps_region_code}
                      type="button"
                      onClick={() => selectDistrictCode(d.bps_region_code)}
                      className="w-full flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] hover:border-[#315B91] hover:bg-[#EFF6FF] text-left transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#172B46] truncate">
                          #{d.surabaya_priority_rank} {d.district}
                        </div>
                        <div className="text-[11px] text-[#475569] tabular-nums">
                          Pop {formatInt(d.population)} | 400m {formatDec(d.bus_400m_area_pct, 1)}%
                        </div>
                      </div>
                      <span
                        className="text-xs font-bold tabular-nums shrink-0"
                        style={{ color: tier.color }}
                      >
                        {d.surabaya_gap_index > 0 ? '+' : ''}
                        {formatDec(d.surabaya_gap_index, 2)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[11px] text-[#92400E] flex items-start gap-2">
                <Info size={14} weight="bold" className="shrink-0 mt-0.5" />
                <span>
                  10 Stasiun KAI dan 37 titik Trans Jatim ditampilkan sebagai konteks integrasi antarmoda di luar 765 titik pemberhentian Suroboyo Bus &amp; WiraWiri.
                </span>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
