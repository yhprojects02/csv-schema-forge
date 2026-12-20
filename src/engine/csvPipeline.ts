export type InferredType =
  | 'email'
  | 'iso_date'
  | 'currency'
  | 'integer'
  | 'decimal'
  | 'boolean'
  | 'string';

export type ImportVerdict =
  | 'READY_TO_IMPORT'
  | 'CLEANED_WITH_WARNINGS'
  | 'QUARANTINE_REQUIRED';

export interface ColumnRule {
  index: number;
  sourceName: string;
  targetName: string;
  inferredType: InferredType;
  required: boolean;
  uniqueKey: boolean;
  trimWhitespace: boolean;
  stripCurrency: boolean;
  normalizeDateIso: boolean;
  lowercaseEmail: boolean;
  nullRatePct: number;
  distinctCount: number;
  sampleValue: string;
}

export interface CellIssue {
  rowNumber: number;
  columnName: string;
  severity: 'error' | 'warning';
  code: string;
  message: string;
  originalValue: string;
  cleanedValue: string;
}

export interface CleanedRowResult {
  rowNumber: number;
  original: string[];
  cleaned: string[];
  changedColumns: number[];
  status: 'clean' | 'cleaned' | 'quarantined';
  issues: CellIssue[];
}

export interface PipelineReport {
  delimiter: ',' | '\t' | ';';
  verdict: ImportVerdict;
  qualityScore: number;
  totalRows: number;
  cleanRows: number;
  quarantinedRows: number;
  autoFixedCells: number;
  columns: ColumnRule[];
  rows: CleanedRowResult[];
  issues: CellIssue[];
  cleanedCsv: string;
  postgresDdl: string;
  zodSchema: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DMY_SLASH_RE = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/;
const CURRENCY_RE = /^(?:RM|MYR|SGD|USD|S\$|\$)\s*-?[\d,]+(?:\.\d{1,4})?$/i;
const INT_RE = /^-?\d+$/;
const DEC_RE = /^-?\d+(?:\.\d+)?$/;
const BOOL_SET = new Set(['true', 'false', 'yes', 'no', '1', '0']);

export function toSnakeCase(input: string): string {
  const cleaned = input
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
  return cleaned || 'column';
}

export function detectDelimiter(raw: string): ',' | '\t' | ';' {
  const firstLine = raw.split(/\r?\n/).find((l) => l.trim().length > 0) || '';
  const counts: Array<{ d: ',' | '\t' | ';'; n: number }> = [
    { d: ',', n: (firstLine.match(/,/g) || []).length },
    { d: ';', n: (firstLine.match(/;/g) || []).length },
    { d: '\t', n: (firstLine.match(/\t/g) || []).length },
  ];
  counts.sort((a, b) => b.n - a.n);
  return counts[0].n > 0 ? counts[0].d : ',';
}

export function parseDelimited(
  raw: string,
  delimiter?: ',' | '\t' | ';'
): { delimiter: ',' | '\t' | ';'; headers: string[]; rows: string[][] } {
  const sep = delimiter ?? detectDelimiter(raw);
  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      if (row.some((v) => v.trim() !== '')) records.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      if (row.some((v) => v.trim() !== '')) records.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((v) => v.trim() !== '')) records.push(row);
  }

  if (records.length === 0) {
    return { delimiter: sep, headers: [], rows: [] };
  }

  const headers = records[0].map((h, idx) => h.trim() || `col_${idx + 1}`);
  const dataRows = records.slice(1).map((r) => {
    const padded = r.slice(0, headers.length);
    while (padded.length < headers.length) padded.push('');
    return padded;
  });

  return { delimiter: sep, headers, rows: dataRows };
}

