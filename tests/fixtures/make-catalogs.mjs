// Writes the synthetic Cinemeta catalogs used in fixture mode (D13). Titles and
// text are invented so goldens never depend on live or third-party content.
// Art URLs point at fixtures.stroku.test, which tools/fixtures.mjs renders.
//
//   node tests/fixtures/make-catalogs.mjs
import fs from 'node:fs';
import path from 'node:path';

const words = ['Northern', 'Silent', 'Glass', 'Paper', 'Iron', 'Velvet', 'Hollow', 'Golden', 'Midnight', 'Crimson', 'Last', 'Distant'];
const nouns = ['Harbor', 'Signal', 'Orchard', 'Kingdom', 'Frontier', 'Archive', 'Garden', 'Circuit', 'Lantern', 'Atlas', 'Meridian', 'Echo'];
const genres = [['Drama', 'Mystery'], ['Sci-Fi', 'Thriller'], ['Comedy'], ['Action', 'Adventure'], ['Crime', 'Drama'], ['Animation', 'Family']];

function catalog(type, catalogId, seed) {
    const metas = [];
    for (let i = 0; i < 12; i++) {
        const n = (seed * 7 + i * 5) % 144;
        const name = `${words[n % 12]} ${nouns[Math.floor(n / 12) % 12]}`;
        const id = `fx${type[0]}${catalogId[0]}${String(i).padStart(2, '0')}`;
        metas.push({
            id,
            type,
            name,
            poster: `https://fixtures.stroku.test/art/poster/${id}.png?title=${encodeURIComponent(name)}`,
            background: `https://fixtures.stroku.test/art/backdrop/${id}.png`,
            logo: '',
            releaseInfo: String(2018 + ((n + i) % 8)),
            imdbRating: (6 + ((n * 13) % 35) / 10).toFixed(1),
            runtime: type === 'movie' ? `${92 + ((n * 3) % 60)} min` : '',
            genres: genres[n % genres.length],
            description:
                'A quiet town keeps a secret that the new archivist cannot ignore. As the winter closes in, every answer opens a door nobody meant to unlock.',
        });
    }
    return { metas };
}

// One file per catalog URL the app calls, at tests/fixtures/http/<host>/<path>.
const sets = [
    ['https://cinemeta-catalogs.strem.io/top/catalog/movie/top.json', 'movie', 'top', 1],
    ['https://cinemeta-catalogs.strem.io/top/catalog/series/top.json', 'series', 'top', 2],
    ['https://anime-kitsu.strem.fun/catalog/anime/kitsu-anime-trending.json', 'anime', 'trending', 4],
    ['https://anime-kitsu.strem.fun/catalog/anime/kitsu-anime-popular.json', 'anime', 'popular', 5],
    ['https://cinemeta-catalogs.strem.io/top/catalog/movie/imdbRating.json', 'movie', 'imdbRating', 3],
    ['https://cinemeta-catalogs.strem.io/top/catalog/series/imdbRating.json', 'series', 'imdbRating', 6],
    ['https://v3-channels.strem.io/catalog/channel/top.json', 'channel', 'top', 7],
    ['https://caching.stremio.net/publicdomainmovies.now.sh/catalog/movie/publicdomainmovies.json', 'movie', 'publicdomain', 8],
];
fs.rmSync(path.join('tests', 'fixtures', 'cinemeta'), { recursive: true, force: true });
for (const [url, type, id, seed] of sets) {
    const u = new URL(url);
    const file = path.join('tests', 'fixtures', 'http', u.host, ...u.pathname.split('/').filter(Boolean));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(catalog(type, id, seed), null, 2) + '\n');
}
console.log(`fixtures: ${sets.length} catalogs`);
