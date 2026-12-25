// Lo que comparten las tarjetas: colores, iconos y acceso a la API de GitHub.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const API = process.env.GITHUB_API_URL || 'https://api.github.com';
const GRAPHQL = process.env.GITHUB_GRAPHQL_URL || 'https://api.github.com/graphql';
const DIR = new URL('../cards/', import.meta.url);
const README = new URL('../README.md', import.meta.url);

export const WIDTH = 480;
export const FONT = `font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif"`;
export const THEMES = {
  light: { bg: '#ffffff', border: '#d1d9e0', title: '#0969da', text: '#59636e', track: '#eaeef2' },
  dark: { bg: '#0d1117', border: '#3d444d', title: '#4493f8', text: '#9198a1', track: '#2a313c' }
};

// Iconos de Octicons (MIT), 16x16.
const ICONS = {
  repo: 'M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.249.249 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z',
  commit: 'M11.93 8.5a4.002 4.002 0 0 1-7.86 0H.75a.75.75 0 0 1 0-1.5h3.32a4.002 4.002 0 0 1 7.86 0h3.32a.75.75 0 0 1 0 1.5Zm-1.43-.75a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Z',
  pull: 'M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z',
  issue: 'M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z',
  star: 'M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Zm0 2.445L6.615 5.5a.75.75 0 0 1-.564.41l-3.097.45 2.24 2.184a.75.75 0 0 1 .216.664l-.528 3.084 2.769-1.456a.75.75 0 0 1 .698 0l2.77 1.456-.53-3.084a.75.75 0 0 1 .216-.664l2.24-2.183-3.096-.45a.75.75 0 0 1-.564-.41L8 2.694Z',
  fork: 'M5 5.372v.878c0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75v-.878a2.25 2.25 0 1 1 1.5 0v.878a2.25 2.25 0 0 1-2.25 2.25h-1.5v2.128a2.251 2.251 0 1 1-1.5 0V8.5h-1.5A2.25 2.25 0 0 1 3.5 6.25v-.878a2.25 2.25 0 1 1 1.5 0ZM5 3.25a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Zm6.75.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm-3 8.75a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Z'
};

export const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export const icon = (name, x, y, color) =>
  `<path transform="translate(${x} ${y})" fill="${color}" d="${ICONS[name]}"/>`;

const headers = () => ({
  Accept: 'application/vnd.github+json',
  ...(process.env.GITHUB_TOKEN && { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` })
});

/** Datos públicos de un repositorio; null si es privado o no existe. */
export async function fetchRepo(repo) {
  const res = await fetch(`${API}/repos/${repo}`, { headers: headers() });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function graphql(query, variables) {
  const res = await fetch(GRAPHQL, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ query, variables })
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { data, errors } = await res.json();
  if (errors) throw new Error(errors.map((e) => `${e.message} (${e.path?.join('.')})`).join('; '));
  return data;
}

const cardFile = (name, theme) => new URL(`${name}-${theme}.svg`, DIR);

export const hasCard = (name) => Object.keys(THEMES).every((theme) => existsSync(cardFile(name, theme)));

/** Guarda la tarjeta en claro y en oscuro. `draw` recibe los colores del tema y su nombre. */
export function writeCard(name, draw) {
  for (const [theme, colors] of Object.entries(THEMES)) writeFileSync(cardFile(name, theme), draw(colors, theme));
}

/** Cambia lo que hay en el README entre las marcas `<!-- name:start -->` y `<!-- name:end -->`. */
export function fillReadme(name, content) {
  const readme = readFileSync(README, 'utf8');
  const marks = new RegExp(`(<!-- ${name}:start -->)[\\s\\S]*(<!-- ${name}:end -->)`);
  if (!marks.test(readme)) throw new Error(`Faltan las marcas ${name}:start y ${name}:end en el README`);
  writeFileSync(README, readme.replace(marks, (_, start, end) => `${start}\n\n${content}\n\n${end}`));
}
