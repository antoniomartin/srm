/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import * as XLSX from 'xlsx';
import { buildDemoDataset } from '../src/data/demoDataset';
import { buildExcelWorkbook } from '../src/utils/excel';

const dataset = buildDemoDataset();
const wb = buildExcelWorkbook(
  dataset.empresas,
  dataset.contactos,
  dataset.interacciones,
  dataset.relaciones,
  dataset.documentos
);

const outPath = path.join(process.cwd(), 'srm_datos_muestra.xlsx');
const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
fs.writeFileSync(outPath, buffer);

const verifyWb = XLSX.read(fs.readFileSync(outPath), { type: 'buffer' });
const summary = verifyWb.SheetNames.map((name) => {
  const rows = XLSX.utils.sheet_to_json(verifyWb.Sheets[name], { defval: '' });
  return { sheet: name, rows: rows.length };
});

console.log('Generated:', outPath, 'bytes:', fs.statSync(outPath).size);
console.log(JSON.stringify(summary, null, 2));
