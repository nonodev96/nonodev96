// Dibuja el gráfico 3D de contribuciones del último año, con los lenguajes y el
// radar de actividad. Los datos salen de la API GraphQL de GitHub.
// El diseño sigue el de yoshi389111/github-profile-3d-contrib (MIT, (c) 2021 SATO, Yoshiyuki).
// Uso: GITHUB_TOKEN=... node scripts/contributions.mjs [usuario]
import { esc, graphql, hasCard, icon, writeCard } from './common.mjs';

const LOGIN = process.argv[2] || process.env.GITHUB_REPOSITORY_OWNER || 'nonodev96';
const WIDTH = 1280;
const HEIGHT = 850;
const PALETTES = {
  // `lightness`: de los días sin contribuciones a los más activos.
  light: { bg: '#ffffff', text: '#1f2328', weak: '#6e7781', strong: '#9a6700', lightness: [92, 78, 66, 55, 45] },
  dark: { bg: '#0d1117', text: '#eeeeff', weak: '#aaaaaa', strong: '#ffc837', lightness: [20, 30, 35, 40, 50] }
};
const LEVELS = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];

const QUERY = `query ($login: String!, $after: String) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { contributionCount contributionLevel date weekday } }
      }
      commitContributionsByRepository(maxRepositories: 100) {
        repository { primaryLanguage { name color } }
        contributions { totalCount }
      }
      totalCommitContributions
      totalIssueContributions
      totalPullRequestContributions
      totalPullRequestReviewContributions
      totalRepositoryContributions
    }
    repositories(first: 100, ownerAffiliations: OWNER, after: $after) {
      nodes { forkCount stargazerCount }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;

const round = (n) => +n.toFixed(2);

/** Aparición del gráfico: pasa de un valor a otro una sola vez. */
const grow = (attribute, values) =>
  `<animate attributeName="${attribute}" values="${values}" dur="3s" repeatCount="1"/>`;

async function fetchData() {
  let user;
  let stars = 0;
  let forks = 0;
  let after = null;
  do {
    ({ user } = await graphql(QUERY, { login: LOGIN, after }));
    for (const repo of user.repositories.nodes) {
      stars += repo.stargazerCount;
      forks += repo.forkCount;
    }
    after = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
  } while (after);

  const all = user.contributionsCollection;
  const languages = new Map();
  for (const { repository, contributions } of all.commitContributionsByRepository) {
    if (!repository.primaryLanguage) continue;
    const { name, color } = repository.primaryLanguage;
    const language = languages.get(name) || { name, color: color || '#444444', count: 0 };
    language.count += contributions.totalCount;
    languages.set(name, language);
  }
  const top = [...languages.values()].sort((a, b) => b.count - a.count).slice(0, 5);
  const other = all.totalCommitContributions - top.reduce((sum, l) => sum + l.count, 0);
  if (other > 0) top.push({ name: 'Other', color: '#444444', count: other });

  return {
    weeks: all.contributionCalendar.weeks.map((week) => week.contributionDays),
    total: all.contributionCalendar.totalContributions,
    languages: top,
    stars,
    forks,
    activity: [
      ['Commits', all.totalCommitContributions],
      ['Issues', all.totalIssueContributions],
      ['Pull requests', all.totalPullRequestContributions],
      ['Reviews', all.totalPullRequestReviewContributions],
      ['Repositories', all.totalRepositoryContributions]
    ]
  };
}

/** Color en hexadecimal. `shade` de 1 es el color tal cual; menos, más oscuro. */
function hsl(hue, saturation, lightness, shade) {
  const l = lightness / 100;
  const a = (saturation / 100) * Math.min(l, 1 - l);
  const channel = (n) => {
    const k = (n + hue / 30 + 24) % 12;
    const value = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255 * shade).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

/** Los siete colores por los que pasa cada semana, en bucle. */
const rainbow = (week, lightness, shade) =>
  `<animate attributeName="fill" values="${Array.from({ length: 7 }, (_, i) =>
    hsl((((i * 60 - week * 7) % 360) + 360) % 360, 50, lightness, shade)
  ).join(';')}" dur="10s" repeatCount="indefinite"/>`;

function calendar({ weeks }, p) {
  const dx = WIDTH / 64;
  const dy = dx * Math.tan(Math.PI / 6);
  const side = dx * 0.9;
  const scale = round(2 / Math.sqrt(3)); // largo de la cara en perspectiva
  const originY = HEIGHT - (weeks.length + 7) * dy;
  const bars = weeks.flatMap((days, week) =>
    days.map((day) => {
      const level = LEVELS.indexOf(day.contributionLevel);
      const height = Math.log10(day.contributionCount / 20 + 1) * 144 + 3;
      const x = round(dx * 7 + (week - day.weekday) * dx);
      const base = originY + (week + day.weekday) * dy;
      const y = round(base - height);
      const face = (h, transform, shade, animated) =>
        `<rect width="${side}" height="${round(h)}" transform="${transform}">${rainbow(week, p.lightness[level], shade)}${animated && level ? grow('height', `${round(3 / scale)};${round(h)}`) : ''}</rect>`;
      const rise = level
        ? `<animateTransform attributeName="transform" type="translate" values="${x} ${round(base - 3)};${x} ${y}" dur="3s" repeatCount="1"/>`
        : '';
      return `<g transform="translate(${x} ${y})">${rise}${face(side, `skewY(-30) skewX(40.89) scale(1 ${scale})`, 1)}${face(height / scale, `skewY(30) scale(1 ${scale})`, Math.sqrt(0.7), true)}${face(height / scale, `translate(${side} ${round(dy * 0.9)}) skewY(-30) scale(1 ${scale})`, 0.7, true)}</g>`;
    })
  );
  return bars.join('\n');
}