function classifyColumn(sourceName: string, values: string[]): InferredType {
  const nonEmpty = values.map((v) => v.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return 'string';

  const headerLow = sourceName.toLowerCase();
  if (headerLow.includes('email') || nonEmpty.filter((v) => EMAIL_RE.test(v)).length / nonEmpty.length >= 0.6) {
    return 'email';
  }
  if (
    headerLow.includes('amount') ||
    headerLow.includes('price') ||
    headerLow.includes('fee') ||
    headerLow.includes('salary') ||
    headerLow.includes('commission') ||
    nonEmpty.some((v) => CURRENCY_RE.test(v))
  ) {
    return 'currency';
  }
  if (
    headerLow.includes('date') ||
    nonEmpty.filter((v) => ISO_DATE_RE.test(v) || DMY_SLASH_RE.test(v)).length / nonEmpty.length >= 0.6
  ) {
    return 'iso_date';
  }
  if (nonEmpty.every((v) => INT_RE.test(v))) return 'integer';
  if (nonEmpty.every((v) => DEC_RE.test(v.replace(/,/g, '')))) return 'decimal';
  if (nonEmpty.every((v) => BOOL_SET.has(v.toLowerCase()))) return 'boolean';
  return 'string';
}

export function inferColumns(headers: string[], rows: string[][]): ColumnRule[] {
  return headers.map((sourceName, index) => {
    const colVals = rows.map((r) => r[index] ?? '');
    const nonEmpty = colVals.map((v) => v.trim()).filter(Boolean);
    const inferredType = classifyColumn(sourceName, colVals);
    const targetName = toSnakeCase(sourceName);
    const isIdLike =
      index === 0 ||
      /(^|_)(id|no|code|invoice_no|doc_no|ref)$/i.test(targetName);

    return {
      index,
      sourceName,
      targetName,
      inferredType,
      required: isIdLike || inferredType === 'email' || inferredType === 'currency',
      uniqueKey: isIdLike,
      trimWhitespace: true,
      stripCurrency: inferredType === 'currency',
      normalizeDateIso: inferredType === 'iso_date',
      lowercaseEmail: inferredType === 'email',
      nullRatePct: rows.length === 0 ? 0 : Math.round(((rows.length - nonEmpty.length) / rows.length) * 100),
      distinctCount: new Set(nonEmpty).size,
      sampleValue: nonEmpty[0] || '',
    };
  });
}

function normalizeDate(val: string): { value: string; valid: boolean } {
  if (ISO_DATE_RE.test(val)) return { value: val, valid: true };
  const match = val.match(DMY_SLASH_RE);
  if (!match) return { value: val, valid: false };
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return { value: val, valid: false };
  }
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { value: iso, valid: true };
}

