import { useCallback, useEffect, useState } from 'react';

export function useDashboardData() {
  const [state, setState] = useState({
    status: 'loading',
    data: null,
    boundaries: null,
    stops: null,
    error: null,
  });

  const [reloadTick, setReloadTick] = useState(0);

  const retry = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadAll() {
      setState((prev) => ({
        ...prev,
        status: 'loading',
        error: null,
      }));

      try {
        const [dataRes, boundariesRes, stopsRes] = await Promise.all([
          fetch('./data/dashboard_data.json', { signal: controller.signal }),
          fetch('./data/administrative_boundaries.geojson', { signal: controller.signal }),
          fetch('./data/transport_stops.geojson', { signal: controller.signal }),
        ]);

        if (!dataRes.ok) {
          throw new Error(`Gagal memuat dashboard_data.json (HTTP ${dataRes.status})`);
        }
        if (!boundariesRes.ok) {
          throw new Error(`Gagal memuat administrative_boundaries.geojson (HTTP ${boundariesRes.status})`);
        }
        if (!stopsRes.ok) {
          throw new Error(`Gagal memuat transport_stops.geojson (HTTP ${stopsRes.status})`);
        }

        const [dataJson, boundariesJson, stopsJson] = await Promise.all([
          dataRes.json(),
          boundariesRes.json(),
          stopsRes.json(),
        ]);

        if (
          !dataJson ||
          !Array.isArray(dataJson.kecamatan) ||
          !dataJson.kpis ||
          !dataJson.metadata ||
          !Array.isArray(boundariesJson?.features) ||
          !Array.isArray(stopsJson?.features)
        ) {
          throw new Error('Struktur berkas JSON/GeoJSON tidak lengkap.');
        }

        setState({
          status: 'ready',
          data: dataJson,
          boundaries: boundariesJson,
          stops: stopsJson,
          error: null,
        });
      } catch (err) {
        if (err.name === 'AbortError') return;
        setState({
          status: 'error',
          data: null,
          boundaries: null,
          stops: null,
          error: err.message || 'Terjadi kesalahan saat memuat dataset spasial dan statistik.',
        });
      }
    }

    loadAll();
    return () => controller.abort();
  }, [reloadTick]);

  return {
    ...state,
    retry,
  };
}
