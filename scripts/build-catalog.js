// Lê assets/<tipo>/<categoria>/<arquivo>, gera thumbs/ e catalog.json.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const CATALOG_VERSION = 1;
const THUMB_SIZE = 256;
const TYPES = { tokens: 'token', tiles: 'tile', maps: 'map' };
// Letras (com acento), números, espaços e hífens: o nome do arquivo é o nome exibido.
const FILE_PATTERN = /^(tokens|tiles|maps)\/([\p{L}\p{N} -]+)\/([\p{L}\p{N} -]+)\.(webp|png|jpg)$/u;
// Mapas terminam com o tamanho em células: "Taverna do porto 30x20.webp".
const MAP_NAME_PATTERN = /^(.+) (\d+)x(\d+)$/;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assetsDir = path.join(root, 'assets');

const entries = await fs.readdir(assetsDir, { recursive: true, withFileTypes: true });
const files = entries
    .filter(entry => entry.isFile() && entry.name !== '.gitkeep')
    .map(entry => path.relative(assetsDir, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
    .sort();

const invalid = files.filter(file => {
    const match = file.match(FILE_PATTERN);
    return !match || (match[1] === 'maps' && !MAP_NAME_PATTERN.test(match[3]));
});
if (invalid.length) {
    console.error(`Caminhos fora do padrão <tipo>/<categoria>/<nome>.webp (mapas: <nome> 30x20.webp):\n  ${invalid.join('\n  ')}`);
    process.exit(1);
}

const ids = files.map(file => file.replace(/\.[a-z]+$/, ''));
const duplicated = ids.filter((id, index) => ids.indexOf(id) !== index);
if (duplicated.length) {
    console.error(`Mesmo nome com extensões diferentes:\n  ${duplicated.join('\n  ')}`);
    process.exit(1);
}

await fs.rm(path.join(root, 'thumbs'), { recursive: true, force: true });

const assets = [];
for (const [index, file] of files.entries()) {
    const [, folder, category, name] = file.match(FILE_PATTERN);
    const map = folder === 'maps' ? name.match(MAP_NAME_PATTERN) : null;
    const buffer = await fs.readFile(path.join(assetsDir, file));
    const { width, height } = await sharp(buffer).metadata();
    const thumb = `thumbs/${ids[index]}.webp`;
    await fs.mkdir(path.dirname(path.join(root, thumb)), { recursive: true });
    await sharp(buffer)
        .resize(THUMB_SIZE, THUMB_SIZE, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 80 })
        .toFile(path.join(root, thumb));
    assets.push({
        id: ids[index],
        type: TYPES[folder],
        category,
        name: map ? map[1] : name,
        ...(map ? { cells: { width: Number(map[2]), height: Number(map[3]) } } : {}),
        file: `assets/${file}`,
        thumb,
        width,
        height,
        bytes: buffer.length,
        sha256: createHash('sha256').update(buffer).digest('hex')
    });
}

await fs.writeFile(path.join(root, 'catalog.json'), `${JSON.stringify({ version: CATALOG_VERSION, assets }, null, 2)}\n`);
console.log(`${assets.length} asset(s) no catálogo.`);
