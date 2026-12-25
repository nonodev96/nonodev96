// Dibuja las tarjetas de proyectos y las coloca en el README.
// cards/projects.json solo dice qué repositorios se muestran y en qué orden: el
// nombre, la descripción, los temas, el lenguaje, la web y las estrellas salen
// de la API de GitHub. Lo que haya en "fallback" se usa si GitHub no lo tiene.
// Uso: node scripts/cards.mjs  (GITHUB_TOKEN es opcional)
import { readFileSync, writeFileSync } from 'node:fs';
import { esc, FONT, fetchRepo, hasCard, icon, WIDTH, writeCard } from './common.mjs';

const LINE_CHARS = 62;
const FOOTER_CHARS = 48;
const LANGUAGE_COLORS = {
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Python: '#3572A5',
  'Jupyter Notebook': '#DA5B0B',
  PHP: '#4F5D95',
  Java: '#b07219'
};

function wrap(text) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last && last.length + word.length + 1 > LINE_CHARS) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines;
}

/** Los temas que caben en el pie de la tarjeta. */
function fitTopics(topics, used) {
  let text = '';
  for (const topic of topics) {
    const next = text ? `${text} · ${topic}` : topic;
    if (used + next.length > FOOTER_CHARS) break;
    text = next;
  }
  return text;
}

/** Une los datos de GitHub con los de reserva. */
function merge({ repo, fallback = {} }, info) {
  // La tarjeta ya es un enlace: las direcciones dentro de la descripción sobran.
  const description = info?.description?.replace(/https?:\/\/\S+/g, '').trim();
  return {
    name: info?.name || repo.split('/')[1],
    description: description || fallback.description || '',
    topics: info?.topics?.length ? info.topics : fallback.topics || [],
    language: info?.language || fallback.language || '',
    homepage: info?.homepage || fallback.homepage || '',
    url: info?.html_url || fallback.url || `https://github.com/${repo}`,
    stars: info?.stargazers_count || 0,
    forks: info?.forks_count || 0
  };
}

function card(project, t) {
  const lines = wrap(project.description);
  const footerY = 62 + lines.length * 20 + 12;
  const height = footerY + 20;

  // Estrellas y forks a la derecha, solo si hay alguno.
  let x = WIDTH - 20;
  let counts = '';
  for (const [name, value] of [['fork', project.forks], ['star', project.stars]]) {
    if (!value) continue;
    counts += `<text x="${x}" y="${footerY}" text-anchor="end">${value}</text>`;
    x -= String(value).length * 8 + 20;
    counts += icon(name, x, footerY - 12, t.text);
    x -= 14;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="${esc(`${project.name}: ${project.description}`)}">
  <rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${height - 1}" rx="6" fill="${t.bg}" stroke="${t.border}"/>
  ${icon('repo', 20, 21, t.text)}
  <g ${FONT} font-size="14" fill="${t.text}">
    <text x="44" y="35" font-size="17" font-weight="600" fill="${t.title}">${esc(project.name)}</text>
${lines.map((l, i) => `    <text x="20" y="${62 + i * 20}">${esc(l)}</text>`).join('\n')}
    <g font-size="13">
      <circle cx="26" cy="${footerY - 4.5}" r="6" fill="${LANGUAGE_COLORS[project.language] || '#8b949e'}"/>
      <text x="38" y="${footerY}">${esc(project.language)}<tspan dx="16">${esc(fitTopics(project.topics, project.language.length))}</tspan></text>
      ${counts}
    </g>
  </g>
</svg>
`;
}

const readmeCard = (file, project) => `<p>
<a href="${esc(project.url)}">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./cards/${file}-dark.svg">
    <img src="./cards/${file}-light.svg" alt="${esc(`${project.name}: ${project.description}`)}" width="${WIDTH}">
  </picture>
</a>
</p>`;

const README = new URL('../README.md', import.meta.url);
const list = JSON.parse(readFileSync(new URL('../cards/projects.json', import.meta.url), 'utf8'));

const projects = [];
let complete = true;
for (const entry of list) {
  const file = entry.repo.split('/')[1].toLowerCase();
  let info = null;
  try {
    info = await fetchRepo(entry.repo);
  } catch (error) {
    console.warn(`${entry.repo}: ${error.message}`);
    complete = false;
    // Si GitHub falla, se conserva la tarjeta que ya había.
    if (hasCard(file)) continue;
  }
  const project = merge(entry, info);
  writeCard(file, (t) => card(project, t));
  projects.push([file, project]);
}

// El README solo se reescribe con los datos de todos los proyectos.
if (complete) {
  const demos = projects
    .filter(([, p]) => p.homepage)
    .map(([, p]) => `[${p.name}](${p.homepage})`);
  const block = [
    ...projects.map(([file, p]) => readmeCard(file, p)),
    ...(demos.length ? [`Try them online: ${demos.join(' · ')}`] : [])
  ].join('\n\n');
  const readme = readFileSync(README, 'utf8');
  const marks = /(<!-- cards:start -->)[\s\S]*(<!-- cards:end -->)/;
  if (!marks.test(readme)) throw new Error('Faltan las marcas cards:start y cards:end en el README');
  writeFileSync(README, readme.replace(marks, (_, start, end) => `${start}\n\n${block}\n\n${end}`));
}
