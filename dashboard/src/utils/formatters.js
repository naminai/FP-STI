const INT_FORMATTER = new Intl.NumberFormat('id-ID');

export function formatInt(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return 'Tidak tersedia';
  }
  return INT_FORMATTER.format(Math.round(Number(value)));
}

export function formatDec(value, decimals = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return 'Tidak tersedia';
  }
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number(value));
}

export function formatTimestampWib(isoString) {
  if (!isoString) return 'Tidak tersedia';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return String(isoString);
  const formatted = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);
  return `${formatted} WIB`;
}

export function getTierMeta(tier) {
  if (tier === 'Prioritas Tinggi') {
    return {
      color: '#B91C1C',
      bgClass: 'bg-[#FEF2F2]',
      textClass: 'text-[#B91C1C]',
      borderClass: 'border-[#FECACA]',
      shortLabel: 'Tinggi',
    };
  }
  if (tier === 'Prioritas Menengah') {
    return {
      color: '#B45309',
      bgClass: 'bg-[#FFFBEB]',
      textClass: 'text-[#B45309]',
      borderClass: 'border-[#FDE68A]',
      shortLabel: 'Menengah',
    };
  }
  return {
    color: '#047857',
    bgClass: 'bg-[#ECFDF5]',
    textClass: 'text-[#047857]',
    borderClass: 'border-[#A7F3D0]',
    shortLabel: 'Terlayani',
  };
}

export function getChoroplethColor(layerKey, value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '#E5E2DC';
  }
  const num = Number(value);

  if (layerKey === 'service_gap_index') {
    if (num >= 10) return '#991B1B';
    if (num >= 0) return '#DC2626';
    if (num >= -10) return '#D97706';
    if (num >= -25) return '#0D9488';
    return '#047857';
  }

  if (layerKey === 'potential_demand_index') {
    if (num >= 50) return '#7F1D1D';
    if (num >= 35) return '#B91C1C';
    if (num >= 20) return '#D97706';
    if (num >= 10) return '#65A30D';
    return '#D6D3CD';
  }

  if (layerKey === 'transport_supply_index') {
    if (num >= 60) return '#065F46';
    if (num >= 45) return '#0F766E';
    if (num >= 30) return '#14B8A6';
    if (num >= 15) return '#D97706';
    return '#B91C1C';
  }

  return '#0F766E';
}

export function getStopStyle(stopType) {
  if (stopType === 'railway_station') {
    return {
      label: 'Stasiun Kereta Api',
      color: '#111827',
      fillColor: '#111827',
      radius: 6,
    };
  }
  if (stopType === 'trans_jatim') {
    return {
      label: 'Halte Trans Jatim',
      color: '#B45309',
      fillColor: '#F59E0B',
      radius: 5.5,
    };
  }
  return {
    label: 'Halte / Titik Bus OSM',
    color: '#0F766E',
    fillColor: '#14B8A6',
    radius: 3.8,
  };
}

export function downloadKecamatanCsv(rows, filename) {
  if (!rows || rows.length === 0) return;

  const headers = [
    'priority_rank',
    'bps_region_code',
    'adm3_pcode',
    'regency_city',
    'district',
    'reference_year',
    'population',
    'area_km2',
    'population_density',
    'school_count',
    'healthcare_facility_count',
    'market_count',
    'bus_stop_count',
    'trans_jatim_stop_count',
    'railway_station_count',
    'total_transit_nodes',
    'nearest_bus_stop_km',
    'nearest_station_km',
    'stops_per_km2',
    'stops_per_10k_pop',
    'poi_density_per_km2',
    'potential_demand_index',
    'transport_supply_index',
    'service_gap_index',
    'priority_tier',
    'actual_ridership_kecamatan',
  ];

  const escapeCell = (val) => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ];

  const blob = new Blob(['\uFEFF' + lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename || 'kecamatan_surabaya_metro.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
