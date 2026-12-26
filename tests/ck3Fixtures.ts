import { it } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CK3_INSTALL_PATH, deriveDefaultWorkshopDirectory, resolveProjectRoot } from '../src/electron/settings';
import type { AppSettings } from '../src/shared/types';

// loadSettings() creates missing settings. Fixture discovery must be read-only.
function readLocalPaths(): Partial<AppSettings> {
  const file = path.join(resolveProjectRoot(), '.appdata', 'settings.json');
  if (!fs.existsSync(file)) return {};
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) ?? {};
  } catch (error) {
    console.warn('Cannot read optional CK3 fixture settings', error);
    return {};
  }
}

const local = readLocalPaths();
const install = typeof local.ck3InstallPath === 'string' && local.ck3InstallPath.trim() || DEFAULT_CK3_INSTALL_PATH;
export const CK3_GAME_DIR = process.env.CK3_GAME_DIR?.trim() || path.join(install, 'game');
export const CK3_WORKSHOP_DIR = process.env.CK3_WORKSHOP_DIR?.trim()
  || (typeof local.workshopDirectory === 'string' && local.workshopDirectory.trim())
  || deriveDefaultWorkshopDirectory(install);

function fixtureTest(root: string) {
  return (name: string, rel: string, run: (file: string, rel: string) => void) => {
    const file = path.resolve(root, rel);
    const skip = fs.statSync(file, { throwIfNoEntry: false })?.isFile() ? false : 'Missing CK3 fixture ' + rel;
    it(name, { skip }, () => run(file, rel));
  };
}

export const itWithGameFile = fixtureTest(CK3_GAME_DIR);
export const itWithWorkshopFile = fixtureTest(CK3_WORKSHOP_DIR);
