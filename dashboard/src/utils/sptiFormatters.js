const INT_FMT = new Intl.NumberFormat('id-ID');

export function formatInt(value) {
  if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) {
    return 'N/A';
  }
  return INT_FMT.format(Math.round(Number(value)));
}

export function formatDec(value, decimals = 2) {
  if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) {
    return 'N/A';
  }
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number(value));
}

export function formatPct(value, decimals = 2, showSign = false) {
  if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) {
    return 'N/A';
  }
  const num = Number(value);
  const sign = showSign && num > 0 ? '+' : '';
  return `${sign}${formatDec(num, decimals)}%`;
}

export function formatIdrFull(value) {
  if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) {
    return 'N/A';
  }
  const num = Math.round(Number(value));
  const abs = Math.abs(num);
  const prefix = num < 0 ? '-Rp' : 'Rp';
  return `${prefix}${INT_FMT.format(abs)}`;
}

/**
 * Compact Indonesian Rupiah formatter:
 * >= 1T -> RpX,XX T
 * >= 1M (Miliar = 1e9) -> RpX,XX M
 * >= 1jt (Juta = 1e6) -> RpX,XX jt
 * >= 1rb (Ribu = 1e3) -> RpX,XX rb
 */
export function formatIdrCompact(value, decimals = 2) {
  if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) {
    return 'N/A';
  }
  const num = Number(value);
  const abs = Math.abs(num);
  const prefix = num < 0 ? '-Rp' : 'Rp';

  if (abs >= 1e12) {
    return `${prefix}${formatDec(abs / 1e12, decimals)} T`;
  }
  if (abs >= 1e9) {
    return `${prefix}${formatDec(abs / 1e9, decimals)} M`;
  }
  if (abs >= 1e6) {
    return `${prefix}${formatDec(abs / 1e6, decimals)} jt`;
  }
  if (abs >= 1e3) {
    return `${prefix}${formatDec(abs / 1e3, 1)} rb`;
  }
  return `${prefix}${INT_FMT.format(Math.round(abs))}`;
}

export function formatTimestampWib(isoString) {
  if (!isoString) return 'N/A';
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

export function formatYearMonthLabel(ym) {
  if (!ym || typeof ym !== 'string' || !ym.includes('-')) return ym || 'N/A';
  const [y, m] = ym.split('-');
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];
  const idx = Number(m) - 1;
  if (idx < 0 || idx > 11) return ym;
  return `${months[idx]} ${y}`;
}

export const DATA_STATUS_META = {
  ACTUAL: {
    label: 'ACTUAL',
    bgClass: 'bg-[#ECFDF5]',
    textClass: 'text-[#065F46]',
    borderClass: 'border-[#A7F3D0]',
    dotColor: '#15978C',
    description: 'Data primer resmi atau observasi langsung tanpa simulasi.',
  },
  DERIVED: {
    label: 'DERIVED',
    bgClass: 'bg-[#EFF6FF]',
    textClass: 'text-[#315B91]',
    borderClass: 'border-[#BFDBFE]',
    dotColor: '#315B91',
    description: 'Metrik turunan deterministik dari data aktual atau batas spasial resmi.',
  },
  ESTIMATED: {
    label: 'ESTIMATED',
    bgClass: 'bg-[#FFFBEB]',
    textClass: 'text-[#92400E]',
    borderClass: 'border-[#FDE68A]',
    dotColor: '#D09B4E',
    description: 'Simulasi berbasis asumsi terdokumentasi pada Estimation Registry.',
  },
  FORECAST: {
    label: 'FORECAST',
    bgClass: 'bg-[#F5F3FF]',
    textClass: 'text-[#5B21B6]',
    borderClass: 'border-[#DDD6FE]',
    dotColor: '#6D28D9',
    description: 'Proyeksi deret waktu 6 bulan ke depan dari data aktual historis.',
  },
  SYNTHETIC: {
    label: 'SYNTHETIC',
    bgClass: 'bg-[#FEF2F2]',
    textClass: 'text-[#991B1B]',
    borderClass: 'border-[#FECACA]',
    dotColor: '#C65353',
    description: 'Data sintetis untuk pengujian atau ilustrasi (tidak dipakai melatih model).',
  },
  UNAVAILABLE: {
    label: 'UNAVAILABLE',
    bgClass: 'bg-[#F1F5F9]',
    textClass: 'text-[#475569]',
    borderClass: 'border-[#CBD5E1]',
    dotColor: '#64748B',
    description: 'Data tidak tersedia atau dinonaktifkan pada mode filter saat ini.',
  },
};

