import { useMemo, useState } from 'react';
import {
  ColumnRule,
  InferredType,
  inferColumns,
  parseDelimited,
  runPipeline,
} from './engine/csvPipeline';
import { CSV_PRESETS } from './engine/presets';

type ActiveTab = 'schema' | 'diff' | 'input' | 'export';
type ExportFormat = 'csv' | 'sql' | 'zod';

const TYPE_OPTIONS: InferredType[] = [
  'string',
  'email',
  'iso_date',
  'currency',
  'integer',
  'decimal',
  'boolean',
];

export default function App() {
  const [activePresetId, setActivePresetId] = useState<string>(CSV_PRESETS[0].id);
  const [tableName, setTableName] = useState<string>(CSV_PRESETS[0].tableName);
  const [rawCsv, setRawCsv] = useState<string>(CSV_PRESETS[0].rawCsv);
  const [customRules, setCustomRules] = useState<ColumnRule[] | undefined>(undefined);
  const [activeTab, setActiveTab] = useState<ActiveTab>('schema');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('sql');
  const [copied, setCopied] = useState<boolean>(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  const report = useMemo(
    () => runPipeline(rawCsv, customRules, tableName),
    [rawCsv, customRules, tableName]
  );

  function selectPreset(presetId: string) {
    const preset = CSV_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setTableName(preset.tableName);
    setRawCsv(preset.rawCsv);
    setCustomRules(undefined);
  }

  function handleRawCsvChange(nextRaw: string) {
    setRawCsv(nextRaw);
    setActivePresetId('custom');
    setCustomRules(undefined);
  }

  function updateColumnRule(colIndex: number, patch: Partial<ColumnRule>) {
    const base = customRules ?? report.columns;
    const next = base.map((c) => (c.index === colIndex ? { ...c, ...patch } : c));
    setCustomRules(next);
  }

  function resetInferredRules() {
    const parsed = parseDelimited(rawCsv);
    setCustomRules(inferColumns(parsed.headers, parsed.rows));
  }

  function toggleMotion() {
    const next = !reducedMotion;
    setReducedMotion(next);
    document.body.classList.toggle('reduced-motion', next);
  }

  const exportContent =
    exportFormat === 'csv'
      ? report.cleanedCsv
      : exportFormat === 'sql'
      ? report.postgresDdl
      : report.zodSchema;

  const exportFilename =
    exportFormat === 'csv'
      ? `${tableName || 'cleaned'}.csv`
      : exportFormat === 'sql'
      ? `${tableName || 'schema'}.sql`
      : `${tableName || 'schema'}.zod.ts`;

  async function copyExport() {
    await navigator.clipboard.writeText(exportContent).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }

  const verdictClass =
    report.verdict === 'READY_TO_IMPORT'
      ? 'verdict-pass'
      : report.verdict === 'CLEANED_WITH_WARNINGS'
      ? 'verdict-warn'
      : 'verdict-fail';

  const barColor =
    report.verdict === 'READY_TO_IMPORT'
      ? '#047857'
      : report.verdict === 'CLEANED_WITH_WARNINGS'
      ? '#B45309'
      : '#C81E1E';

  const delimiterLabel =
    report.delimiter === '\t'
      ? 'Tab (TSV)'
      : report.delimiter === ';'
      ? 'Semicolon (;)'
      : 'Comma (,)';

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <a href="/" className="brand">
            CSV Schema Forge
          </a>
          <div className="topbar-controls">
            <span className="engine-meta">Delimiter: {delimiterLabel}</span>
            <button
              type="button"
              className="motion-toggle"
              aria-pressed={reducedMotion}
              onClick={toggleMotion}
            >
              {reducedMotion ? 'Motion: Reduced' : 'Motion: On'}
            </button>
          </div>
        </div>
      </header>

      <main className="shell">
        <section className="masthead">
          <div className="masthead-left">
            <h1>Clean messy CSV exports and forge import schemas</h1>
            <p className="masthead-copy">
              Infer column types from raw CSV or TSV batches, strip regional currency prefixes, normalize dates to ISO, quarantine duplicate keys, and export PostgreSQL DDL or Zod validators.
            </p>
          </div>
          <div className="masthead-right">
            <div className="verdict-header">
              <span className="verdict-label">Import readiness verdict</span>
              <strong className={`verdict-value ${verdictClass}`}>
                {report.verdict.replace(/_/g, ' ')}
              </strong>
            </div>
            <div className="score-bar-track" aria-hidden="true">
              <div
                className="score-bar-fill"
                style={{ width: `${report.qualityScore}%`, backgroundColor: barColor }}
              />
            </div>
            <div className="metrics-grid">
              <div className="metric-cell">
                <span className="metric-label">Quality score</span>
                <strong className="metric-number">{report.qualityScore}/100</strong>
              </div>
              <div className="metric-cell">
                <span className="metric-label">Clean rows</span>
                <strong className="metric-number">
                  {report.cleanRows}/{report.totalRows}
                </strong>
              </div>
              <div className="metric-cell">
                <span className="metric-label">Quarantined</span>
                <strong className="metric-number">{report.quarantinedRows}</strong>
              </div>
              <div className="metric-cell">
                <span className="metric-label">Auto-fixed cells</span>
                <strong className="metric-number">{report.autoFixedCells}</strong>
              </div>
            </div>
          </div>
        </section>

        <section className="studio-grid">
          <aside className="control-rail">
            <div className="rail-block">
              <h2>Sample CSV batches</h2>
              <div className="scenario-list" role="listbox" aria-label="Preset datasets">
                {CSV_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`scenario-item ${preset.id === activePresetId ? 'active' : ''}`}
                    onClick={() => selectPreset(preset.id)}
                  >
                    <span className="scenario-title">{preset.label}</span>
                    <span className="scenario-sub">{preset.summary}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rail-block">
              <h2>Target SQL table</h2>
              <label className="field">
                <span>Table name (snake_case)</span>
                <input
                  type="text"
                  value={tableName}
                  onChange={(e) => setTableName(e.target.value)}
                />
              </label>
            </div>

            <div className="rail-actions">
              <button type="button" className="btn-primary" onClick={resetInferredRules}>
                Re-infer column schema
              </button>
            </div>
          </aside>

          <div className="stage">
            <nav className="tab-bar" role="tablist" aria-label="Pipeline views">
              <button
                type="button"
                className={`tab-btn ${activeTab === 'schema' ? 'active' : ''}`}
                onClick={() => setActiveTab('schema')}
              >
                Schema &amp; cleaning
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'diff' ? 'active' : ''}`}
                onClick={() => setActiveTab('diff')}
              >
                Row diff &amp; quarantine
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'input' ? 'active' : ''}`}
                onClick={() => setActiveTab('input')}
              >
                Raw CSV input
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'export' ? 'active' : ''}`}
                onClick={() => setActiveTab('export')}
              >
                SQL &amp; Zod export
              </button>
            </nav>

            {activeTab === 'schema' && (
              <>
                <div className="panel-section">
                  <div className="section-head">
                    <h2>Inferred column mappings</h2>
                    <span className="section-meta">{report.columns.length} columns</span>
                  </div>
                  <div className="stream">
                    {report.columns.map((col) => (
                      <div key={col.index} className="col-row">
                        <div>
                          <div className="col-source">{col.sourceName}</div>
                          <div className="col-sample">Sample: {col.sampleValue || 'empty'}</div>
                        </div>
                        <label className="field">
                          <span>Target column</span>
                          <input
                            type="text"
                            value={col.targetName}
                            onChange={(e) =>
                              updateColumnRule(col.index, { targetName: e.target.value })
                            }
                          />
                        </label>
                        <label className="field">
                          <span>Type</span>
                          <select
                            value={col.inferredType}
                            onChange={(e) =>
                              updateColumnRule(col.index, {
                                inferredType: e.target.value as InferredType,
                              })
                            }
                          >
                            {TYPE_OPTIONS.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="col-checks">
                          <label>
                            <input
                              type="checkbox"
                              checked={col.required}
                              onChange={(e) =>
                                updateColumnRule(col.index, { required: e.target.checked })
                              }
                            />
                            Required
                          </label>
                          <label>
                            <input
                              type="checkbox"
                              checked={col.uniqueKey}
                              onChange={(e) =>
                                updateColumnRule(col.index, { uniqueKey: e.target.checked })
                              }
                            />
                            Unique
                          </label>
                          <label>
                            <input
                              type="checkbox"
                              checked={col.stripCurrency}
                              onChange={(e) =>
                                updateColumnRule(col.index, { stripCurrency: e.target.checked })
                              }
                            />
                            Strip currency
                          </label>
                          <label>
                            <input
                              type="checkbox"
                              checked={col.normalizeDateIso}
                              onChange={(e) =>
                                updateColumnRule(col.index, {
                                  normalizeDateIso: e.target.checked,
                                })
                              }
                            />
                            ISO date
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="panel-section">
                  <div className="section-head">
                    <h2>Validation findings</h2>
                    <span className="section-meta">{report.issues.length} findings</span>
                  </div>
                  <div className="stream">
                    {report.issues.length === 0 ? (
                      <div className="issue-row sev-pass">
                        <div className="issue-top">
                          <span className="issue-title">
                            Zero schema or validation errors detected
                          </span>
                          <span className="issue-code">READY / 100</span>
                        </div>
                        <p className="issue-detail">
                          All rows satisfy inferred types, required fields, and unique key constraints.
                        </p>
                      </div>
                    ) : (
                      report.issues.map((issue, i) => (
                        <div key={i} className={`issue-row sev-${issue.severity}`}>
                          <div className="issue-top">
                            <span className="issue-title">
                              Row {issue.rowNumber} ({issue.columnName}): {issue.message}
                            </span>
                            <span className="issue-code">
                              {issue.code} / {issue.severity}
                            </span>
                          </div>
                          <p className="issue-detail">
                            Original value: {issue.originalValue || '(blank)'}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'diff' && (
              <div className="panel-section">
                <div className="section-head">
                  <h2>Row-by-row cleaning diff</h2>
                  <span className="section-meta">
                    {report.cleanRows} clean, {report.quarantinedRows} quarantined
                  </span>
                </div>
                <div className="stream">
                  {report.rows.map((row) => (
                    <div key={row.rowNumber} className={`diff-row status-${row.status}`}>
                      <div className="issue-top">
                        <span className="issue-title">Row {row.rowNumber}</span>
                        <span className="issue-code">{row.status}</span>
                      </div>
                      <div className="diff-cells">
                        {report.columns.map((col) => {
                          const changed = row.changedColumns.includes(col.index);
                          return (
                            <span key={col.index}>
                              <strong>{col.targetName}:</strong>{' '}
                              {changed ? (
                                <>
                                  <span className="diff-old">{row.original[col.index]}</span>
                                  <span className="diff-new">{row.cleaned[col.index]}</span>
                                </>
                              ) : (
                                row.cleaned[col.index] || '(empty)'
                              )}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'input' && (
              <div className="panel-section">
                <div className="section-head">
                  <h2>Raw CSV or TSV source</h2>
                  <span className="section-meta">{report.totalRows} data rows</span>
                </div>
                <label className="field">
                  <span>Paste comma, semicolon, or tab-delimited data</span>
                  <textarea
                    rows={12}
                    value={rawCsv}
                    onChange={(e) => handleRawCsvChange(e.target.value)}
                  />
                </label>
              </div>
            )}

            {activeTab === 'export' && (
              <div className="panel-section">
                <div className="section-head">
                  <h2>Production artifacts</h2>
                  <div className="segmented" role="tablist" aria-label="Export artifact">
                    <button
                      type="button"
                      className={`seg-btn ${exportFormat === 'sql' ? 'active' : ''}`}
                      onClick={() => setExportFormat('sql')}
                    >
                      PostgreSQL DDL
                    </button>
                    <button
                      type="button"
                      className={`seg-btn ${exportFormat === 'zod' ? 'active' : ''}`}
                      onClick={() => setExportFormat('zod')}
                    >
                      TypeScript / Zod
                    </button>
                    <button
                      type="button"
                      className={`seg-btn ${exportFormat === 'csv' ? 'active' : ''}`}
                      onClick={() => setExportFormat('csv')}
                    >
                      Cleaned CSV
                    </button>
                  </div>
                </div>
                <div className="code-stage">
                  <div className="code-toolbar">
                    <span>{exportFilename}</span>
                    <button type="button" className="copy-btn" onClick={copyExport}>
                      {copied ? 'Copied' : 'Copy output'}
                    </button>
                  </div>
                  <pre>
                    <code>{exportContent}</code>
                  </pre>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
    </>
  );
}