function radar({ activity }, p) {
  const ranges = ['1', '10', '100', '1K', '10K'];
  const radius = 156;
  const point = (level, i, stretch = level) => {
    const angle = (i / activity.length) * 2 * Math.PI;
    return [
      round((radius * level * Math.sin(angle)) / ranges.length),
      round((-radius * stretch * Math.cos(angle)) / ranges.length)
    ];
  };
  // Escala logarítmica: cada anillo vale diez veces más que el anterior.
  const toLevel = (value) => (value < 1 ? 0.8 : Math.min(Math.log10(value), 5) + 1);
  const polygon = (levels) => levels.map((level, i) => point(level, i).join(',')).join(' ');
  const rings = ranges.map((_, j) => `<polygon points="${polygon(activity.map(() => j + 1))}"/>`);
  const axes = activity.map((_, i) => {
    const [[x1, y1], [x2, y2]] = [point(1, i), point(ranges.length, i)];
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  });
  const labels = activity.map(([name, value], i) => {
    const [x, y] = point(1.25 * ranges.length, i, 1.17 * ranges.length);
    return `<text x="${x}" y="${y}">${name}<title>${value}</title></text>`;
  });
  const shape = polygon(activity.map(([, value]) => toLevel(value)));
  return `<g transform="translate(980 284.5)">
<g fill="none" stroke="${p.weak}" stroke-dasharray="4 4">${rings.join('')}${axes.join('')}</g>
<g fill="${p.weak}" font-size="13">${ranges.map((text, i) => `<text x="3" y="${round((-radius * (i + 1)) / ranges.length)}">${text}</text>`).join('')}</g>
<g fill="${p.text}" font-size="20.8" text-anchor="middle" dominant-baseline="middle">${labels.join('')}</g>
<polygon points="${shape}" fill="${p.strong}" fill-opacity="0.5" stroke="${p.strong}" stroke-width="4">${grow('points', `${polygon(activity.map(() => 0.8))};${shape}`)}</polygon>
</g>`;
}

function languagesPie({ languages }, p) {
  const total = languages.reduce((sum, l) => sum + l.count, 0);
  if (!total) return '';
  // Anillo hecho con el trazo de un círculo: cada lenguaje ocupa su parte.
  const radius = 91;
  const length = 2 * Math.PI * radius;
  const row = 32.5;
  const size = 21.67;
  let start = 0;
  const parts = languages.map(({ name, color, count }, i) => {
    const part = (count / total) * length;
    const y = (i + (8 - languages.length) / 2 + 0.5) * row;
    const steps = Array.from({ length: languages.length + 5 }, (_, n) => (n < i ? 0 : round(Math.min((n - i) / 5, 1))));
    const slice = `<circle cx="130" cy="130" r="${radius}" fill="none" stroke="${color}" stroke-width="52" stroke-dasharray="${round(part)} ${round(length)}" stroke-dashoffset="${round(-start)}" transform="rotate(-90 130 130)"><title>${esc(name)} ${count}</title></circle>`;
    start += part;
    // Separación entre lenguajes.
    const angle = (start / length) * 2 * Math.PI;
    const edge = (r) => `${round(130 + r * Math.sin(angle))} ${round(130 - r * Math.cos(angle))}`;
    const gap = languages.length > 1 ? `<path d="M${edge(64)}L${edge(118)}" stroke="${p.bg}" stroke-width="2"/>` : '';
    return {
      slice: `<g>${slice}${grow('opacity', steps.join(';'))}</g>`,
      gap,
      label: `<g><rect x="273" y="${round(y - size / 2)}" width="${size}" height="${size}" fill="${color}"/><text x="299" y="${y}" font-size="${size}" dominant-baseline="middle" fill="${p.text}">${esc(name)}</text>${grow('opacity', steps.join(';'))}</g>`
    };
  });
  return `<g transform="translate(40 520)">${['slice', 'gap', 'label'].map((key) => parts.map((part) => part[key]).join('')).join('\n')}</g>`;
}

function chart(data, p) {
  const days = data.weeks.flat();
  const period = `${days[0].date.slice(0, 10)} / ${days.at(-1).date.slice(0, 10)}`;
  const y = HEIGHT - 20;
  const count = (name, x, value) =>
    `<g transform="translate(${x - 42} ${y - 28}) scale(2)">${icon(name, 0, 0, p.text)}</g><text x="${x}" y="${y}" font-size="32" font-weight="bold">${value}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${data.total} contributions, ${period}" font-family="Ubuntu, Helvetica, Arial, sans-serif">
<rect width="${WIDTH}" height="${HEIGHT}" fill="${p.bg}"/>
${calendar(data, p)}
${radar(data, p)}
${languagesPie(data, p)}
<g fill="${p.text}">
<text x="384" y="${y}" font-size="32" font-weight="bold" text-anchor="end" fill="${p.strong}">${data.total}</text>
<text x="394" y="${y}" font-size="24">contributions</text>
${count('star', 650, data.stars)}
${count('fork', 778, data.forks)}
<text x="1260" y="20" font-size="16" text-anchor="end" dominant-baseline="hanging" fill="${p.weak}">${period}</text>
</g>
</svg>
`;
}

try {
  const data = await fetchData();
  writeCard('contributions', (_, theme) => chart(data, PALETTES[theme]));
} catch (error) {
  // Si GitHub falla, se conserva el gráfico que ya había.
  console.warn(`Contribuciones: ${error.message}`);
  if (!hasCard('contributions')) process.exitCode = 1;
}
