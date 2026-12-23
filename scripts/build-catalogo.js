/**
 * build-catalogo.js
 * Genera js/catalogo.js (script clásico sin ES modules) a partir de js/products.js.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const sourcePath = path.join(ROOT, 'js', 'products.js');
const targetPath = path.join(ROOT, 'js', 'catalogo.js');

const source = fs.readFileSync(sourcePath, 'utf8').replace(/\r\n/g, '\n');
const output = '// Generado con node scripts/build-catalogo.js\n' +
  source.replace(/^export const /gm, 'const ');

fs.writeFileSync(targetPath, output, 'utf8');
console.log('✓ js/catalogo.js generado exitosamente (' + (Buffer.byteLength(output) / 1024).toFixed(1) + ' KB)');
