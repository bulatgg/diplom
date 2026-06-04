const fs = require('node:fs/promises');
const path = require('node:path');

const INPUT_PATH = path.join(process.cwd(), 'exports', 'exercisedb', 'exercisedb-translated.csv');
const OUTPUT_PATH = path.join(process.cwd(), 'src', 'data', 'exercisedb-translations.ts');

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let insideQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const nextChar = text[index + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        cell += '"';
        index += 1;
      } else {
        insideQuotes = !insideQuotes;
      }
      continue;
    }

    if (char === ',' && !insideQuotes) {
      row.push(cell);
      cell = '';
      continue;
    }

    if ((char === '\n' || char === '\r') && !insideQuotes) {
      if (char === '\r' && nextChar === '\n') {
        index += 1;
      }

      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      continue;
    }

    cell += char;
  }

  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((item) => item.some((value) => value.trim().length > 0));
}

function cleanHeader(value) {
  return value.replace(/\uFEFF/g, '').replace(/"/g, '').trim();
}

function normalize(value) {
  return value.trim().toLocaleLowerCase('en-US').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function splitList(value) {
  return value
    .split(';')
    .map((item) => item.trim())
    .filter(Boolean);
}

function getInstructionColumns(headers) {
  return headers
    .map((header, index) => ({ header, index }))
    .filter((item) => /^ruInstruction\d+$/.test(item.header))
    .sort((first, second) => Number(first.header.replace('ruInstruction', '')) - Number(second.header.replace('ruInstruction', '')));
}

function toRecord(headers, row) {
  return headers.reduce((record, header, index) => {
    record[header] = row[index]?.trim() ?? '';
    return record;
  }, {});
}

async function main() {
  const csvText = await fs.readFile(INPUT_PATH, 'utf8');
  const rows = parseCsv(csvText);
  const headers = rows[0].map(cleanHeader);
  const instructionColumns = getInstructionColumns(headers);
  const translations = {};

  for (const row of rows.slice(1)) {
    const record = toRecord(headers, row);
    const id = record.id;
    const originalName = record.originalName;

    if (!id || !originalName) {
      continue;
    }

    const instructions = instructionColumns
      .map((column) => record[column.header])
      .filter((value) => value && value.trim().length > 0);

    translations[id] = {
      originalName,
      normalizedOriginalName: normalize(originalName),
      name: record.ruName || undefined,
      bodyPart: record.ruBodyPart || undefined,
      target: record.ruTarget || undefined,
      equipment: record.ruEquipment || undefined,
      secondaryMuscles: record.ruSecondaryMuscles ? splitList(record.ruSecondaryMuscles) : undefined,
      overview: record.ruOverview || undefined,
      instructions: instructions.length ? instructions : undefined,
      gifUrl: record.gifUrl || undefined,
      imageUrl: record.imageUrl || undefined,
      videoUrl: record.videoUrl || undefined,
    };
  }

  const content = `export type ExerciseDbTranslation = {
  originalName: string;
  normalizedOriginalName: string;
  name?: string;
  bodyPart?: string;
  target?: string;
  equipment?: string;
  secondaryMuscles?: string[];
  overview?: string;
  instructions?: string[];
  gifUrl?: string;
  imageUrl?: string;
  videoUrl?: string;
};

export const exerciseDbTranslations: Record<string, ExerciseDbTranslation> = ${JSON.stringify(translations, null, 2)};
`;

  await fs.writeFile(OUTPUT_PATH, content, 'utf8');
  console.log(`Saved ${Object.keys(translations).length} translations`);
  console.log(OUTPUT_PATH);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
