export const DEFAULT_INTEGRATION_LINKS = {
  repo: 'https://github.com/naminai/FP-STI',
  project: 'https://github.com/users/naminai/projects/4',
  colab:
    'https://colab.research.google.com/github/naminai/FP-STI/blob/main/notebooks/FP_STI_CRISP_DM.ipynb',
  dashboard: 'https://dashboard-sti.vercel.app',
  dashboardBackup: 'https://fp-sti.vercel.app',
};

export function resolveIntegrationLinks(sync) {
  const remote = sync?.links || {};
  return {
    repo: remote.repo || DEFAULT_INTEGRATION_LINKS.repo,
    project: remote.project || DEFAULT_INTEGRATION_LINKS.project,
    colab: remote.colab || DEFAULT_INTEGRATION_LINKS.colab,
    dashboard: remote.dashboard || DEFAULT_INTEGRATION_LINKS.dashboard,
    dashboardBackup: remote.dashboardBackup || DEFAULT_INTEGRATION_LINKS.dashboardBackup,
  };
}

export function getCommitUrl(sync) {
  const links = resolveIntegrationLinks(sync);
  if (sync?.fullSha) {
    return `${links.repo}/commit/${sync.fullSha}`;
  }
  return links.repo;
}
