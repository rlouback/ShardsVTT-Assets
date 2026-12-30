// Monta dist/dd2vtt/<categoria>/<nome>.dd2vtt a partir de vtt/<categoria>/<nome>.json e da imagem do mapa.
// Coordenadas em células: walls e barriers [[[x, y], ...]], doors e windows [[x1, y1, x2, y2]], lights [{ x, y, range, color, intensity }].
// barriers são cercas, muretas, penhascos e beirais: param o token sem tapar a visão. O formato não tem isso, então saem em
// invisible_walls, um campo nosso que o ShardsVTT lê como parede invisível e os outros VTTs ignoram.
// Com --preview, gera também _traçado.jpg (linhas por cima da arte) e _visão.jpg (o que os tokens em views [[x, y]] enxergam
// com as portas fechadas). Um texto como argumento limita a montagem aos mapas com ele no caminho, como o nome da categoria.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(root, 'vtt');
const outputDir = path.join(root, 'dist', 'dd2vtt');
const preview = process.argv.includes('--preview');
const filter = process.argv.slice(2).find(argument => !argument.startsWith('--')) ?? '';

// O importador do ShardsVTT descarta trechos de parede deste tamanho para baixo, o que abre frestas.
const MIN_WALL_CELLS = 0.2;

const point = ([x, y]) => ({ x, y });

// O ShardsVTT lê portal fechado como porta e aberto como janela.
const portal = closed => ([x1, y1, x2, y2]) => ({
    position: { x: (x1 + x2) / 2, y: (y1 + y2) / 2 },
    bounds: [{ x: x1, y: y1 }, { x: x2, y: y2 }],
    rotation: Math.atan2(y2 - y1, x2 - x1),
    closed,
    freestanding: false
});

const drawOverlay = (image, { width, height }, content, file) => sharp(image)
    .composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${content}</svg>`) }])
    .jpeg({ quality: 85 })
    .toFile(file);

const drawTrace = (image, size, cell, map, file) => {
    const line = (points, color) => `<polyline points="${points.map(([x, y]) => `${x * cell},${y * cell}`).join(' ')}" fill="none" stroke="${color}" stroke-width="${cell / 10}"/>`;
    const segment = color => ([x1, y1, x2, y2]) => line([[x1, y1], [x2, y2]], color);
    return drawOverlay(image, size, [
        ...map.walls.map(points => line(points, '#ff2020')),
        ...map.barriers.map(points => line(points, '#40e060')),
        ...map.doors.map(segment('#ffd000')),
        ...map.windows.map(segment('#20b0ff')),
        ...map.lights.map(({ x, y, color }) => `<circle cx="${x * cell}" cy="${y * cell}" r="${cell / 4}" fill="${color}" stroke="#fff" stroke-width="4"/>`)
    ].join(''), file);
};

const VIEW_RAYS = 2880;

const distanceToSegment = (x, y, [x1, y1, x2, y2]) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
};

/** Contorno do que um token enxerga; a visão atravessa as janelas e para nas portas. */
const viewPolygon = ([originX, originY], walls, windows) => Array.from({ length: VIEW_RAYS }, (_, index) => {
    const angle = index * 2 * Math.PI / VIEW_RAYS;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let distance = Infinity;
    for (const { segment: [x1, y1, x2, y2], solid } of walls) {
        const wallX = x2 - x1;
        const wallY = y2 - y1;
        const cross = dx * wallY - dy * wallX;
        if (Math.abs(cross) < 1e-9) continue;
        const hit = ((x1 - originX) * wallY - (y1 - originY) * wallX) / cross;
        const along = ((x1 - originX) * dy - (y1 - originY) * dx) / cross;
        if (hit <= 0 || hit >= distance || along < -1e-6 || along > 1 + 1e-6) continue;
        const x = originX + dx * hit;
        const y = originY + dy * hit;
        if (solid || !windows.some(window => distanceToSegment(x, y, window) < 0.02)) distance = hit;
    }
    return [originX + dx * distance, originY + dy * distance];
});

const drawView = (image, size, cell, map, cols, rows, file) => {
    const edges = [[0, 0, cols, 0], [cols, 0, cols, rows], [cols, rows, 0, rows], [0, rows, 0, 0]];
    const walls = [
        ...edges.map(segment => ({ segment, solid: true })),
        ...map.doors.map(segment => ({ segment, solid: true })),
        ...map.walls.flatMap(points => points.slice(1).map((end, index) => ({ segment: [...points[index], ...end], solid: false })))
    ];
    const visible = map.views.map(view => `<polygon points="${viewPolygon(view, walls, map.windows).map(([x, y]) => `${(x * cell).toFixed(1)},${(y * cell).toFixed(1)}`).join(' ')}" fill="#000"/>`).join('');
    const tokens = map.views.map(([x, y]) => `<circle cx="${x * cell}" cy="${y * cell}" r="${cell * 0.3}" fill="#2f6" stroke="#fff" stroke-width="5"/>`).join('');
    return drawOverlay(image, size, `<mask id="hidden"><rect width="100%" height="100%" fill="#fff"/>${visible}</mask><rect width="100%" height="100%" opacity=".93" mask="url(#hidden)"/>${tokens}`, file);
};

const sources = (await fs.readdir(sourceDir, { recursive: true })).filter(file => file.endsWith('.json') && file.includes(filter)).sort();
for (const source of sources) {
    const id = source.replace(/\.json$/, '');
    const map = JSON.parse(await fs.readFile(path.join(sourceDir, source), 'utf8'));
    const [, cols, rows] = id.match(/_(\d+)x(\d+)$/).map(Number);
    const image = await fs.readFile(path.join(root, 'assets', 'maps', `${id}.webp`));
    const size = await sharp(image).metadata();
    const cell = size.width / cols;
    if (!Number.isInteger(cell) || cell * rows !== size.height) throw new Error(`${id}: a imagem não fecha em ${cols}x${rows} células.`);

    for (const points of [...map.walls, ...map.barriers]) {
        for (const [index, [x, y]] of points.slice(1).entries()) {
            const [fromX, fromY] = points[index];
            if (Math.hypot(x - fromX, y - fromY) <= MIN_WALL_CELLS) throw new Error(`${id}: parede curta demais entre ${fromX},${fromY} e ${x},${y}.`);
        }
    }

    const output = path.join(outputDir, id);
    await fs.mkdir(path.dirname(output), { recursive: true });
    await fs.writeFile(`${output}.dd2vtt`, JSON.stringify({
        format: 0.3,
        resolution: { map_origin: { x: 0, y: 0 }, map_size: { x: cols, y: rows }, pixels_per_grid: cell },
        line_of_sight: map.walls.map(points => points.map(point)),
        objects_line_of_sight: [],
        invisible_walls: map.barriers.map(points => points.map(point)),
        portals: [...map.doors.map(portal(true)), ...map.windows.map(portal(false))],
        environment: { baked_lighting: true, ambient_light: 'ffffffff' },
        lights: map.lights.map(({ x, y, range, color, intensity }) => ({
            position: { x, y }, range, intensity, color: `ff${color.slice(1)}`, shadows: true
        })),
        image: image.toString('base64')
    }));
    if (preview) {
        await Promise.all([
            drawTrace(image, size, cell, map, `${output}_traçado.jpg`),
            drawView(image, size, cell, map, cols, rows, `${output}_visão.jpg`)
        ]);
    }
}
console.log(`${sources.length} arquivo(s) em dist/dd2vtt.`);
