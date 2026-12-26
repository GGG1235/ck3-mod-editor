// Binary assets are safe to copy byte-for-byte, never through the text editor.
const textExtensions = new Set([
  'txt', 'mod', 'yml', 'yaml', 'asset', 'gui', 'gfx', 'info', 'csv', 'shader',
  'fxh', 'fx', 'json', 'settings', 'dlc', 'meta', 'ini', 'lua', 'xml', 'md',
  'font', 'fnt', 'particle2', 'editordata', 'map', 'log', 'obj', 'mtl', 'skin',
]);

export function isTextFile(file: string): boolean {
  return textExtensions.has(file.split('.').pop()?.toLowerCase() ?? '');
}

export function isScriptFile(file: string): boolean {
  return /\.(txt|mod|ya?ml|asset|gui|gfx)$/i.test(file);
}
