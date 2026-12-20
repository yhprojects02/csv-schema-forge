import test from 'node:test';
import assert from 'node:assert/strict';
import { detectDelimiter, parseDelimited, runPipeline } from '../src/engine/csvPipeline.js';
import { CSV_PRESETS } from '../src/engine/presets.js';

test('auto-detects semicolon delimiter for CRM exports', () => {
  const sgPreset = CSV_PRESETS[2];
  assert.equal(detectDelimiter(sgPreset.rawCsv), ';');
  const report = runPipeline(sgPreset.rawCsv, undefined, sgPreset.tableName);
  assert.equal(report.delimiter, ';');
  assert.equal(report.totalRows, 4);
  assert.equal(report.quarantinedRows, 0);
});

test('parses RFC 4180 quoted commas inside currency amounts and company names', () => {
  const parsed = parseDelimited(`Name,Amount\n"Acme, Sdn Bhd","RM 14,850.00"`);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0][0], 'Acme, Sdn Bhd');
  assert.equal(parsed.rows[0][1], 'RM 14,850.00');
});

test('normalizes RM/SGD currency prefixes and DD/MM/YYYY dates to ISO', () => {
  const sgPreset = CSV_PRESETS[2];
  const report = runPipeline(sgPreset.rawCsv, undefined, sgPreset.tableName);
  assert.equal(report.rows[0].cleaned[2], 'ops@marinacloud.sg');
  assert.equal(report.rows[0].cleaned[3], '2027-01-01');
  assert.equal(report.rows[0].cleaned[4], '18000.00');
  assert.ok(report.autoFixedCells >= 8);
});

test('quarantines duplicate unique keys and invalid emails in LHDN batch preset', () => {
  const lhdn = CSV_PRESETS[0];
  const report = runPipeline(lhdn.rawCsv, undefined, lhdn.tableName);
  assert.equal(report.verdict, 'QUARANTINE_REQUIRED');
  assert.equal(report.quarantinedRows, 2);
  assert.equal(report.cleanRows, 3);
  assert.ok(report.issues.some((i) => i.code === 'DUPLICATE_KEY'));
  assert.ok(report.issues.some((i) => i.code === 'INVALID_EMAIL'));
});

test('flags negative commission amounts as warning without crashing parser', () => {
  const prop = CSV_PRESETS[1];
  const report = runPipeline(prop.rawCsv, undefined, prop.tableName);
  assert.ok(report.issues.some((i) => i.code === 'NEGATIVE_AMOUNT' && i.severity === 'warning'));
  assert.ok(report.issues.some((i) => i.code === 'MISSING_REQUIRED' && i.severity === 'error'));
});

test('clean payroll batch achieves 100 quality score and READY_TO_IMPORT verdict', () => {
  const payroll = CSV_PRESETS[3];
  const report = runPipeline(payroll.rawCsv, undefined, payroll.tableName);
  assert.equal(report.verdict, 'READY_TO_IMPORT');
  assert.equal(report.qualityScore, 100);
  assert.equal(report.quarantinedRows, 0);
  assert.equal(report.issues.length, 0);
});

test('generates valid PostgreSQL CREATE TABLE DDL and Zod schema', () => {
  const payroll = CSV_PRESETS[3];
  const report = runPipeline(payroll.rawCsv, undefined, payroll.tableName);
  assert.ok(report.postgresDdl.includes('CREATE TABLE IF NOT EXISTS monthly_payroll_runs'));
  assert.ok(report.postgresDdl.includes('net_amount NUMERIC(14, 2) NOT NULL'));
  assert.ok(report.zodSchema.includes('export const MonthlyPayrollRunsSchema = z.object'));
  assert.ok(report.zodSchema.includes('work_email: z.string().email()'));
});

test('cleanedCsv excludes quarantined rows and uses snake_case headers', () => {
  const lhdn = CSV_PRESETS[0];
  const report = runPipeline(lhdn.rawCsv, undefined, lhdn.tableName);
  const lines = report.cleanedCsv.split('\n');
  assert.equal(lines[0], 'invoice_no,buyer_name,buyer_email,issue_date,total_amount,currency');
  assert.equal(lines.length, 4); // 1 header + 3 clean rows
});
