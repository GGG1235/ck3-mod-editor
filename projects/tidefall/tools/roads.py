"""Plan trade roads and emit CK3 1.21.2's v4 terrain-following dirt-road splines.

Run after world.py, before packaging. Only work/roads is written. See the installed
common/roads/road_types/_road_types.info and the CK3 roads modding notes:
https://store.steampowered.com/app/1158310/Crusader_Kings_III?announce_gid=746069122013463406
"""
from __future__ import annotations

from collections import Counter, defaultdict
from heapq import heappop, heappush
from itertools import pairwise
import json
from math import dist, hypot
from pathlib import Path
import re
import struct

import numpy as np

WORK = Path(__file__).resolve().parents[1] / 'work'
MARKETS = range(1, 513, 16)
LAND_COUNT = 512
ROAD_FILE = 'common/roads/road_types/tf_routes.txt'
NETWORK_FILE = 'gfx/map/spline_network/spline_network.splnet'


def borders(provinces):
    """Cardinal contacts only. Cross-corner travel must never create a road."""
    edges = Counter()
    for grid in (provinces, provinces.T):
        a, b = grid[:, :-1], grid[:, 1:]
        on_edge = (a != b) & (a > 0) & (b > 0) & (a <= LAND_COUNT) & (b <= LAND_COUNT)
        edges.update(tuple(sorted((int(u), int(v)))) for u, v in zip(a[on_edge], b[on_edge]))
    return edges


