const LEGACY_FILES = {
  dashboard_data: 'data/processed/dashboard_data.json',
  boundaries: 'data/processed/administrative_boundaries.geojson',
  stops: 'data/processed/transport_stops.geojson',
  routes: 'data/processed/transport_routes.geojson',
};

const SPTI_FILES = {
  spti_data: 'data/processed/spti_dashboard_data.json',
  boundaries: 'data/processed/surabaya_boundaries.geojson',
  stops_assets: 'data/processed/surabaya_stops_assets.geojson',
  routes: 'data/processed/surabaya_routes.geojson',
};

const INTEGRATION_LINKS = {
  repo: 'https://github.com/naminai/FP-STI',
  project: 'https://github.com/users/naminai/projects/4',
  colab: 'https://colab.research.google.com/github/naminai/FP-STI/blob/main/notebooks/FP_STI_CRISP_DM.ipynb',
  dashboard: 'https://dashboard-sti.vercel.app',
  dashboardBackup: 'https://fp-sti.vercel.app',
};

function buildHeaders(token) {
  const headers = {
    'User-Agent': 'FP-STI-Vercel-Sync/1.0',
    Accept: 'application/vnd.github+json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchLatestDataCommit(owner, repo, branch, token) {
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    repo
  )}/commits?path=data/processed&sha=${encodeURIComponent(branch)}&per_page=1`;
  const resp = await fetch(url, { headers: buildHeaders(token) });
  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    const err = new Error(`GitHub commits API HTTP ${resp.status}`);
    err.status = resp.status;
    err.detail = body.slice(0, 200);
    throw err;
  }
  const commits = await resp.json();
  const latest = Array.isArray(commits) && commits.length > 0 ? commits[0] : null;
  return {
    commitSha: latest?.sha ? String(latest.sha).slice(0, 7) : null,
    fullSha: latest?.sha || null,
    commitDate: latest?.commit?.committer?.date || latest?.commit?.author?.date || null,
    commitMessage: latest?.commit?.message ? String(latest.commit.message).split('\n')[0] : null,
  };
}

async function fetchRepoJsonFile(owner, repo, ref, filePath, token) {
  const encodedPath = filePath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    repo
  )}/contents/${encodedPath}?ref=${encodeURIComponent(ref)}`;
  const resp = await fetch(url, {
    headers: {
      ...buildHeaders(token),
      Accept: 'application/vnd.github.raw+json',
    },
  });
  if (!resp.ok) {
    const err = new Error(`GitHub contents API HTTP ${resp.status} for ${filePath}`);
    err.status = resp.status;
    throw err;
  }
  return resp.json();
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const owner = process.env.GITHUB_OWNER || 'naminai';
  const repo = process.env.GITHUB_REPO || 'FP-STI';
  const branch =
    process.env.VERCEL_GIT_COMMIT_REF || process.env.GITHUB_BRANCH || 'main';
  const token = process.env.GITHUB_TOKEN || '';
  const metaOnly = req.query?.meta === '1' || req.query?.meta === 'true';
  const isSpti = String(req.query?.mode || '').toLowerCase() === 'spti';

  try {
    const commitMeta = await fetchLatestDataCommit(owner, repo, branch, token);
    const ref = commitMeta.fullSha || branch;

    if (metaOnly) {
      res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=30');
      return res.status(200).json({
        fallbackRequired: false,
        datasetMode: isSpti ? 'spti' : 'legacy',
        sync: {
          mode: 'github-live',
          datasetMode: isSpti ? 'spti' : 'legacy',
          owner,
          repo,
          branch,
          ...commitMeta,
          links: INTEGRATION_LINKS,
          checkedAt: new Date().toISOString(),
        },
      });
    }

    if (isSpti) {
      const [spti, boundaries, stopsAssets, routes] = await Promise.all([
        fetchRepoJsonFile(owner, repo, ref, SPTI_FILES.spti_data, token),
        fetchRepoJsonFile(owner, repo, ref, SPTI_FILES.boundaries, token),
        fetchRepoJsonFile(owner, repo, ref, SPTI_FILES.stops_assets, token),
        fetchRepoJsonFile(owner, repo, ref, SPTI_FILES.routes, token).catch(() => null),
      ]);

      res.setHeader('Cache-Control', 'public, s-maxage=20, stale-while-revalidate=60');
      return res.status(200).json({
        fallbackRequired: false,
        datasetMode: 'spti',
        spti,
        boundaries,
        stopsAssets,
        routes,
        sync: {
          mode: 'github-live',
          datasetMode: 'spti',
          owner,
          repo,
          branch,
          ...commitMeta,
          links: INTEGRATION_LINKS,
          syncedAt: new Date().toISOString(),
        },
      });
    }

    const [data, boundaries, stops, routes] = await Promise.all([
      fetchRepoJsonFile(owner, repo, ref, LEGACY_FILES.dashboard_data, token),
      fetchRepoJsonFile(owner, repo, ref, LEGACY_FILES.boundaries, token),
      fetchRepoJsonFile(owner, repo, ref, LEGACY_FILES.stops, token),
      fetchRepoJsonFile(owner, repo, ref, LEGACY_FILES.routes, token).catch(() => null),
    ]);

    res.setHeader('Cache-Control', 'public, s-maxage=20, stale-while-revalidate=60');
    return res.status(200).json({
      fallbackRequired: false,
      data,
      boundaries,
      stops,
      routes,
      sync: {
        mode: 'github-live',
        owner,
        repo,
        branch,
        ...commitMeta,
        links: INTEGRATION_LINKS,
        syncedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    // Client falls back to bundled ./data/*.json when GitHub API is unreachable or rate-limited
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      fallbackRequired: true,
      datasetMode: isSpti ? 'spti' : 'legacy',
      reason: err?.message || 'GitHub live sync unavailable',
      sync: {
        mode: 'static-bundle',
        datasetMode: isSpti ? 'spti' : 'legacy',
        owner,
        repo,
        branch,
        links: INTEGRATION_LINKS,
        checkedAt: new Date().toISOString(),
      },
    });
  }
}
