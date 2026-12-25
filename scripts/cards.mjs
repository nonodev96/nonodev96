// Dibuja las tarjetas de proyectos del README como SVG, en claro y en oscuro.
// Los textos están en cards/projects.json. Sin librerías: solo Node y la API de GitHub.
// Uso: node scripts/cards.mjs  (GITHUB_TOKEN es opcional)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const DIR = new URL('../cards/', import.meta.url);
const API = process.env.GITHUB_API_URL || 'https://api.github.com';

const WIDTH = 480;
const LINE_CHARS = 62;
const THEMES = {
  light: { bg: '#ffffff', border: '#d1d9e0', title: '#0969da', text: '#59636e' },
  dark: { bg: '#0d1117', border: '#3d444d', title: '#4493f8', text: '#9198a1' }
};
const LANGUAGE_COLORS = {
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Python: '#3572A5',
  'Jupyter Notebook': '#DA5B0B',
  PHP: '#4F5D95',
  Java: '#b07219'
};
// Iconos de Octicons (MIT), 16x16.
const ICONS = {
  repo: 'M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.249.249 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z',
  star: 'M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Zm0 2.445L6.615 5.5a.75.75 0 0 1-.564.41l-3.097.45 2.24 2.184a.75.75 0 0 1 .216.664l-.528 3.084 2.769-1.456a.75.75 0 0 1 .698 0l2.77 1.456-.53-3.084a.75.75 0 0 1 .216-.664l2.24-2.183-3.096-.45a.75.75 0 0 1-.564-.41L8 2.694Z',
  fork: 'M5 5.372v.878c0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75v-.878a2.25 2.25 0 1 1 1.5 0v.878a2.25 2.25 0 0 1-2.25 2.25h-1.5v2.128a2.251 2.251 0 1 1-1.5 0V8.5h-1.5A2.25 2.25 0 0 1 3.5 6.25v-.878a2.25 2.25 0 1 1 1.5 0ZM5 3.25a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Zm6.75.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm-3 8.75a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Z'
};

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function wrap(text) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last && last.length + word.length + 1 > LINE_CHARS) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines;
}

/** Datos públicos del repositorio; null si es privado o no existe. */
async function fetchRepo(repo) {
  const headers = { Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`${API}/repos/${repo}`, { headers });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function card(project, info, t) {
  const lines = wrap(project.description);
  const footerY = 62 + lines.length * 20 + 12;
  const height = footerY + 20;
  const language = info?.language || project.language;
  const icon = (name, x, y, color) =>
    `<path transform="translate(${x} ${y})" fill="${color}" d="${ICONS[name]}"/>`;

  // Estrellas y forks a la derecha, solo si hay alguno.
  let x = WIDTH - 20;
  let counts = '';
  for (const [name, value] of [['fork', info?.forks_count], ['star', info?.stargazers_count]]) {
    if (!value) continue;
    counts += `<text x="${x}" y="${footerY}" text-anchor="end">${value}</text>`;
    x -= String(value).length * 8 + 20;
    counts += icon(name, x, footerY - 12, t.text);
    x -= 14;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="${esc(`${project.name}: ${project.description}`)}">
  <rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${height - 1}" rx="6" fill="${t.bg}" stroke="${t.border}"/>
  ${icon('repo', 20, 21, t.text)}
  <g font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif" font-size="14" fill="${t.text}">
    <text x="44" y="35" font-size="17" font-weight="600" fill="${t.title}">${esc(project.name)}</text>
${lines.map((l, i) => `    <text x="20" y="${62 + i * 20}">${esc(l)}</text>`).join('\n')}
    <g font-size="13">
      <circle cx="26" cy="${footerY - 4.5}" r="6" fill="${LANGUAGE_COLORS[language] || '#8b949e'}"/>
      <text x="38" y="${footerY}">${esc(language)}<tspan dx="16">${esc(project.stack)}</tspan></text>
      ${counts}
    </g>
  </g>
</svg>
`;
}

for (const project of JSON.parse(readFileSync(new URL('projects.json', DIR), 'utf8'))) {
  const files = Object.keys(THEMES).map((theme) => [new URL(`${project.file}-${theme}.svg`, DIR), THEMES[theme]]);
  let info = null;
  try {
    info = await fetchRepo(project.repo);
  } catch (error) {
    console.warn(`${project.repo}: ${error.message}`);
    // Si GitHub falla, se conservan las tarjetas que ya había.
    if (files.every(([file]) => existsSync(file))) continue;
  }
  for (const [file, theme] of files) writeFileSync(file, card(project, info, theme));
}