export function getDataStatusMeta(status) {
  const key = String(status || 'UNAVAILABLE').toUpperCase();
  return DATA_STATUS_META[key] || DATA_STATUS_META.UNAVAILABLE;
}

export function getSurabayaTierMeta(tier) {
  if (tier === 'Prioritas Relatif Tinggi' || tier === 'Prioritas Tinggi') {
    return {
      label: tier,
      color: '#C65353',
      bgClass: 'bg-[#FEF2F2]',
      textClass: 'text-[#991B1B]',
      borderClass: 'border-[#FECACA]',
    };
  }
  if (tier === 'Prioritas Relatif Menengah' || tier === 'Prioritas Menengah') {
    return {
      label: tier,
      color: '#D09B4E',
      bgClass: 'bg-[#FFFBEB]',
      textClass: 'text-[#92400E]',
      borderClass: 'border-[#FDE68A]',
    };
  }
  return {
    label: tier || 'Prioritas Relatif Rendah',
    color: '#15978C',
    bgClass: 'bg-[#ECFDF5]',
    textClass: 'text-[#065F46]',
    borderClass: 'border-[#A7F3D0]',
  };
}

export function getSurabayaChoroplethColor(layerKey, value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '#E2E8F0';
  }
  const num = Number(value);

  if (layerKey === 'surabaya_gap_index') {
    if (num >= 15) return '#C65353';
    if (num >= 0) return '#DC7676';
    if (num >= -15) return '#D09B4E';
    if (num >= -30) return '#315B91';
    return '#15978C';
  }
  if (layerKey === 'surabaya_demand_index') {
    if (num >= 60) return '#172B46';
    if (num >= 45) return '#315B91';
    if (num >= 30) return '#5B84B5';
    if (num >= 15) return '#94B2D3';
    return '#D9E2EC';
  }
  if (layerKey === 'surabaya_supply_index' || layerKey === 'bus_400m_area_pct') {
    if (num >= 65) return '#0E6B63';
    if (num >= 45) return '#15978C';
    if (num >= 30) return '#4DB5AC';
    if (num >= 15) return '#D09B4E';
    return '#C65353';
  }
  if (layerKey === 'population_density') {
    if (num >= 20000) return '#172B46';
    if (num >= 12000) return '#315B91';
    if (num >= 7000) return '#6085B3';
    if (num >= 3500) return '#A3BCD8';
    return '#DCE5F0';
  }
  if (layerKey === 'est_infra_asset_value_idr') {
    if (num >= 600000000) return '#172B46';
    if (num >= 300000000) return '#315B91';
    if (num >= 100000000) return '#15978C';
    if (num > 0) return '#D09B4E';
    return '#E2E8F0';
  }
  return '#315B91';
}

export function downloadCsvRows(rows, headers, filename) {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const cols =
    Array.isArray(headers) && headers.length > 0
      ? headers
      : Object.keys(rows[0] || {});

  const escapeCell = (val) => {
    if (val === null || val === undefined) return '';
    const raw = typeof val === 'object' ? JSON.stringify(val) : String(val);
    if (raw.includes(',') || raw.includes('"') || raw.includes('\n')) {
      return `"${raw.replace(/"/g, '""')}"`;
    }
    return raw;
  };

  const lines = [
    cols.join(','),
    ...rows.map((row) => cols.map((col) => escapeCell(row[col])).join(',')),
  ];

  const blob = new Blob(['\uFEFF' + lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename || 'spti_export.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadJsonPayload(payload, filename) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename || 'spti_export.json');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
