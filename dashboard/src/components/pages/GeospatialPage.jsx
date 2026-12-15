import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Bus,
  Compass,
  Crosshair,
  MagnifyingGlass,
  MapPin,
  MapTrifold,
  Path,
  Stack,
  X,
} from '@phosphor-icons/react';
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
  Terminal: {
    color: '#172B46',
    fillColor: '#172B46',
    radius: 7,
    shortLabel: 'Terminal (Hub Utama)',
  },
  'Halte Standar Bershelter': {
    color: '#315B91',
    fillColor: '#315B91',
    radius: 4.8,
    shortLabel: 'Halte Standar Bershelter',
  },
  'Bus Stop Sederhana': {
    color: '#15978C',
    fillColor: '#15978C',
    radius: 3.6,
    shortLabel: 'Bus Stop Sederhana',
  },
};

const STOP_CLASS_OPTIONS = [
  { value: 'Semua', label: 'Semua Titik' },
  { value: 'Terminal', label: 'Terminal' },
  { value: 'Halte Standar Bershelter', label: 'Halte Standar Bershelter' },
  { value: 'Bus Stop Sederhana', label: 'Bus Stop Sederhana' },
];

function escapeHtml(val) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createTerminalDivIcon(isSelected = false) {
  const bg = isSelected ? '#C65353' : '#172B46';
  const ring = isSelected ? '0 0 0 3px rgba(198,83,83,0.28)' : '0 2px 6px rgba(15,23,42,0.35)';
  return L.divIcon({
    className: 'spti-terminal-hub-icon',
    html: `<div style="width:24px;height:24px;border-radius:9999px;background:${bg};border:2.5px solid #FFFFFF;box-shadow:${ring};display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-family:'Inter',sans-serif;font-size:11px;font-weight:800;line-height:1;">T</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -14],
    tooltipAnchor: [12, 0],
  });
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
  const [stopClassFilter, setStopClassFilter] = useState('Semua');
  const [showBufferOverlay, setShowBufferOverlay] = useState(false);
  const [bufferRadiusM, setBufferRadiusM] = useState(400);
  const [showProposedRoutes, setShowProposedRoutes] = useState(true);
  const [selectedTerminalId, setSelectedTerminalId] = useState(null);
  const [selectedRecRank, setSelectedRecRank] = useState(null);

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const polygonLayerRef = useRef(null);
  const bufferLayerRef = useRef(null);
  const routesLayerRef = useRef(null);
  const proposedRoutesLayerRef = useRef(null);
  const stopsLayerRef = useRef(null);
  const terminalsLayerRef = useRef(null);
  const canvasRendererRef = useRef(null);

  const terminalMarkersRef = useRef(new Map());
  const proposedPolylinesRef = useRef(new Map());
  const pendingTerminalOpenRef = useRef(null);
  const pendingRecOpenRef = useRef(null);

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
      if (st !== 'Suroboyo Bus' && st !== 'WiraWiri Suroboyo') return false;
      if (effectiveFilter !== 'Semua') {
        return st === effectiveFilter;
      }
      return true;
    });
  }, [allRoutes, filters.service, routeServiceFilter]);

  const terminalHubs = useMemo(() => {
    const features = Array.isArray(stopsAssets?.features) ? stopsAssets.features : [];
    return features
      .filter((f) => {
        const p = f.properties || {};
        if (p.stop_type && p.stop_type !== 'bus_stop_site') return false;
        return p.asset_class === 'Terminal';
      })
      .map((f) => {
        const p = f.properties || {};
        const coords = f.geometry?.coordinates || [];
        return {
          site_id: p.site_id || p.stop_name,
          stop_name: p.stop_name || 'Terminal',
          district: p.district || 'N/A',
          bps_region_code: p.bps_region_code || '',
          lat: Number(coords[1] ?? p.lat),
          lon: Number(coords[0] ?? p.lon),
          feature: f,
        };
      })
      .filter((t) => Number.isFinite(t.lat) && Number.isFinite(t.lon))
      .sort((a, b) => String(a.stop_name).localeCompare(String(b.stop_name), 'id'));
  }, [stopsAssets]);

  const routeRecommendations = useMemo(
    () =>
      Array.isArray(spti?.route_expansion_recommendations)
        ? spti.route_expansion_recommendations.slice(0, 5)
        : [],
    [spti]
  );

  const stopCounts = useMemo(() => {
    const counts = {
      terminal: 0,
      standar: 0,
      sederhana: 0,
    };
    const features = Array.isArray(stopsAssets?.features) ? stopsAssets.features : [];
    for (const f of features) {
      const p = f.properties || {};
      if (p.stop_type && p.stop_type !== 'bus_stop_site') continue;
      if (p.asset_class === 'Terminal') counts.terminal += 1;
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
        attribution: 'Tiles &copy; Esri | Kota Surabaya (31 Kecamatan)',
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
    proposedRoutesLayerRef.current = L.layerGroup().addTo(map);
    stopsLayerRef.current = L.layerGroup().addTo(map);
    terminalsLayerRef.current = L.layerGroup().addTo(map);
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
      proposedRoutesLayerRef.current = null;
      stopsLayerRef.current = null;
      terminalsLayerRef.current = null;
      canvasRendererRef.current = null;
      terminalMarkersRef.current.clear();
      proposedPolylinesRef.current.clear();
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
          return {
            color: p.color || (p.service_type === 'WiraWiri Suroboyo' ? '#15978C' : '#315B91'),
            weight: 3.2,
            opacity: 0.88,
          };
        },
        onEachFeature: (feature, rLayer) => {
          const p = feature.properties || {};
          const unitsText =
            p.active_units !== undefined && p.active_units !== null
              ? `${formatInt(p.active_units)} unit`
              : 'N/A';
          const descHtml = p.route_description
            ? `<p style="font-size:11.5px;color:#334155;line-height:1.45;margin:6px 0 8px 0;padding:6px 8px;border-radius:6px;background:#F8FAFC;border:1px solid #E2E8F0;">${escapeHtml(
                p.route_description
              )}</p>`
            : '';

          rLayer.bindPopup(
            `<div style="min-width:240px;max-width:300px;font-family:'Inter',sans-serif;">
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
              ${descHtml}
              <div style="font-size:12px;color:#475569;line-height:1.5;">
                <div>Panjang: <strong style="color:#0F172A;">${formatDec(p.length_km, 2)} km</strong></div>
                <div>Jam Operasional: <strong style="color:#0F172A;">${escapeHtml(p.operating_hours || 'N/A')}</strong></div>
                <div>Armada Aktif: <strong style="color:#0F172A;">${escapeHtml(unitsText)}</strong></div>
                <div>Kecamatan Dilalui: <strong style="color:#0F172A;">${escapeHtml(p.districts_crossed || 'N/A')}</strong></div>
              </div>
            </div>`
          );
        },
      }
    );

    layer.addTo(routesGroup);
  }, [showRoutes, visibleRoutes]);

  useEffect(() => {
    const proposedGroup = proposedRoutesLayerRef.current;
    if (!proposedGroup) return;

    proposedGroup.clearLayers();
    proposedPolylinesRef.current.clear();

    if (!showProposedRoutes || routeRecommendations.length === 0) return;

    for (const rec of routeRecommendations) {
      const coords = Array.isArray(rec.coordinates) ? rec.coordinates : [];
      if (coords.length < 2) continue;

      const isSelected = selectedRecRank === rec.rank;
      const baseColor = rec.recommended_service === 'Suroboyo Bus' ? '#172B46' : '#D09B4E';
      const strokeColor = isSelected ? '#C65353' : baseColor;

      const line = L.polyline(coords, {
        color: strokeColor,
        weight: isSelected ? 5 : 3.4,
        opacity: isSelected ? 0.98 : 0.85,
        dashArray: '8, 7',
        interactive: true,
      });

      line.bindTooltip(
        `<div style="font-family:'Inter',sans-serif;font-size:12px;">
          <strong>Usulan #${escapeHtml(rec.rank)}: ${escapeHtml(rec.district)}</strong><br/>
          <span style="color:#475569;">${escapeHtml(rec.od_label)}</span>
        </div>`,
        { sticky: true, direction: 'top' }
      );

      line.bindPopup(
        `<div style="min-width:240px;max-width:300px;font-family:'Inter',sans-serif;">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
            <span style="padding:2px 6px;border-radius:4px;font-size:10px;font-weight:700;color:#fff;background:#C65353;">USULAN #${escapeHtml(
              rec.rank
            )}</span>
            <span style="font-size:11px;color:#315B91;font-weight:600;">${escapeHtml(
              rec.recommended_service || ''
            )}</span>
          </div>
          <div style="font-size:13px;font-weight:700;color:#172B46;margin-bottom:4px;">${escapeHtml(
            rec.od_label || ''
          )}</div>
          <div style="font-size:11.5px;color:#334155;line-height:1.45;margin-bottom:6px;">
            ${escapeHtml(rec.rationale || '')}
          </div>
          <div style="font-size:12px;color:#475569;line-height:1.5;border-top:1px solid #E2E8F0;padding-top:4px;">
            <div>Kecamatan Target: <strong style="color:#0F172A;">${escapeHtml(rec.district)}</strong></div>
            <div>Gap Index / Demand: <strong style="color:#C65353;">+${formatDec(
              rec.surabaya_gap_index,
              2
            )}</strong> / ${formatDec(rec.surabaya_demand_index, 2)}</div>
            <div>Estimasi Jarak Koridor: <strong style="color:#0F172A;">${formatDec(
              rec.distance_km,
              2
            )} km</strong></div>
          </div>
        </div>`
      );

      line.on('click', () => {
        setSelectedRecRank(rec.rank);
      });

      line.addTo(proposedGroup);
      proposedPolylinesRef.current.set(rec.rank, line);
    }

    if (pendingRecOpenRef.current !== null) {
      const targetLine = proposedPolylinesRef.current.get(pendingRecOpenRef.current);
      if (targetLine) {
        targetLine.openPopup();
        pendingRecOpenRef.current = null;
      }
    }
  }, [showProposedRoutes, routeRecommendations, selectedRecRank]);

  useEffect(() => {
    const bufferGroup = bufferLayerRef.current;
    const renderer = canvasRendererRef.current;
    if (!bufferGroup || !renderer || !stopsAssets?.features) return;

    bufferGroup.clearLayers();
    if (!showBufferOverlay) return;

    for (const f of stopsAssets.features) {
      const p = f.properties || {};
      if (p.stop_type && p.stop_type !== 'bus_stop_site') continue;
      if (stopClassFilter !== 'Semua' && p.asset_class !== stopClassFilter) continue;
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
  }, [stopsAssets, showBufferOverlay, bufferRadiusM, filteredCodeSet, stopClassFilter]);

  useEffect(() => {
    const stopsGroup = stopsLayerRef.current;
    const terminalsGroup = terminalsLayerRef.current;
    const renderer = canvasRendererRef.current;
    if (!stopsGroup || !terminalsGroup || !renderer || !stopsAssets?.features) return;

    stopsGroup.clearLayers();
    terminalsGroup.clearLayers();
    terminalMarkersRef.current.clear();

    if (!showBusAssets) return;

    for (const f of stopsAssets.features) {
      const p = f.properties || {};
      if (p.stop_type && p.stop_type !== 'bus_stop_site') continue;
      if (stopClassFilter !== 'Semua' && p.asset_class !== stopClassFilter) continue;
      if (filteredCodeSet.size > 0 && p.bps_region_code && !filteredCodeSet.has(p.bps_region_code)) {
        continue;
      }

      const coords = f.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;

      const [lon, lat] = coords;

      if (p.asset_class === 'Terminal') {
        const termId = p.site_id || p.stop_name;
        const isSelected = selectedTerminalId === termId;
        const marker = L.marker([lat, lon], {
          icon: createTerminalDivIcon(isSelected),
          interactive: true,
          zIndexOffset: isSelected ? 800 : 600,
        });

        marker.bindTooltip(
          `<div style="font-family:'Inter',sans-serif;font-size:12px;">
            <strong>${escapeHtml(p.stop_name || 'Terminal')}</strong><br/>
            <span style="color:#475569;">Terminal Hub · Kec. ${escapeHtml(p.district || 'N/A')}</span>
          </div>`,
          { direction: 'top', offset: [0, -10] }
        );

        marker.bindPopup(
          `<div style="min-width:210px;font-family:'Inter',sans-serif;">
            <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#172B46;margin-bottom:2px;">
              TERMINAL (HUB UTAMA)
            </div>
            <div style="font-size:13px;font-weight:700;color:#172B46;margin-bottom:6px;">
              ${escapeHtml(p.stop_name || 'Terminal')}
            </div>
            <div style="font-size:12px;color:#0F172A;line-height:1.5;">
              <div><span style="color:#475569;">Klasifikasi:</span> <strong>Terminal</strong></div>
              <div><span style="color:#475569;">Kecamatan:</span> <strong>${escapeHtml(p.district || 'N/A')}</strong></div>
            </div>
          </div>`
        );

        marker.on('click', () => {
          setSelectedTerminalId(termId);
        });

        marker.addTo(terminalsGroup);
        terminalMarkersRef.current.set(termId, marker);
      } else {
        const style = ASSET_STOP_STYLE[p.asset_class] || ASSET_STOP_STYLE['Bus Stop Sederhana'];
        L.circleMarker([lat, lon], {
          renderer,
          radius: style.radius,
          color: style.color,
          fillColor: style.fillColor,
          weight: 1.1,
          fillOpacity: 0.85,
          interactive: false,
        }).addTo(stopsGroup);
      }
    }

    if (pendingTerminalOpenRef.current) {
      const targetMarker = terminalMarkersRef.current.get(pendingTerminalOpenRef.current);
      if (targetMarker) {
        targetMarker.openPopup();
        pendingTerminalOpenRef.current = null;
      }
    }
  }, [
    stopsAssets,
    showBusAssets,
    stopClassFilter,
    filteredCodeSet,
    selectedTerminalId,
  ]);

  const handleSelectTerminal = (terminal) => {
    const map = mapInstanceRef.current;
    setSelectedTerminalId(terminal.site_id);
    if (!showBusAssets) setShowBusAssets(true);
    if (stopClassFilter !== 'Semua' && stopClassFilter !== 'Terminal') {
      setStopClassFilter('Semua');
    }
    if (districtSearch.trim()) {
      setDistrictSearch('');
    }
    pendingTerminalOpenRef.current = terminal.site_id;
    if (map) {
      map.setView([terminal.lat, terminal.lon], 15, { animate: true });
      const existingMarker = terminalMarkersRef.current.get(terminal.site_id);
      if (existingMarker) {
        existingMarker.openPopup();
      }
    }
  };

  const handleSelectRecommendation = (rec) => {
    const map = mapInstanceRef.current;
    setSelectedRecRank(rec.rank);
    if (!showProposedRoutes) setShowProposedRoutes(true);
    pendingRecOpenRef.current = rec.rank;
    if (map && Array.isArray(rec.coordinates) && rec.coordinates.length >= 2) {
      const bounds = L.latLngBounds(rec.coordinates);
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [55, 55], maxZoom: 14 });
      }
      const existingLine = proposedPolylinesRef.current.get(rec.rank);
      if (existingLine) {
        existingLine.openPopup();
      }
    }
  };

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
            Kota Surabaya (31 Kecamatan)
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 spti-card overflow-hidden">
          <div className="p-3 sm:p-4 border-b border-[#E2E8F0] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapTrifold size={18} weight="bold" className="text-[#315B91]" />
                <h2 className="text-sm font-bold text-[#172B46]">
                  Peta Spasial, 18 Trayek &amp; Titik Pemberhentian Surabaya
                </h2>
              </div>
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
                  Titik Pemberhentian ({formatInt(stopCounts.terminal + stopCounts.standar + stopCounts.sederhana)})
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
                <span>Trayek Surabaya ({formatInt(visibleRoutes.length)})</span>
              </button>

              <button
                type="button"
                onClick={() => setShowProposedRoutes((v) => !v)}
                aria-pressed={showProposedRoutes}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                  showProposedRoutes
                    ? 'bg-[#FFFBEB] text-[#92400E] border-[#D09B4E]'
                    : 'bg-white text-[#475569] border-[#E2E8F0]'
                }`}
              >
                <Path size={14} weight="bold" />
                <span>Usulan Trayek Baru ({formatInt(routeRecommendations.length)})</span>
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
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#475569] font-medium">Rute:</span>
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

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[#475569] font-medium">Titik:</span>
                  {STOP_CLASS_OPTIONS.map((opt) => {
                    const active = stopClassFilter === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setStopClassFilter(opt.value)}
                        className={`px-2 py-1 rounded-md border text-[11px] font-semibold ${
                          active
                            ? 'bg-[#315B91] text-white border-[#315B91]'
                            : 'bg-[#F4F6F9] text-[#475569] border-[#E2E8F0]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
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
                Titik Pemberhentian: {formatInt(stopCounts.terminal)} Terminal ·{' '}
                {formatInt(stopCounts.standar)} Halte Standar Bershelter ·{' '}
                {formatInt(stopCounts.sederhana)} Bus Stop Sederhana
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
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1.5 border-t border-[#E2E8F0]">
              {Object.entries(ASSET_STOP_STYLE).map(([clsName, st]) => (
                <div key={clsName} className="inline-flex items-center gap-1.5 text-[11px] text-[#475569]">
                  {clsName === 'Terminal' ? (
                    <span className="w-4 h-4 rounded-full bg-[#172B46] text-white text-[9px] font-extrabold inline-flex items-center justify-center shrink-0">
                      T
                    </span>
                  ) : (
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: st.fillColor }}
                      aria-hidden="true"
                    />
                  )}
                  <span>{st.shortLabel}</span>
                </div>
              ))}
              <div className="inline-flex items-center gap-1.5 text-[11px] text-[#475569]">
                <span className="w-5 border-t-2 border-dashed border-[#D09B4E] shrink-0" aria-hidden="true" />
                <span>Rekomendasi Trayek Baru (O-D)</span>
              </div>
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
                    <dt className="text-[#475569]">Terminal</dt>
                    <dd className="text-right font-semibold">{formatInt(selectedDistrict.terminal_count)}</dd>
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
                    {formatInt(spti?.stop_points_summary?.total_physical_sites ?? 765)} lokasi
                  </div>
                  <div className="text-[10px] text-[#475569]">
                    {formatInt(stopCounts.terminal)} Terminal · {formatInt(stopCounts.standar)} Halte Standar · {formatInt(stopCounts.sederhana)} Sederhana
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
            </div>
          )}
        </aside>
      </div>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 spti-card p-4 sm:p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#172B46] flex items-center gap-2">
                <MapPin size={17} weight="bold" className="text-[#315B91]" />
                <span>Daftar Terminal (Hub) Utama ({formatInt(terminalHubs.length)})</span>
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Klik terminal untuk memfokuskan peta dan membuka informasi hub. Titik halte standar dan bus stop sederhana bersifat visual saja.
              </p>
            </div>
          </div>

          <div className="max-h-[340px] overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
            {terminalHubs.map((term) => {
              const isSelected = selectedTerminalId === term.site_id;
              return (
                <button
                  key={term.site_id}
                  type="button"
                  onClick={() => handleSelectTerminal(term)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left transition-colors ${
                    isSelected
                      ? 'bg-[#EFF6FF] border-[#315B91] text-[#172B46]'
                      : 'bg-[#F4F6F9] border-[#E2E8F0] hover:border-[#315B91] hover:bg-[#EFF6FF]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-full text-[11px] font-extrabold inline-flex items-center justify-center shrink-0 text-white ${
                        isSelected ? 'bg-[#C65353]' : 'bg-[#172B46]'
                      }`}
                    >
                      T
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#172B46] truncate">
                        {term.stop_name}
                      </div>
                      <div className="text-[11px] text-[#475569] truncate">
                        Kec. {term.district}
                      </div>
                    </div>
                  </div>
                  <Crosshair size={14} weight="bold" className="text-[#315B91] shrink-0" />
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 spti-card p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#172B46] flex items-center gap-2">
                <Path size={17} weight="bold" className="text-[#C65353]" />
                <span>Rekomendasi Trayek Baru (Dari Mana ke Mana)</span>
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Top 5 koridor usulan penghubung antar Terminal Hub menuju kecamatan gap tertinggi. Klik item untuk menyorot jalur putus-putus pada peta.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowProposedRoutes((v) => !v)}
              aria-pressed={showProposedRoutes}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                showProposedRoutes
                  ? 'bg-[#FFFBEB] text-[#92400E] border-[#D09B4E]'
                  : 'bg-white text-[#475569] border-[#E2E8F0]'
              }`}
            >
              {showProposedRoutes ? 'Sembunyikan Garis Usulan' : 'Tampilkan Garis Usulan'}
            </button>
          </div>

          <div className="space-y-2">
            {routeRecommendations.map((rec) => {
              const isSelected = selectedRecRank === rec.rank;
              const isSb = rec.recommended_service === 'Suroboyo Bus';
              return (
                <button
                  key={rec.rank}
                  type="button"
                  onClick={() => handleSelectRecommendation(rec)}
                  className={`w-full p-3 rounded-lg border text-left transition-colors ${
                    isSelected
                      ? 'bg-[#FEF2F2] border-[#C65353]'
                      : 'bg-[#F4F6F9] border-[#E2E8F0] hover:border-[#315B91] hover:bg-[#EFF6FF]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold text-white ${
                          isSelected ? 'bg-[#C65353]' : 'bg-[#172B46]'
                        }`}
                      >
                        #{rec.rank}
                      </span>
                      <span className="text-xs font-bold text-[#172B46]">
                        {rec.od_label}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          isSb
                            ? 'bg-[#EFF6FF] text-[#315B91] border-[#BFDBFE]'
                            : 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                        }`}
                      >
                        {rec.recommended_service}
                      </span>
                      <span className="text-[11px] font-semibold text-[#475569] tabular-nums">
                        {formatDec(rec.distance_km, 2)} km
                      </span>
                    </div>
                  </div>
                  <p className="text-[11.5px] text-[#475569] leading-relaxed">
                    {rec.rationale}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-[#475569] tabular-nums">
                    <span>
                      Target: <strong className="text-[#172B46]">Kec. {rec.district}</strong>
                    </span>
                    <span>
                      Gap Index: <strong className="text-[#C65353]">+{formatDec(rec.surabaya_gap_index, 2)}</strong>
                    </span>
                    <span>
                      Demand: <strong className="text-[#172B46]">{formatDec(rec.surabaya_demand_index, 2)}</strong>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
