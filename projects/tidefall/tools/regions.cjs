'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { parseClausewitz } = require('../../../dist-electron/core/index.js');

// Historic regions stay empty. Crafting material regions are physical sources:
// an expensive weapon needs at least one horn, shell or bone inlay in every port.
const inlays = {
  material_hsb_seashell: ['mist','dusk','glass','reed'],
  material_hsb_deer_antler: ['pine','frost','dawn'],
  material_hsb_camel_bone: ['salt'],
};
module.exports = ({ game, put, realms, positions }) => {
  const dir = path.join(game, 'map_data', 'geographical_regions');
  const local = new Set(['graphical_western', 'entrepot_counties_region', 'world_tf']);
  const regions = new Map();
  for (const file of fs.readdirSync(dir).filter(f => /\.txt$/i.test(f)).sort()) {
    const { ast, errors } = parseClausewitz(fs.readFileSync(path.join(dir, file), 'utf8'));
    if (errors.length) throw new Error(file + ' - ' + errors[0].message);
    for (const entry of ast.statements) {
      if (entry.kind !== 'assignment' || entry.value.kind !== 'block') continue;
      const id = entry.key;
      if (local.has(id) || id.startsWith('tf_coast_')) continue;
      const generates = entry.value.statements.some(field =>
        field.kind === 'assignment' && field.key === 'generate_prosperity_modifiers' &&
        field.value.kind === 'scalar' && field.value.value === 'yes');
      regions.set(id, generates || regions.get(id) || false);
    }
  }
  const inlaySources = new Map();
  const sources = new Set();
  for (const [region, countries] of Object.entries(inlays)) {
    if (!regions.has(region)) throw new Error('Unknown CK3 inlay region '+region);
    const provinces = countries.flatMap(id => {
      const {index} = realms.find(realm => realm.id === id);
      return positions.slice(index*64, index*64+64).map(p=>p.id);
    });
    for (const id of provinces) {
      if (!Number.isInteger(id) || id < 1 || id > 512 || sources.has(id)) throw new Error('Unexpected inlay source '+id);
      sources.add(id);
    }
    inlaySources.set(region, provinces.join(' '));
  }
  if (sources.size !== 512) throw new Error('Every land province needs an inlay material');
  const lines = [...regions.keys()].sort().map(id => {
    const flag = regions.get(id) ? ' generate_prosperity_modifiers = yes' : '';
    const material = inlaySources.has(id) ? inlaySources.get(id)+' ' : '';
    return id + ' = { provinces = { ' + material + '}' + flag + ' }';
  });
  put('map_data/geographical_regions/tf_compat.txt', lines.join('\n') + '\n');
  return regions.size;
};
