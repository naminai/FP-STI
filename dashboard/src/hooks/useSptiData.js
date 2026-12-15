import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_INTEGRATION_LINKS, resolveIntegrationLinks } from '../utils/integrationLinks.js';

const POLL_INTERVAL_MS = 60000;
const API_TIMEOUT_MS = 6000;
const EMPTY_GEOJSON = { type: 'FeatureCollection', features: [] };

function normalizeGeoJson(geoJson) {
  if (geoJson && Array.isArray(geoJson.features)) {
    return geoJson;
  }
  return EMPTY_GEOJSON;
}

function isValidSptiPayload(sptiJson, boundariesJson, stopsAssetsJson) {
  return Boolean(
    sptiJson &&
      typeof sptiJson === 'object' &&
      (sptiJson.metadata || sptiJson.fleet_baseline || sptiJson.operational_monthly) &&
      Array.isArray(boundariesJson?.features) &&
      Array.isArray(stopsAssetsJson?.features)
  );
}

async function fetchStaticSptiBundle(signal) {
  const bust = `?v=${Date.now()}`;
  const [sptiRes, boundariesRes, stopsRes, routesRes] = await Promise.all([
    fetch(`./data/spti_dashboard_data.json${bust}`, { signal, cache: 'no-store' }),
    fetch(`./data/surabaya_boundaries.geojson${bust}`, { signal, cache: 'no-store' }),
    fetch(`./data/surabaya_stops_assets.geojson${bust}`, { signal, cache: 'no-store' }),
    fetch(`./data/surabaya_routes.geojson${bust}`, { signal, cache: 'no-store' }).catch(() => null),
  ]);

  if (!sptiRes.ok) {
    throw new Error(`Gagal memuat spti_dashboard_data.json (HTTP ${sptiRes.status})`);
  }
  if (!boundariesRes.ok) {
    throw new Error(`Gagal memuat surabaya_boundaries.geojson (HTTP ${boundariesRes.status})`);
  }
  if (!stopsRes.ok) {
    throw new Error(`Gagal memuat surabaya_stops_assets.geojson (HTTP ${stopsRes.status})`);
  }

  const [sptiJson, boundariesJson, stopsJson, routesJson] = await Promise.all([
    sptiRes.json(),
    boundariesRes.json(),
    stopsRes.json(),
    routesRes && routesRes.ok ? routesRes.json().catch(() => null) : Promise.resolve(null),
  ]);

  if (!isValidSptiPayload(sptiJson, boundariesJson, stopsJson)) {
    throw new Error('Struktur berkas JSON/GeoJSON SPTI lokal tidak lengkap.');
  }

  return {
    spti: sptiJson,
    boundaries: boundariesJson,
    stopsAssets: stopsJson,
    routes: normalizeGeoJson(routesJson),
    sync: {
      mode: 'static-bundle',
      datasetMode: 'spti',
      commitSha: null,
      links: DEFAULT_INTEGRATION_LINKS,
      syncedAt: new Date().toISOString(),
    },
  };
}

async function fetchLiveSptiFromApi(parentSignal) {
  const timeoutCtrl = new AbortController();
  const timer = setTimeout(() => timeoutCtrl.abort(), API_TIMEOUT_MS);
  const onParentAbort = () => timeoutCtrl.abort();
  if (parentSignal) {
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }

  try {
    const resp = await fetch('/api/transit-data?mode=spti', {
      signal: timeoutCtrl.signal,
      cache: 'no-store',
    });
    if (!resp.ok) return null;

    const ctype = resp.headers.get('content-type') || '';
    if (!ctype.includes('application/json')) return null;

    const payload = await resp.json();
    if (payload?.fallbackRequired) {
      return {
        fallbackOnly: true,
        sync: payload.sync || null,
        reason: payload.reason || null,
      };
    }

    if (isValidSptiPayload(payload?.spti, payload?.boundaries, payload?.stopsAssets)) {
      return {
        spti: payload.spti,
        boundaries: payload.boundaries,
        stopsAssets: payload.stopsAssets,
        routes: normalizeGeoJson(payload.routes),
        sync: payload.sync || { mode: 'github-live', datasetMode: 'spti' },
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

export function useSptiData() {
  const [state, setState] = useState({
    status: 'loading',
    isRefreshing: false,
    spti: null,
    boundaries: null,
    stopsAssets: null,
    routes: EMPTY_GEOJSON,
    sync: {
      mode: 'static-bundle',
      datasetMode: 'spti',
      commitSha: null,
      links: DEFAULT_INTEGRATION_LINKS,
    },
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
        const liveResult = await fetchLiveSptiFromApi(controller.signal);

        if (liveResult && !liveResult.fallbackOnly) {
          hasLoadedOnceRef.current = true;
          activeCommitShaRef.current = liveResult.sync?.commitSha || null;
          setState({
            status: 'ready',
            isRefreshing: false,
            spti: liveResult.spti,
            boundaries: liveResult.boundaries,
            stopsAssets: liveResult.stopsAssets,
            routes: liveResult.routes,
            sync: liveResult.sync,
            error: null,
          });
          return;
        }

        const bundleResult = await fetchStaticSptiBundle(controller.signal);
        hasLoadedOnceRef.current = true;
        setState({
          status: 'ready',
          isRefreshing: false,
          spti: bundleResult.spti,
          boundaries: bundleResult.boundaries,
          stopsAssets: bundleResult.stopsAssets,
          routes: bundleResult.routes,
          sync: {
            ...bundleResult.sync,
            links: resolveIntegrationLinks(liveResult?.sync),
            reason: liveResult?.reason || null,
          },
          error: null,
        });
      } catch (err) {
        if (err.name === 'AbortError') return;
        setState((prev) => ({
          status: hasLoadedOnceRef.current ? prev.status : 'error',
          isRefreshing: false,
          spti: prev.spti,
          boundaries: prev.boundaries,
          stopsAssets: prev.stopsAssets,
          routes: prev.routes,
          sync: prev.sync,
          error: err.message || 'Gagal memuat dataset Surabaya Public Transport Intelligence.',
        }));
      }
    }

    loadAll();
    return () => controller.abort();
  }, [reloadTick]);

  useEffect(() => {
    if (!autoSync) return undefined;

    let cancelled = false;
    async function checkMetaUpdate() {
      try {
        const resp = await fetch('/api/transit-data?mode=spti&meta=1', { cache: 'no-store' });
        if (!resp.ok || cancelled) return;
        const ctype = resp.headers.get('content-type') || '';
        if (!ctype.includes('application/json')) return;
        const json = await resp.json();
        const remoteSha = json?.sync?.commitSha;
        if (!json?.fallbackRequired && remoteSha && remoteSha !== activeCommitShaRef.current) {
          setReloadTick((t) => t + 1);
        }
      } catch {
        // Silent background check keeps rendered data intact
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
