"""Build original CK3 1.21.2 map textures from a north-up uint16 height field.

References for the formats, checked against the local 1.21.2 schemas and dimensions:
https://github.com/jesec/ck3-modding-wiki/blob/master/wiki_pages/Map_modding.md
https://deepwiki.com/pryvyd9/AzgaarToCK3/5-heightmap-system
https://github.com/babylettuce22/ck3procedural/blob/main/docs/features.md
https://steamcommunity.com/sharedfiles/filedetails/?id=2295749726
https://store.steampowered.com/app/1158310/Crusader_Kings_III?announce_gid=746069122013463406

Requires NumPy and Pillow >= 11.2.1 (DXT encoder). No game files are read.
"""
from __future__ import annotations

import heapq
import io
from pathlib import Path
import struct

import numpy as np
from PIL import Image, ImageFilter

# NJominiMap.WATERLEVEL = 3, WORLD_EXTENTS_Y = 50, first integral land sample.
LAND = 3933


def _heightmaps(folder: Path, height: np.ndarray) -> tuple[int, int]:
    """Pack at full resolution, with one shared sample along each tile edge."""
    h, w = height.shape
    high = np.array(Image.fromarray(height).resize((w * 2, h * 2), Image.Resampling.BILINEAR))
    # Prevent a very steep shoreline from consuming narrow coastal provinces.
    sea = np.repeat(np.repeat(height < LAND, 2, axis=0), 2, axis=1)
    high[sea] = np.minimum(high[sea], LAND - 1)
    high[~sea] = np.maximum(high[~sea], LAND)
    Image.fromarray(high).save(folder / 'heightmap.png')

    # Jomini counts atlas Y from the bottom, but the lookup PNG follows image
    # coordinates. In world order a tile covers samples [x, x+64] and [y, y+64].
    step = 64
    size = step + 1
    rows, cols = high.shape[0] // step, high.shape[1] // step
    columns = min(48, cols)
    atlas_rows = (rows * cols + columns - 1) // columns
    if atlas_rows > 256:
        raise ValueError('Tile row index exceeds the indirection channel range')
    padded = np.pad(high[::-1], ((0, 1), (0, 1)), mode='edge')
    # Reserve the last 5 rows for a level 4 empty tile. Levels 1–3 are unused.
    offset = size * atlas_rows
    atlas = np.zeros((offset + 5, columns * size), dtype=np.uint16)
    lookup = np.zeros((rows, cols, 4), dtype=np.uint8)
    for y, x in np.ndindex(rows, cols):
        v, u = divmod(y * cols + x, columns)
        tile = padded[y * step:y * step + size, x * step:x * step + size]
        if not tile.any():
            lookup[y, x] = (0, 0, 16, 4)
            continue
        atlas[v * size:(v + 1) * size, u * size:(u + 1) * size] = tile
        lookup[y, x] = (u, v, 1, 0)
    Image.fromarray(lookup[::-1]).save(folder / 'indirection_heightmap.png')
    Image.fromarray(atlas[::-1]).save(folder / 'packed_heightmap.png')
    offsets = ' '.join(f'{{ 0 {o} }}' for o in (0, offset, offset, offset, offset))
    (folder / 'heightmap.heightmap').write_text(
        'heightmap_file="map_data/packed_heightmap.png"\n'
        'indirection_file="map_data/indirection_heightmap.png"\n'
        f'original_heightmap_size={{ {2*w} {2*h} }}\n'
        'tile_size=65\nshould_wrap_x=no\n'
        f'level_offsets={{ {offsets} }}\n'
        'max_compress_level=4\nempty_tile_offset={ 0 0 }\n', encoding='ascii')
    return atlas.shape[1], atlas.shape[0]


