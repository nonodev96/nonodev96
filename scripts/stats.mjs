// Dibuja la tarjeta de estadísticas con la nota del perfil.
// Los datos salen de la API GraphQL de GitHub y la nota se calcula aquí, con la
// misma fórmula que github-readme-stats (MIT).
// Uso: GITHUB_TOKEN=... node scripts/stats.mjs [usuario]
import { esc, FONT, graphql, hasCard, icon, WIDTH, writeCard } from './common.mjs';

const LOGIN = process.argv[2] || process.env.GITHUB_REPOSITORY_OWNER || 'nonodev96';

const QUERY = `query ($login: String!, $after: String) {
  user(login: $login) {
    contributionsCollection { totalCommitContributions totalPullRequestReviewContributions }
    repositoriesContributedTo(first: 1, contributionTypes: [COMMIT, ISSUE, PULL_REQUEST, REPOSITORY]) { totalCount }
    pullRequests(first: 1) { totalCount }
    issues(first: 1) { totalCount }
    followers { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER, after: $after) {
      nodes { stargazers { totalCount } }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;

async function fetchStats() {
  let user;
  let stars = 0;
  let after = null;
  do {
    ({ user } = await graphql(QUERY, { login: LOGIN, after }));
    for (const repo of user.repositories.nodes) stars += repo.stargazers.totalCount;
    after = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
  } while (after);
  return {
    stars,
    commits: user.contributionsCollection.totalCommitContributions,
    reviews: user.contributionsCollection.totalPullRequestReviewContributions,
    prs: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    contributedTo: user.repositoriesContributedTo.totalCount,
    followers: user.followers.totalCount
  };
}

/** Nota de S a C. `percentile` 1 es el mejor 1 %, y 100, el último puesto. */
function calculateRank({ commits, prs, issues, reviews, stars, followers }) {
  const exponential = (x) => 1 - 2 ** -x;
  const logNormal = (x) => x / (1 + x);
  // Cada valor se divide entre su mediana y se multiplica por su peso.
  const score =
    2 * exponential(commits / 250) +
    3 * exponential(prs / 50) +
    1 * exponential(issues / 25) +
    1 * exponential(reviews / 2) +
    4 * logNormal(stars / 50) +
    1 * logNormal(followers / 10);
  const percentile = (1 - score / 12) * 100;
  const levels = [[1, 'S'], [12.5, 'A+'], [25, 'A'], [37.5, 'A-'], [50, 'B+'], [62.5, 'B'], [75, 'B-'], [87.5, 'C+'], [100, 'C']];
  return { level: levels.find(([max]) => percentile <= max)[1], percentile };
}

function card(stats, { level, percentile }, t) {
  const rows = [
    ['star', 'Total stars earned', stats.stars],
    ['commit', 'Commits (last year)', stats.commits],
    ['pull', 'Pull requests', stats.prs],
    ['issue', 'Issues', stats.issues],
    ['repo', 'Contributed to (last year)', stats.contributedTo]
  ];
  const height = 206;
  const radius = 44;
  const length = 2 * Math.PI * radius;
  const label = `GitHub stats, rank ${level}. ${rows.map(([, name, value]) => `${name}: ${value}`).join('. ')}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="${esc(label)}">
  <rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${height - 1}" rx="6" fill="${t.bg}" stroke="${t.border}"/>
  <g ${FONT} font-size="14" fill="${t.text}">
    <text x="20" y="36" font-size="17" font-weight="600" fill="${t.title}">GitHub stats</text>
${rows
  .map(([name, text, value], i) => {
    const y = 70 + i * 27;
    return `    ${icon(name, 20, y - 13, t.text)}<text x="46" y="${y}">${text}</text><text x="290" y="${y}" text-anchor="end" font-weight="600">${value}</text>`;
  })
  .join('\n')}
    <g transform="translate(390 112)">
      <circle r="${radius}" fill="none" stroke="${t.track}" stroke-width="7"/>
      <circle r="${radius}" fill="none" stroke="${t.title}" stroke-width="7" stroke-linecap="round" transform="rotate(-90)" stroke-dasharray="${((length * (100 - percentile)) / 100).toFixed(1)} ${length.toFixed(1)}"/>
      <text y="10" text-anchor="middle" font-size="28" font-weight="700" fill="${t.title}">${level}</text>
    </g>
  </g>
</svg>
`;
}

try {
  const stats = await fetchStats();
  const rank = calculateRank(stats);
  console.log(stats, rank);
  writeCard('stats', (t) => card(stats, rank, t));
} catch (error) {
  // Si GitHub falla, se conserva la tarjeta que ya había.
  console.warn(`Estadísticas: ${error.message}`);
  if (!hasCard('stats')) process.exitCode = 1;
}
