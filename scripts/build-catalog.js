// Lê assets/<tipo>/<categoria>/<arquivo> (tokens: assets/tokens/<sistema>/<categoria>/<arquivo>), gera thumbs/ e catalog.json.
// Mapas com traçado em vtt/<categoria>/<arquivo>.json apontam para ele, e o ShardsVTT cria a cena já com paredes, portas e luzes.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const CATALOG_VERSION = 1;
const THUMB_SIZE = 256;
const TYPES = { tokens: 'token', tiles: 'tile', maps: 'map' };
// Pastas de assets/tokens e o nome exibido de cada sistema.
const SYSTEMS = { cthulhu: 'Cthulhu', cyberpunk: 'Cyberpunk', dnd: 'D&D' };
// Letras (com acento), números, espaços, hífens e "_", que é exibido como espaço.
const FILE_PATTERN = new RegExp(`^(?:(tokens)/(${Object.keys(SYSTEMS).join('|')})|(tiles|maps))/([\\p{L}\\p{N} _-]+)/([\\p{L}\\p{N} _-]+)\\.webp$`, 'u');
// Mapas terminam com o tamanho em células: "Taverna_do_porto_30x20.webp".
const MAP_NAME_PATTERN = /^(.+)[ _](\d+)x(\d+)$/;
// Entrada de assets ainda não classificados, fora do git e do catálogo.
const INBOX = 'organizar/';
const toLabel = text => text.replaceAll('_', ' ');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assetsDir = path.join(root, 'assets');

const entries = await fs.readdir(assetsDir, { recursive: true, withFileTypes: true });
const files = entries
    .filter(entry => entry.isFile() && entry.name !== '.gitkeep')
    .map(entry => path.relative(assetsDir, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
    .filter(file => !file.startsWith(INBOX))
    .sort();

const invalid = files.filter(file => {
    const match = file.match(FILE_PATTERN);
    return !match || (match[3] === 'maps' && !MAP_NAME_PATTERN.test(match[5]));
});
if (invalid.length) {
    console.error(`Caminhos fora do padrão tokens/<sistema>/<categoria>/<nome>.webp, tiles/<categoria>/<nome>.webp ou maps/<categoria>/<nome>_30x20.webp:\n  ${invalid.join('\n  ')}`);
    process.exit(1);
}

const hash = buffer => createHash('sha256').update(buffer).digest('hex');
const ids = files.map(file => file.replace(/\.[a-z]+$/, ''));

await fs.rm(path.join(root, 'thumbs'), { recursive: true, force: true });

const assets = [];
for (const [index, file] of files.entries()) {
    const [, tokensFolder, system, otherFolder, category, name] = file.match(FILE_PATTERN);
    const folder = tokensFolder ?? otherFolder;
    const map = folder === 'maps' ? name.match(MAP_NAME_PATTERN) : null;
    const buffer = await fs.readFile(path.join(assetsDir, file));
    const { width, height } = await sharp(buffer).metadata();
    const walls = `vtt/${category}/${name}.json`;
    const wallsBuffer = map ? await fs.readFile(path.join(root, walls)).catch(() => null) : null;
    const thumb = `thumbs/${ids[index]}.webp`;
    await fs.mkdir(path.dirname(path.join(root, thumb)), { recursive: true });
    await sharp(buffer)
        .resize(THUMB_SIZE, THUMB_SIZE, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 80 })
        .toFile(path.join(root, thumb));
    assets.push({
        id: ids[index],
        type: TYPES[folder],
        ...(system ? { system: SYSTEMS[system] } : {}),
        category: toLabel(category),
        name: toLabel(map ? map[1] : name),
        ...(map ? { cells: { width: Number(map[2]), height: Number(map[3]) } } : {}),
        file: `assets/${file}`,
        thumb,
        width,
        height,
        bytes: buffer.length,
        sha256: hash(buffer),
        ...(wallsBuffer ? { walls, wallsSha256: hash(wallsBuffer) } : {})
    });
}

await fs.writeFile(path.join(root, 'catalog.json'), `${JSON.stringify({ version: CATALOG_VERSION, assets }, null, 2)}\n`);
console.log(`${assets.length} asset(s) no catálogo.`);