def _river_network(height: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """Trace disjoint four-connected tributary-free courses to the sea."""
    h, w = height.shape
    land = height >= LAND
    data = np.where(land, 255, 254).astype(np.uint8)
    # Dijkstra on a coarse grid directed *upstream*. Favor downhill flow
    # from the selected headwaters and penalize climbing out of local basins.
    step = 4
    r, c = h // step, w // step
    field = height[step // 2::step, step // 2::step].astype(np.float32)
    cells = field >= LAND
    near_land = np.asarray(Image.fromarray(cells).filter(ImageFilter.MaxFilter(3)))
    coast = near_land & ~cells
    if not coast.any():
        return data
    frontier = [(0., int(y), int(x)) for y, x in np.argwhere(coast)]
    heapq.heapify(frontier)
    cost = np.full((r, c), np.inf)
    cost[~cells] = 0.
    next_cell = np.full((r, c), -1, dtype=np.int32)
    jitter = rng.random((r, c), dtype=np.float32) * 0.65
    steps = [(dy, dx, 1.414 if dy and dx else 1.) for dy in (-1, 0, 1)
             for dx in (-1, 0, 1) if dy or dx]
    while frontier:
        d, y, x = heapq.heappop(frontier)
        if cost[y, x] < d:
            continue
        here = float(field[y, x])
        for dy, dx, distance in steps:
            a, b = y + dy, x + dx
            if not (0 <= a < r and 0 <= b < c) or cost[a, b] <= d:
                continue
            above = float(field[a, b])
            dist = d + distance * (1 + float(jitter[a, b]) + above / 18000) + max(0, here - above) / 160
            if dist < cost[a, b]:
                cost[a, b] = dist
                next_cell[a, b] = y * c + x
                heapq.heappush(frontier, (dist, a, b))

    # Pick spaced sources and trace on the fine grid. Erasing loops on contact
    # prevents 2x2 blocks and T-junctions, both invalid in a single CK3 course.
    def trace(y: int, x: int) -> list[tuple[int, int]]:
        py, px = y * step + step // 2, x * step + step // 2
        path = [(py, px)]
        seen = {(py, px): 0}
        while next_cell[y, x] >= 0:
            y, x = divmod(int(next_cell[y, x]), c)
            ty, tx = y * step + step // 2, x * step + step // 2
            dy, dx = ty - py, tx - px
            moves = [(np.sign(dy).item(), 0)] * abs(dy) + [(0, np.sign(dx).item())] * abs(dx)
            rng.shuffle(moves)
            for sy, sx in moves:
                py, px = py + sy, px + sx
                if (py, px) in seen:
                    cut = seen[py, px]
                else:
                    cut = min(seen.get(point, len(path)) for point in
                              ((py+1, px), (py-1, px), (py, px+1), (py, px-1)))
                while len(path) > cut + 1:
                    del seen[path.pop()]
                if path[-1] != (py, px):
                    seen[py, px] = len(path)
                    path.append((py, px))
                if not land[py, px]:
                    return path
        return []

    candidates = []
    score = np.where(cells, np.minimum(cost, 145.) * np.sqrt(field), 0.)
    for y in range(0, r, 12):
        for x in range(0, c, 12):
            patch = score[y:y+12, x:x+12]
            if patch.max() > 0:
                a, b = np.unravel_index(patch.argmax(), patch.shape)
                candidates.append((float(patch[a, b]), y + int(a), x + int(b)))
    blocked = np.zeros((h, w), dtype=bool)
    count = 0
    for _, y, x in sorted(candidates, reverse=True):
        path = trace(y, x)
        if len(path) < 42 or any(blocked[py, px] for py, px in path):
            continue
        yy, xx = np.asarray(path).T
        data[yy, xx] = np.linspace(3, min(10, 4 + len(path) // 58), len(path)).astype('uint8')
        data[yy[0], xx[0]] = 0
        for py, px in path:
            blocked[max(0, py-7):py+8, max(0, px-7):px+8] = True
        count += 1
        if count >= max(6, int(land.sum()) // 16500):
            break
    return data


def _rivers(folder: Path, height: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    rivers = _river_network(height, rng)
    palette = [(0, 255, 0), (255, 0, 0), (255, 252, 0)]
    palette += [(0, g, 255) for g in (225, 200, 150, 100, 0)]
    palette += [(0, 0, b) for b in (225, 200, 150, 100)]
    palette += [(0, 85, 0), (0, 125, 0), (0, 158, 0), (24, 206, 0)]
    palette += [(2, 0, 1)] * (254 - len(palette)) + [(255, 0, 128), (255, 255, 255)]
    im = Image.fromarray(rivers)
    im.putpalette(bytes(component for rgb in palette for component in rgb))
    im.save(folder / 'rivers.png', bits=8)
    return rivers


def _empty_roads(gfx: Path) -> None:
    """Version 4 Jomini spline network with no imported waypoints or routes."""
    root = gfx / 'spline_network'
    root.mkdir(exist_ok=True)
    # Token IDs: assignment 1, open/close 3/4, 32-bit integer 12.
    with (root / 'spline_network.splnet').open('wb') as stream:
        stream.write(struct.pack('<HHHI', 0xee, 1, 12, 4))
        stream.write(struct.pack('<HHH', 0x45a, 1, 3))
        stream.write(struct.pack('<HI', 12, 0) * 3)
        stream.write(struct.pack('<H', 4))
        for table in (0x5f4, 0x5f5, 0x5f6):
            stream.write(struct.pack('<HHHH', table, 1, 3, 4))


def _u8(data: np.ndarray) -> np.ndarray:
    return np.clip(data, 0, 255).astype(np.uint8)


def _smooth(mask: np.ndarray, radius: float) -> np.ndarray:
    src = Image.fromarray(_u8(mask * 255.))
    return np.asarray(src.filter(ImageFilter.GaussianBlur(radius)), dtype=np.float32) / 255


def _noise(rng: np.random.Generator, shape: tuple[int, int], scale: int) -> np.ndarray:
    h, w = shape
    grid = rng.standard_normal((max(2, h // scale), max(2, w // scale)), dtype=np.float32)
    return np.asarray(Image.fromarray(grid).resize((w, h), Image.Resampling.BICUBIC))


def _dds(path: Path, rgba: np.ndarray, *, scale=1, mipmaps=True, opaque=False) -> None:
    """Write BC1/BC3 DDS with a complete mip chain, including 1x1."""
    im = Image.fromarray(_u8(rgba)).convert('RGBA')
    if scale != 1:
        im = im.resize((im.width // scale, im.height // scale), Image.Resampling.BILINEAR)
    header = bytearray()
    levels = []
    while True:
        # Tiny tail mip levels still occupy one block.
        stream = io.BytesIO()
        im.save(stream, format='DDS', pixel_format='DXT1' if opaque else 'DXT5')
        buf = stream.getvalue()
        if not header:
            header = bytearray(buf[:128])
        levels.append(buf[128:])
        if not mipmaps or im.size == (1, 1):
            break
        im = im.resize((max(1, im.width // 2), max(1, im.height // 2)), Image.Resampling.BOX)
    struct.pack_into('<I', header, 8, 0x81007 | (0x20000 if len(levels) > 1 else 0))
    struct.pack_into('<I', header, 20, len(levels[0]))
    struct.pack_into('<I', header, 28, len(levels))
    struct.pack_into('<I', header, 88, 0)
    struct.pack_into('<I', header, 108, 0x401008 if len(levels) > 1 else 0x1000)
    with path.open('wb') as output:
        output.write(header)
        output.writelines(levels)

# CK3 1.21.2 gfx/map/terrain/materials.settings mask IDs in texture-array order.
# Only names and indices are referenced; diffuse, normal and material files stay in CK3.
_LEGACY = """
drought drought_cracks flood summer_grass winter_effect _debug
beach_02 beach_02_mediterranean beach_02_pebbles coastline_cliff_desert coastline_cliff_grey
desert_01 desert_02 desert_cracked desert_flat_01 desert_rocky desert_wavy_01 desert_wavy_01_larger
drylands_01 drylands_01_cracked drylands_01_grassy farm_paddy_01 farmland_01 floodplains_01
forest_jungle_01 forest_leaf_01 forest_pine_01 forestfloor hills_01 hills_01_rocks
hills_01_rocks_medi hills_01_rocks_small india_farmlands medi_dry_mud medi_farmlands
medi_grass_01 medi_lumpy_grass medi_noisy_grass mud_wet_01 northern_plains_01 oasis
plains_01 plains_01_dry plains_01_dry_mud plains_01_noisy plains_01_rough snow
steppe_bushes steppe_grass steppe_rocks wetlands_02 wetlands_02_mud
central_mountain central_lowlands_02 central_lowlands_03
""".split()
_GENERATED = [
    f'gen_{climate}_{surface}'
    for climate in ('tropical', 'central', 'steppe', 'desert', 'drylands', 'northern', 'mediterranean')
    for surface in ('base', 'lowlands', 'lowlands_02', 'lowlands_03', 'lowlands_04',
                    'hills', 'mountain', 'mountain_transition')
    if surface != 'lowlands_04' or climate == 'desert'
]


def _materials(folder: Path, height: np.ndarray, realms: np.ndarray, noise: np.ndarray,
               shore: np.ndarray, snow: np.ndarray, rough: np.ndarray) -> int:
    """Blend biome, topography and coastline weights, keeping up to four per texel."""
    h, w = height.shape
    folder.mkdir(parents=True, exist_ok=True)
    (folder / 'settings.terrain').write_text(
        f'detail_tile_factor = {w / 9216 * 337.5:.6f}\n'
        'detail_tile_offset_x = 0\ndetail_tile_offset_y = 0\ndetail_blend_range = 0.25\n'
        'normal_height_scale = 0.8\nskirt_height_factor = 0.1\nnormal_step_size = 1.6\n',
        encoding='ascii')
    indices = np.full((h, w, 4), 255, dtype='uint8')
    scores = np.zeros((h, w, 4), dtype=np.float32)
    names = _LEGACY + _GENERATED

    def layer(name: str, field: np.ndarray) -> None:
        idx = names.index(name)
        # Insert a single geographically sparse layer without an H x W x 105 array.
        y, x = np.nonzero(field > scores[:, :, -1])
        rank = np.full(len(y), idx, dtype=np.uint8)
        weight = field[y, x]
        for k in range(4):
            prev, slot = scores[y, x, k], indices[y, x, k]
            above = weight > prev
            scores[y, x, k] = np.where(above, weight, prev)
            indices[y, x, k] = np.where(above, rank, slot)
            weight, rank = np.where(above, prev, weight), np.where(above, slot, rank)

    land = height >= LAND
    # Each realm can contribute on both sides of a political boundary.
    for i, (first, second) in enumerate((
        ('gen_northern_lowlands', 'plains_01_rough'),
        ('forest_pine_01', 'gen_northern_lowlands_03'),
        ('northern_plains_01', 'gen_northern_mountain_transition'),
        ('farmland_01', 'plains_01'),
        ('wetlands_02', 'farm_paddy_01'),
        ('medi_grass_01', 'gen_mediterranean_lowlands_03'),
        ('drylands_01_grassy', 'desert_rocky'),
        ('forest_leaf_01', 'gen_central_lowlands_02'),
    ), 1):
        influence = _smooth(realms == i, 24.) * land
        if influence.any():
            strength = np.clip(0.54 + 0.35 * noise, 0, 1)
            layer(first, influence * strength)
            layer(second, influence * (1 - strength))
    layer('beach_02', np.where(land, np.clip(shore * 2.9 - .74, 0, 1), 1.))
    layer('hills_01_rocks', rough * (1.2 - snow) * land)
    layer('gen_central_mountain', np.clip((height - 10200 + noise * 1250) / 4200, 0, 1) * land)
    layer('snow', snow * 3 * land)
    totals = scores.sum(axis=2, keepdims=True)
    if np.any(totals <= 0):
        raise ValueError('Missing terrain classification')
    normalized = scores * (255 / totals)
    weights = normalized.astype(np.uint8)
    weights[:, :, 0] += (255 - weights.sum(axis=2)).astype(np.uint8)
    indices[weights == 0] = 255
    Image.fromarray(indices).save(folder / 'detail_index.tga')
    Image.fromarray(weights).save(folder / 'detail_intensity.tga')
    # Recreate all editable masks, including zero-valued layers. Otherwise
    # the map editor merges in inherited full-size vanilla masks on repack.
    for subdir in ('masks', 'masks_gen'):
        (folder / subdir).mkdir(exist_ok=True)
    blank = io.BytesIO()
    Image.new('L', (w, h)).save(blank, format='PNG')
    used = set(np.unique(indices)) - {255}
    for idx, name in enumerate(names):
        subdir = 'masks' if idx < len(_LEGACY) else 'masks_gen'
        dest = folder / subdir / (name + '_mask.png')
        if idx not in used:
            dest.write_bytes(blank.getvalue())
        else:
            values = np.where(indices == idx, weights, 0).sum(axis=2, dtype='uint8')
            Image.fromarray(values).save(dest)
    return len(used)


def _paint(gfx: Path, height: np.ndarray, realms: np.ndarray, rivers: np.ndarray,
           rng: np.random.Generator) -> int:
    """Produce geography-specific albedo, water, snow and parchment textures."""
    h, w = height.shape
    altitude = height.astype(np.float32)
    land = height >= LAND
    offshore = _smooth(~land, 4)
    shallows = np.minimum(altitude / LAND, 1)
    dy, dx = np.gradient(altitude)
    rough = np.clip(np.hypot(dy, dx) / 760 + (altitude - 7500) / 5400, 0, 1)
    y, x = np.ogrid[:h, :w]
    climate = _noise(rng, height.shape, 29) * .57 + _noise(rng, height.shape, 9) * .25
    grain = rng.standard_normal(height.shape, dtype=np.float32)
    detail = climate + .17 * _noise(rng, height.shape, 3) + grain * .05
    winter = np.clip(1.13 - 2 * y.astype(np.float32) / h + detail * .07, 0, 1)
    snow = np.clip((altitude + 6000 * winter + 1950 * detail - 17000) / 4400, 0, 1)
    layers = _materials(gfx / 'terrain', altitude, realms, detail, offshore, snow, rough)
    for child in ('textures', 'water', 'surround_map', 'terrain/flat_maps'):
        (gfx / child).mkdir(exist_ok=True)
    rgb = np.array([(127, 127, 127), (123, 131, 125), (113, 121, 111), (128, 131, 138),
                    (139, 137, 115), (118, 131, 118), (139, 131, 114), (153, 135, 109),
                    (125, 126, 111)], dtype=np.float32)
    tint = rgb[realms]
    tint = np.asarray(Image.fromarray(_u8(tint)).filter(ImageFilter.GaussianBlur(31)), dtype=np.float32)
    tint = tint + (climate * 8 + grain * 1.3 + 4 * rough + 9 * snow)[..., None]
    _dds(gfx / 'terrain/colormap.dds', np.dstack((tint, 255 - 38 * rough)))
    _dds(gfx / 'textures/snow_mask.dds', np.dstack((
        winter * 255 * land, 90 + 24 * detail, 71 + 67 * rough, 172 + 35 * detail)), scale=2)
    water = gfx / 'water'
    sea = np.dstack((22 + 50 * shallows, 46 + 49 * shallows, 58 + 37 * shallows))
    sea = sea + (climate * 4)[..., None]
    _dds(water / 'watercolor_rgb_waterspec_a.dds', np.dstack((sea, 55 + 53 * (1 - shallows))), scale=2)
    fy, fx = np.gradient(_noise(rng, height.shape, 54))
    _dds(water / 'flowmap.dds', np.dstack((
        128 + fy * 540, 128 - fx * 540, 255 - 25 * shallows, 248 * land)), scale=2)
    foam = np.clip(1 - abs(offshore - .5) * 2, 0, 1)
    _dds(water / 'foam_map.dds', np.dstack((
        10 + 100 * foam, 245 * foam, 140 + 8 * climate, np.full_like(foam, 255))), scale=2)
    rim = np.minimum(np.minimum(x, w - x - 1), np.minimum(y, h - y - 1))
    fog = np.clip(1 - rim / (h * .04), 0, 1)
    _dds(gfx / 'surround_map/surround_mask.dds', np.dstack((
        150 * fog, 255 * fog, 255 * fog)), scale=2, opaque=True)
    _dds(gfx / 'surround_map/surround_fade.dds',
         np.full((h // 8, w // 8, 3), (255, 255, 0), dtype=np.uint8))

    # A shaded-relief chart, tuned for the reduced contrast of the political
    # overlay. Nested contours on the ocean side distinguish even small coves.
    ink = np.zeros_like(detail)
    for radius, level in ((1, .40), (5, .26), (12, .22), (23, .18)):
        distance = _smooth(land, radius)
        ink += np.exp(-((distance - level) * (9 + radius * 1.7)) ** 2) * (1 if radius == 1 else .42)
    relief = np.tanh((dx + dy) / 680)
    hatch = np.sin((x + y * .55 + 4.5 * climate) * 2.3)
    paint = grain * 4 + detail * 7 - fog * 16
    paint += np.where(land, relief * 23 + snow * 26 - rough * (12 + 7 * hatch), shallows * 20)
    paint -= 75 * ink + 42 * (rivers <= 15)
    variants = (
        ('flatmap', (179, 165, 132), (86, 105, 102)),
        ('flatmap_tgp', (184, 181, 155), (99, 112, 113)),
        ('titus_flatmap_newsletter', (176, 157, 128), (116, 102, 84)),
    )
    for name, earth, ocean in variants:
        base = np.where(land[..., None], np.array(earth, 'f'), np.array(ocean, 'f'))
        _dds(gfx / 'terrain/flat_maps' / (name + '.dds'), base + paint[..., None],
             mipmaps=False, opaque=True)
    return layers


def build_terrain(out: Path, height: np.ndarray, realm_map: np.ndarray | None = None,
                  *, seed: int = 1711066) -> dict:
    """Build terrain in the mod root. Coordinates are image [y, x], north first."""
    if height.ndim != 2 or height.dtype != np.uint16 or any(s % 1024 for s in height.shape):
        raise ValueError('Expected a grayscale uint16 array with dimensions divisible by 1024')
    if realm_map is None:
        realm_map = np.where(height >= LAND, 1, 0).astype('uint8')
    if (realm_map.shape != height.shape or realm_map.dtype != np.uint8 or realm_map.max() > 8
            or not np.array_equal(realm_map > 0, height >= LAND)):
        raise ValueError('Realm IDs must be 1–8 on land and 0 at sea')
    data, gfx = Path(out) / 'map_data', Path(out) / 'gfx/map'
    data.mkdir(parents=True, exist_ok=True)
    gfx.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(seed)
    packed_size = _heightmaps(data, height)
    rivers = _rivers(data, height, rng)
    layers = _paint(gfx, height, realm_map, rivers, rng)
    _empty_roads(gfx)
    return dict(packed_size=packed_size, rivers=int((rivers == 0).sum()),
                river_pixels=int((rivers <= 15).sum()), material_count=layers)


def verify_terrain(out: Path) -> dict:
    """Independently read generated files and check runtime addressing and masks."""
    import re

    def check(valid, label):
        if not valid:
            raise ValueError(f'Tidefall map verification failed: {label}')

    data, gfx = Path(out) / 'map_data', Path(out) / 'gfx/map'
    config = (data / 'heightmap.heightmap').read_text(encoding='ascii')
    src = np.asarray(Image.open(data / 'heightmap.png'))
    h, w = src.shape[0] // 2, src.shape[1] // 2
    check(src.dtype == np.uint16 and f'original_heightmap_size={{ {w*2} {h*2} }}' in config,
          'heightmap size or precision')
    offsets = [int(o) for o in re.findall(r'\{\s*0\s+(\d+)\s*\}', config.split('level_offsets=')[1].splitlines()[0])]
    packed = np.asarray(Image.open(data / 'packed_heightmap.png'))[::-1]
    ind = np.asarray(Image.open(data / 'indirection_heightmap.png'))
    check(ind.shape == (h // 32, w // 32, 4) and len(offsets) == 5, 'indirection geometry')
    for y, x in np.ndindex(ind.shape[:2]):
        u, v, stride, level = map(int, ind[y, x])
        check(level in (0, 4) and stride == 1 << level, 'unexpected compression')
        size = 64 // stride + 1
        left, base = u * size, offsets[level] + v * size
        tile = packed[base:base+size, left:left+size]
        expected = src[64*y:64*(y+1), 64*x:64*(x+1)]
        check(tile.shape == (size, size), f'tile bounds {x} {y}')
        check((not expected.any() and not tile.any()) if level == 4
              else np.array_equal(expected, tile[:64, :64][::-1]), f'height tile {x} {y}')

    river_image = Image.open(data / 'rivers.png')
    rivers = np.asarray(river_image)
    check(river_image.mode == 'P' and river_image.size == (w, h)
          and len(river_image.getpalette()) == 768, 'river palette')
    land = src[::2, ::2] >= LAND
    check(np.array_equal(land[rivers >= 254], rivers[rivers >= 254] == 255), 'water classification')
    unvisited = set(map(tuple, np.argwhere(rivers < 16)))
    count = 0
    while unvisited:
        stack = [unvisited.pop()]
        sources = mouths = endpoints = 0
        while stack:
            y, x = stack.pop()
            neighbors = [(a, b) for a, b in ((y+1, x), (y-1, x), (y, x+1), (y, x-1))
                         if 0 <= a < h and 0 <= b < w and rivers[a, b] < 16]
            check(1 <= len(neighbors) <= 2, f'river junction {x} {y}')
            if len(neighbors) == 1:
                sources += int(rivers[y, x] == 0 and land[y, x])
                mouths += int(not land[y, x])
                endpoints += 1
            else:
                check(rivers[y, x] >= 3 and land[y, x], f'invalid river segment {x} {y}')
            for point in neighbors:
                if point in unvisited:
                    unvisited.remove(point)
                    stack.append(point)
        check(sources == mouths == 1 and endpoints == 2, 'river endpoints')
        count += 1

    folder = gfx / 'terrain'
    idx = np.asarray(Image.open(folder / 'detail_index.tga'))
    weights = np.asarray(Image.open(folder / 'detail_intensity.tga'))
    check(idx.shape == weights.shape == (h, w, 4) and np.all(weights.sum(axis=2) == 255), 'material weights')
    check(np.array_equal(idx == 255, weights == 0), 'unused material channels')
    names = _LEGACY + _GENERATED
    used = set(np.unique(idx)) - {255}
    check(all(i < len(names) for i in used), 'material index')
    for i, name in enumerate(names):
        subdir = 'masks' if i < len(_LEGACY) else 'masks_gen'
        with Image.open(folder / subdir / (name + '_mask.png')) as mask:
            check(mask.mode == 'L' and mask.size == (w, h), f'mask format {name}')
            if i in used:
                check(np.array_equal(np.asarray(mask), np.where(idx == i, weights, 0).sum(2, dtype=np.uint8)),
                      f'mask weights {name}')
    maps = ('terrain/colormap', 'terrain/flat_maps/flatmap', 'terrain/flat_maps/flatmap_tgp',
            'terrain/flat_maps/titus_flatmap_newsletter', 'water/flowmap', 'water/foam_map',
            'water/watercolor_rgb_waterspec_a', 'textures/snow_mask',
            'surround_map/surround_mask', 'surround_map/surround_fade')
    for name in maps:
        dest = gfx / (name + '.dds')
        with dest.open('rb') as stream:
            header = stream.read(128)
        dy, dx = struct.unpack_from('<II', header, 12)
        levels = struct.unpack_from('<I', header, 28)[0]
        block = {b'DXT1': 8, b'DXT5': 16}[header[84:88]]
        check(header[:4] == b'DDS ' and 0 < levels <= max(dx, dy).bit_length(), name)
        total = sum(((max(1, dx >> i) + 3) // 4) * ((max(1, dy >> i) + 3) // 4)
                    for i in range(levels))
        check(dest.stat().st_size == 128 + total * block, f'DDS mip chain {name}')
    return dict(height_pixels=src.size, rivers=count, masks=len(names),
                material_count=len(used), dds=len(maps))


if __name__ == '__main__':
    import argparse

    parser = argparse.ArgumentParser(description='Validate a generated Tidefall terrain set.')
    parser.add_argument('mod_root', type=Path)
    print(verify_terrain(parser.parse_args().mod_root))
