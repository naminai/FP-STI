import { useCallback, useEffect, useRef, useState } from 'react';

const POLL_INTERVAL_MS = 45000;
const API_TIMEOUT_MS = 6000;
const EMPTY_ROUTES = { type: 'FeatureCollection', features: [] };

function normalizeRoutesGeoJson(routesJson) {
  if (routesJson && Array.isArray(routesJson.features)) {
    return routesJson;
  }
  return EMPTY_ROUTES;
}

function isValidPayload(dataJson, boundariesJson, stopsJson) {
  return Boolean(
    dataJson &&
      Array.isArray(dataJson.kecamatan) &&
      dataJson.kpis &&
      dataJson.metadata &&
      Array.isArray(boundariesJson?.features) &&
      Array.isArray(stopsJson?.features)
  );
}

async function fetchStaticBundle(signal) {
  const bust = `?v=${Date.now()}`;
  const [dataRes, boundariesRes, stopsRes, routesRes] = await Promise.all([
    fetch(`./data/dashboard_data.json${bust}`, { signal, cache: 'no-store' }),
    fetch(`./data/administrative_boundaries.geojson${bust}`, { signal, cache: 'no-store' }),
    fetch(`./data/transport_stops.geojson${bust}`, { signal, cache: 'no-store' }),
    fetch(`./data/transport_routes.geojson${bust}`, { signal, cache: 'no-store' }).catch(() => null),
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

  const [dataJson, boundariesJson, stopsJson, routesJson] = await Promise.all([
    dataRes.json(),
    boundariesRes.json(),
    stopsRes.json(),
    routesRes && routesRes.ok ? routesRes.json().catch(() => null) : Promise.resolve(null),
  ]);

  if (!isValidPayload(dataJson, boundariesJson, stopsJson)) {
    throw new Error('Struktur berkas JSON/GeoJSON lokal tidak lengkap.');
  }

  return {
    data: dataJson,
    boundaries: boundariesJson,
    stops: stopsJson,
    routes: normalizeRoutesGeoJson(routesJson),
    sync: {
      mode: 'static-bundle',
      commitSha: null,
      syncedAt: new Date().toISOString(),
    },
  };
}

async function fetchLiveFromGitHubApi(parentSignal) {
  const timeoutCtrl = new AbortController();
  const timer = setTimeout(() => timeoutCtrl.abort(), API_TIMEOUT_MS);
  const onParentAbort = () => timeoutCtrl.abort();
  if (parentSignal) {
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }

  try {
    const resp = await fetch('/api/transit-data', {
      signal: timeoutCtrl.signal,
      cache: 'no-store',
    });
    if (!resp.ok) return null;

    const ctype = resp.headers.get('content-type') || '';
    if (!ctype.includes('application/json')) return null;

    const payload = await resp.json();
    if (payload?.fallbackRequired) {
      return { fallbackOnly: true, sync: payload.sync || null, reason: payload.reason || null };
    }
    if (isValidPayload(payload?.data, payload?.boundaries, payload?.stops)) {
      return {
        data: payload.data,
        boundaries: payload.boundaries,
        stops: payload.stops,
        routes: normalizeRoutesGeoJson(payload.routes),
        sync: payload.sync || { mode: 'github-live' },
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    if (parentSignal) {
      parentSignal.removeEventListener('abort', onParentAbort);
    }
  }
}

export function useDashboardData() {
  const [state, setState] = useState({
    status: 'loading',
    isRefreshing: false,
    data: null,
    boundaries: null,
    stops: null,
    routes: EMPTY_ROUTES,
    sync: { mode: 'static-bundle', commitSha: null },
    error: null,
  });

  const [autoSync, setAutoSync] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const activeCommitShaRef = useRef(null);
  const hasLoadedOnceRef = useRef(false);

  const retry = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadAll() {
      setState((prev) => ({
        ...prev,
        status: hasLoadedOnceRef.current ? prev.status : 'loading',
        isRefreshing: hasLoadedOnceRef.current,
        error: null,
      }));

      try {
        const liveResult = await fetchLiveFromGitHubApi(controller.signal);

        if (liveResult && !liveResult.fallbackOnly) {
          hasLoadedOnceRef.current = true;
          activeCommitShaRef.current = liveResult.sync?.commitSha || null;
          setState({
            status: 'ready',
            isRefreshing: false,
            data: liveResult.data,
            boundaries: liveResult.boundaries,
            stops: liveResult.stops,
            routes: liveResult.routes,
            sync: liveResult.sync,
            error: null,
          });
          return;
        }

        const bundleResult = await fetchStaticBundle(controller.signal);
        hasLoadedOnceRef.current = true;
        setState({
          status: 'ready',
          isRefreshing: false,
          data: bundleResult.data,
          boundaries: bundleResult.boundaries,
          stops: bundleResult.stops,
          routes: bundleResult.routes,
          sync: {
            ...bundleResult.sync,
            links: liveResult?.sync?.links || undefined,
            reason: liveResult?.reason || null,
          },
          error: null,
        });
      } catch (err) {
        if (err.name === 'AbortError') return;
        setState((prev) => ({
          status: hasLoadedOnceRef.current ? prev.status : 'error',
          isRefreshing: false,
          data: prev.data,
          boundaries: prev.boundaries,
          stops: prev.stops,
          routes: prev.routes,
          sync: prev.sync,
          error: err.message || 'Terjadi kesalahan saat memuat dataset spasial dan statistik.',
        }));
      }
    }

    loadAll();
    return () => controller.abort();
  }, [reloadTick]);

  // Background check against /api/transit-data?meta=1 for automatic update when GitHub data changes
  useEffect(() => {
    if (!autoSync) return undefined;

    let cancelled = false;
    async function checkMetaUpdate() {
      try {
        const resp = await fetch('/api/transit-data?meta=1', { cache: 'no-store' });
        if (!resp.ok || cancelled) return;
        const ctype = resp.headers.get('content-type') || '';
        if (!ctype.includes('application/json')) return;
        const json = await resp.json();
        const remoteSha = json?.sync?.commitSha;
        if (!json?.fallbackRequired && remoteSha && remoteSha !== activeCommitShaRef.current) {
          setReloadTick((t) => t + 1);
        }
      } catch {
        // Silent background check failure keeps existing rendered data untouched
      }
    }

    const intervalId = setInterval(checkMetaUpdate, POLL_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkMetaUpdate();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [autoSync]);

  return {
    ...state,
    autoSync,
    setAutoSync,
    refreshNow: retry,
    retry,
  };
}