def market(province):
    return 1 + ((province - 1) // 16) * 16


def kingdom(province):
    return (province - 1) // 64


def plan(edges, centers, height):
    """One commercial link per pair of bordering duchies, including national frontiers."""
    graph = defaultdict(dict)
    pairs = set()
    for (a, b), contact in edges.items():
        # Favor long common borders and passes, rather than short mountain crossings.
        altitude = max(int(height[centers[a]]), int(height[centers[b]]))
        length = dist(centers[a], centers[b])
        cost = length * (1 + max(0, altitude - 7500) / 13500) + 150 / contact
        graph[a][b] = graph[b][a] = cost
        if market(a) != market(b):
            pairs.add((market(a), market(b)))
    for start, end in sorted(pairs):
        frontier = [(0, (start,))]
        reached = set()
        while frontier:
            d, route = heappop(frontier)
            a = route[-1]
            if a in reached:
                continue
            if a == end:
                yield route
                break
            reached.add(a)
            for b, price in graph[a].items():
                # No foreign detour and only one crossing of the ducal border.
                if b in reached or market(b) not in (start, end) or market(b) < market(a):
                    continue
                heappush(frontier, (d + price, route + (b,)))
        else:
            raise ValueError(f'No contiguous land route from {start} to {end}')


def find_path(a, b, centers, provinces, friction):
    """A* between two building locators, confined to the incident provinces."""
    h, w = provinces.shape
    start, goal = centers[a], centers[b]
    steps = [(dy, dx, hypot(dx, dy)) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dy or dx]
    frontier = [(0., 0., start)]
    cost = {start: 0.}
    previous = {}
    while frontier:
        _, d, node = heappop(frontier)
        if node == goal:
            path = [goal]
            while path[-1] != start:
                path.append(previous[path[-1]])
            return np.asarray(path[::-1], dtype=np.float64)
        if d > cost[node]:
            continue
        y, x = node
        for dy, dx, step in steps:
            ny, nx = nxt = y + dy, x + dx
            if not (0 <= ny < h and 0 <= nx < w):
                continue
            if provinces[nxt] not in (a, b) or provinces[nxt] < provinces[node]:
                continue
            if dx and dy and (provinces[y, nx] != provinces[node] or
                              provinces[ny, x] != provinces[node] or provinces[nxt] != provinces[node]):
                continue
            nd = d + step * float(friction[nxt])
            if nd < cost.get(nxt, float('inf')):
                cost[nxt] = nd
                previous[nxt] = node
                heappush(frontier, (nd + hypot(goal[0] - ny, goal[1] - nx), nd, nxt))
    raise ValueError(f'No legal crossing at {a}–{b}')


def check_curve(points, provinces, a, b):
    """Conservatively check both straight joins and a sampled cubic interpolation."""
    p = np.pad(points, ((1, 1), (0, 0)), mode='edge')
    a0, a1, a2, a3 = [p[i:i+len(points)-1, None] for i in range(4)]
    t = np.linspace(0, 1, 41)[None, :, None]
    linear = a1 + t * (a2 - a1)
    cubic = a1 + .5 * t * (a2 - a0 + t * (2*a0 - 5*a1 + 4*a2 - a3 + t*(3*(a1 - a2) + a3 - a0)))
    for samples in (linear, cubic):
        y, x = np.rint(samples.reshape(-1, 2)).astype(int).T
        if y.min() < 0 or x.min() < 0 or y.max() >= provinces.shape[0] or x.max() >= provinces.shape[1]:
            return False
        values = provinces[y, x]
        if not np.all((values == a) | (values == b)) or np.any(values[1:] < values[:-1]):
            return False
    return True


def smooth(path, provinces, a, b):
    # Use fewer anchors in open country, more on winding coastlines and passes.
    for step in (8, 5, 3, 2, 1):
        if step == 1:
            points = path
        else:
            kernel = np.hanning(2 * step + 1)
            padded = np.pad(path, ((step, step), (0, 0)), mode='edge')
            smoothed = np.column_stack([np.convolve(v, kernel / kernel.sum(), 'valid') for v in padded.T])
            samples = np.linspace(0, len(path)-1, max(3, 2 + (len(path)-1) // step)).round().astype(int)
            points = smoothed[samples]
            points[[0, -1]] = path[[0, -1]]
        if check_curve(points, provinces, a, b):
            return points
    raise ValueError(f'Unable to smooth {a}–{b} without leaving its provinces')


# Clausewitz v4 contains three counted lists: control points, splines, and
# strips keyed by endpoints. Dirt roads have type 0; the low six bits stay clear.
def strip_id(a, b):
    return (max(a, b) * 100 << 35) | (min(a, b) * 100 << 6)


def serialize(nodes, splines, strips):
    buf = bytearray()

    def add(fmt, *items):
        buf.extend(struct.pack('<' + fmt, *items))

    add('HHHI', 0xee, 1, 12, 4)
    add('HHH', 0x45a, 1, 3)
    for table in (nodes, splines, strips):
        add('HI', 12, len(table))
    add('H', 4)
    add('HHH', 0x5f4, 1, 3)
    for key, (x, z) in sorted(nodes.items()):
        add('HHHHI', 3, 11, 1, 20, key)
        add('HHH', 0x4c, 1, 3)
        add('HfHfHH', 13, x, 13, z, 4, 4)
    add('H', 4)
    for tag, values, field, scalar, fmt in (
        (0x5f5, splines, 0x5f7, 20, 'I'),
        (0x5f6, strips, 0x5f5, 668, 'Q'),
    ):
        add('HHH', tag, 1, 3)
        for key, refs in sorted(values.items()):
            add('HHHHQ', 3, 11, 1, 668, key)
            add('HHH', field, 1, 3)
            for ref in refs:
                add('H' + fmt, scalar, ref)
            add('HH', 4, 4)
        add('H', 4)
    return bytes(buf)


def generate(out, provinces, height, centers):
    edges = borders(provinces)
    paths = list(plan(edges, centers, height))
    lines = []
    for route in paths:
        src, dst = route[0], route[-1]
        tier = 1 if kingdom(src) != kingdom(dst) else (3 if src % 64 == 1 else 2)
        lines.append(f'tf_route_{src}_{dst} = {{\n\ttier = {tier}\n\tspline_asset_id = 0\n'
                     '\tprovinces = { ' + ' '.join(map(str, route)) + ' }\n}')
    file = out / ROAD_FILE
    file.parent.mkdir(exist_ok=True, parents=True)
    file.write_text('\n\n'.join(lines) + '\n', encoding='utf-8-sig')
    dy, dx = np.gradient(height.astype('float32'))
    friction = 1 + np.hypot(dx, dy) / 780 + np.maximum(0, height.astype('float32') - 9700) / 9200
    nodes, splines, strips = {}, {}, {}
    intermediate = 1 << 28
    segments = sorted({tuple(sorted(pair)) for route in paths for pair in pairwise(route)})
    for i, (a, b) in enumerate(segments):
        path = find_path(a, b, centers, provinces, friction)
        curve = smooth(path, provinces, a, b)
        ids = [a * 100, *range(intermediate, intermediate + len(curve)-2), b * 100]
        for key, (y, x) in zip(ids, curve):
            nodes[key] = (float(x + .5), float(provinces.shape[0] - y - .5))
        intermediate += len(curve)-2
        key = i << 8
        splines[key] = ids
        strips[strip_id(a, b)] = [key]
    network = out / NETWORK_FILE
    network.parent.mkdir(exist_ok=True, parents=True)
    network.write_bytes(serialize(nodes, splines, strips))


def decode(file):
    """Independently read back the binary tables, including field types and counts."""
    data = file.read_bytes()
    pos = 0

    def take(fmt):
        nonlocal pos
        value, = struct.unpack_from('<' + fmt, data, pos)
        pos += struct.calcsize('<' + fmt)
        return value

    def expect(*tokens):
        for expected in tokens:
            actual = take('H')
            if actual != expected:
                raise ValueError(f'Unexpected token {actual} at {pos-2}, expected {expected}')

    expect(0xee, 1, 12)
    version = take('I')
    assert version == 4
    expect(0x45a, 1, 3)
    sizes = []
    for _ in range(3):
        expect(12)
        sizes.append(take('I'))
    expect(4)
    tables = []
    for count, tag, key_type, field, value_type in zip(
        sizes, (0x5f4, 0x5f5, 0x5f6), (20, 668, 668),
        (0x4c, 0x5f7, 0x5f5), (13, 20, 668)
    ):
        table = {}
        types = {13: 'f', 20: 'I', 668: 'Q'}
        expect(tag, 1, 3)
        for _ in range(count):
            expect(3, 11, 1, key_type)
            key = take(types[key_type])
            assert key not in table
            expect(field, 1, 3)
            refs = []
            while struct.unpack_from('<H', data, pos)[0] != 4:
                expect(value_type)
                refs.append(take(types[value_type]))
            expect(4, 4)
            table[key] = refs
        expect(4)
        tables.append(table)
    assert pos == len(data)
    return tables


def verify(out, provinces, centers):
    script = (out / ROAD_FILE).read_text(encoding='utf-8-sig')
    routes = [list(map(int, s.split())) for s in re.findall(r'provinces\s*=\s*\{([\d\s]+)\}', script)]
    edges = borders(provinces)
    pairs = {(market(a), market(b)) for a, b in edges if market(a) != market(b)}
    assert len(routes) == len(pairs) >= 31
    assert {(r[0], r[-1]) for r in routes} == pairs
    graph = defaultdict(set)
    for a, b in pairs:
        graph[a].add(b)
        graph[b].add(a)
    for region in [set(MARKETS)] + [set(range(a, a+64, 16)) for a in range(1, 513, 64)]:
        reached = {min(region)}
        while True:
            neighbors = set.union(*(graph[a] for a in reached)) & region
            if not neighbors - reached:
                break
            reached.update(neighbors)
        assert reached == region, f'Isolated markets: {region-reached}'
    segments = {tuple(sorted(pair)) for r in routes for pair in pairwise(r)}
    assert segments <= edges.keys()
    nodes, splines, strips = decode(out / NETWORK_FILE)
    assert len(segments) == len(splines) == len(strips)
    assert {i for s in splines.values() for i in s} == nodes.keys()
    assert {i for s in strips.values() for i in s} == splines.keys()
    for key, (spline,) in strips.items():
        src, dst = (key >> 6) & 0x1fffffff, key >> 35
        ids = splines[spline]
        assert (key & 63) == 0 and src == ids[0] and dst == ids[-1]
        assert src % 100 == dst % 100 == 0
        a, b = src // 100, dst // 100
        segments.remove((a, b))
        curve = np.array([(provinces.shape[0] - .5 - z, x - .5) for x, z in map(nodes.get, ids)])
        assert tuple(curve[0]) == centers[a] and tuple(curve[-1]) == centers[b]
        assert check_curve(curve, provinces, a, b), (a, b)
    assert not segments
    frontiers = {(kingdom(a), kingdom(b)) for a, b in pairs if kingdom(a) != kingdom(b)}
    print(f'{len(routes)} roads across {len(graph)} markets and {len(frontiers)} kingdom borders, '
          f'{len(strips)} land segments, {len(nodes)} spline points verified.')


if __name__ == '__main__':
    positions = json.loads((WORK / 'positions.json').read_text(encoding='utf-8-sig'))
    centers = {p['id']: (p['y'], p['x']) for p in positions}
    with np.load(WORK / 'world.npz') as world:
        provinces, height = world['p'], world['h']
    assert all(provinces[centers[p]] == p for p in range(1, LAND_COUNT + 1))
    generate(WORK / 'roads', provinces, height, centers)
    verify(WORK / 'roads', provinces, centers)