function escapeCsvCell(val: string): string {
  if (/[",\n\r]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

function buildPostgresDdl(tableName: string, columns: ColumnRule[]): string {
  const sqlTypeMap: Record<InferredType, string> = {
    email: 'VARCHAR(255)',
    iso_date: 'DATE',
    currency: 'NUMERIC(14, 2)',
    integer: 'BIGINT',
    decimal: 'NUMERIC(14, 4)',
    boolean: 'BOOLEAN',
    string: 'TEXT',
  };

  const lines = columns.map((c) => {
    const parts = [`  ${c.targetName} ${sqlTypeMap[c.inferredType]}`];
    if (c.required) parts.push('NOT NULL');
    if (c.uniqueKey) parts.push('UNIQUE');
    return parts.join(' ');
  });

  return `CREATE TABLE IF NOT EXISTS ${toSnakeCase(tableName)} (\n  id BIGSERIAL PRIMARY KEY,\n${lines.join(',\n')},\n  imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()\n);`;
}

function buildZodSchema(schemaName: string, columns: ColumnRule[]): string {
  const zodTypeMap: Record<InferredType, string> = {
    email: 'z.string().email()',
    iso_date: 'z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/)',
    currency: 'z.coerce.number()',
    integer: 'z.coerce.number().int()',
    decimal: 'z.coerce.number()',
    boolean: 'z.coerce.boolean()',
    string: 'z.string()',
  };

  const fields = columns.map((c) => {
    const base = zodTypeMap[c.inferredType];
    return `  ${c.targetName}: ${c.required ? base : `${base}.optional()`},`;
  });

  return `import { z } from 'zod';\n\nexport const ${schemaName}Schema = z.object({\n${fields.join('\n')}\n});\n\nexport type ${schemaName}Row = z.infer<typeof ${schemaName}Schema>;`;
}

export function runPipeline(
  raw: string,
  overrideRules?: ColumnRule[],
  tableName = 'imported_records'
): PipelineReport {
  const parsed = parseDelimited(raw);
  const columns =
    overrideRules && overrideRules.length === parsed.headers.length
      ? overrideRules
      : inferColumns(parsed.headers, parsed.rows);

  const seenKeys = new Map<number, Set<string>>();
  for (const col of columns) {
    if (col.uniqueKey) seenKeys.set(col.index, new Set());
  }

  const allIssues: CellIssue[] = [];
  let autoFixedCells = 0;
  let quarantinedRows = 0;

  const rowResults: CleanedRowResult[] = parsed.rows.map((origRow, idx) => {
    const rowNumber = idx + 2; // 1-indexed including header row
    const cleanedRow: string[] = [];
    const changedColumns: number[] = [];
    const rowIssues: CellIssue[] = [];

    for (const col of columns) {
      const original = origRow[col.index] ?? '';
      let val = original;

      if (col.trimWhitespace) {
        val = val.trim();
      }
      if (col.lowercaseEmail && val) {
        val = val.toLowerCase();
      }
      if (col.stripCurrency && val) {
        const stripped = val.replace(/^(?:RM|MYR|SGD|USD|S\$|\$)\s*/i, '').replace(/,/g, '');
        if (DEC_RE.test(stripped)) {
          val = Number(stripped).toFixed(2);
        }
      }
      if (col.normalizeDateIso && val) {
        const dt = normalizeDate(val);
        if (dt.valid) {
          val = dt.value;
        }
      }

      if (val !== original) {
        changedColumns.push(col.index);
        autoFixedCells += 1;
      }

      // Validation checks
      if (col.required && !val) {
        rowIssues.push({
          rowNumber,
          columnName: col.targetName,
          severity: 'error',
          code: 'MISSING_REQUIRED',
          message: `Required column "${col.targetName}" is empty.`,
          originalValue: original,
          cleanedValue: val,
        });
      } else if (val) {
        if (col.inferredType === 'email' && !EMAIL_RE.test(val)) {
          rowIssues.push({
            rowNumber,
            columnName: col.targetName,
            severity: 'error',
            code: 'INVALID_EMAIL',
            message: `Invalid email address "${val}".`,
            originalValue: original,
            cleanedValue: val,
          });
        } else if (col.inferredType === 'iso_date' && !ISO_DATE_RE.test(val)) {
          rowIssues.push({
            rowNumber,
            columnName: col.targetName,
            severity: 'error',
            code: 'INVALID_DATE',
            message: `Date "${val}" could not be normalized to YYYY-MM-DD.`,
            originalValue: original,
            cleanedValue: val,
          });
        } else if (col.inferredType === 'currency') {
          if (!DEC_RE.test(val)) {
            rowIssues.push({
              rowNumber,
              columnName: col.targetName,
              severity: 'error',
              code: 'INVALID_CURRENCY',
              message: `Currency value "${val}" is not a valid decimal number.`,
              originalValue: original,
              cleanedValue: val,
            });
          } else if (Number(val) < 0) {
            rowIssues.push({
              rowNumber,
              columnName: col.targetName,
              severity: 'warning',
              code: 'NEGATIVE_AMOUNT',
              message: `Negative currency amount (${val}) flagged for finance review.`,
              originalValue: original,
              cleanedValue: val,
            });
          }
        } else if (col.inferredType === 'integer' && !INT_RE.test(val)) {
          rowIssues.push({
            rowNumber,
            columnName: col.targetName,
            severity: 'error',
            code: 'INVALID_INTEGER',
            message: `Value "${val}" is not a valid integer.`,
            originalValue: original,
            cleanedValue: val,
          });
        }

        if (col.uniqueKey) {
          const seen = seenKeys.get(col.index);
          if (seen) {
            if (seen.has(val)) {
              rowIssues.push({
                rowNumber,
                columnName: col.targetName,
                severity: 'error',
                code: 'DUPLICATE_KEY',
                message: `Duplicate unique key "${val}" in column "${col.targetName}".`,
                originalValue: original,
                cleanedValue: val,
              });
            } else {
              seen.add(val);
            }
          }
        }
      }

      cleanedRow.push(val);
    }

    const hasError = rowIssues.some((i) => i.severity === 'error');
    if (hasError) quarantinedRows += 1;
    allIssues.push(...rowIssues);

    return {
      rowNumber,
      original: origRow,
      cleaned: cleanedRow,
      changedColumns,
      status: hasError ? 'quarantined' : changedColumns.length > 0 ? 'cleaned' : 'clean',
      issues: rowIssues,
    };
  });

  const totalRows = rowResults.length;
  const cleanRows = totalRows - quarantinedRows;
  const errorCount = allIssues.filter((i) => i.severity === 'error').length;
  const warningCount = allIssues.filter((i) => i.severity === 'warning').length;

  let qualityScore = 100;
  if (totalRows > 0) {
    qualityScore -= Math.round((quarantinedRows / totalRows) * 65);
    qualityScore -= Math.min(25, errorCount * 5);
    qualityScore -= Math.min(10, warningCount * 4);
  }
  qualityScore = Math.max(0, Math.min(100, qualityScore));

  let verdict: ImportVerdict = 'READY_TO_IMPORT';
  if (quarantinedRows > 0) {
    verdict = 'QUARANTINE_REQUIRED';
  } else if (warningCount > 0 || autoFixedCells > 0) {
    verdict = 'CLEANED_WITH_WARNINGS';
  }

  const csvHeaderLine = columns.map((c) => escapeCsvCell(c.targetName)).join(',');
  const csvBodyLines = rowResults
    .filter((r) => r.status !== 'quarantined')
    .map((r) => r.cleaned.map(escapeCsvCell).join(','));
  const cleanedCsv = [csvHeaderLine, ...csvBodyLines].join('\n');

  const pascalName = toSnakeCase(tableName)
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');

  return {
    delimiter: parsed.delimiter,
    verdict,
    qualityScore,
    totalRows,
    cleanRows,
    quarantinedRows,
    autoFixedCells,
    columns,
    rows: rowResults,
    issues: allIssues,
    cleanedCsv,
    postgresDdl: buildPostgresDdl(tableName, columns),
    zodSchema: buildZodSchema(pascalName || 'Import', columns),
  };
}
