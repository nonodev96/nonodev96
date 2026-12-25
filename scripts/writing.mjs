// Pone en el README los últimos artículos y charlas, leídos de los RSS de
// https://nonodev96.github.io (los genera scripts/postbuild.mjs de esa web).
// Uso: node scripts/writing.mjs
import { fillReadme } from './common.mjs';

const SITE = process.env.SITE_URL || 'https://nonodev96.github.io';
const MAX_POSTS = 5;
const MAX_TALKS = 3;

const ENTITIES = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };
const unescapeXml = (text) => text.replace(/&(lt|gt|quot|apos|amp);/g, (_, name) => ENTITIES[name]);

/** Contenido de las etiquetas `name` de un trozo de XML. */
const tags = (xml, name) =>
  [...xml.matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'g'))].map((m) =>
    unescapeXml(m[1].trim())
  );

async function readFeed(path) {
  const res = await fetch(`${SITE}${path}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  const items = [...(await res.text()).matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, xml]) => ({
    title: tags(xml, 'title')[0],
    link: tags(xml, 'link')[0],
    language: tags(xml, 'dc:language')[0],
    kind: tags(xml, 'category')[0]
  }));
  if (!items.length) throw new Error(`${path}: no tiene elementos`);
  return items;
}

/** Un título con corchetes o barras rompería el enlace de Markdown. */
const link = ({ title, link }) => `[${title.replace(/[\\[\]]/g, '\\$&')}](${link})`;
const note = ({ language }) => (language === 'es' ? ' (in Spanish)' : '');

try {
  const [posts, talks] = await Promise.all([readFeed('/en/rss.xml'), readFeed('/en/talks/rss.xml')]);
  fillReadme(
    'writing',
    [
      ...posts.slice(0, MAX_POSTS).map((post) => `- ${link(post)}${note(post)}`),
      ...talks.slice(0, MAX_TALKS).map((talk) => `- ${talk.kind}: ${link(talk)}${note(talk)}`)
    ].join('\n')
  );
} catch (error) {
  // Si la web no responde, se conserva la lista que ya había.
  console.warn(`Artículos y charlas: ${error.message}`);
}
