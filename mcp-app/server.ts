import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE
} from '@modelcontextprotocol/ext-apps/server';

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

import { z } from 'zod';

const execFileAsync = promisify(execFile);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(HERE, '..');

const PIPELINE = path.join(
  PROJECT_ROOT,
  'skills',
  'ai-dashboard-generator'
);

const PYTHON =
  process.env.PYTHON_BIN ||
  (process.platform === 'win32' ? 'python' : 'python3');

const MAX_UPLOAD = 40 * 1024 * 1024;

const RESOURCE_URI =
  'ui://ai-dashboard-generator/configurator.html';

const MIME = RESOURCE_MIME_TYPE;

const sessionsRoot = path.join(
  os.tmpdir(),
  'ai-dashboard-generator-sessions'
);

async function runPython(
  script: string,
  args: string[],
  cwd: string,
  timeout = 180_000
) {
  const full = path.join(PIPELINE, 'scripts', script);

  const { stdout, stderr } = await execFileAsync(
    PYTHON,
    [full, ...args],
    {
      cwd,
      timeout,
      maxBuffer: 12 * 1024 * 1024,
      env: {
        ...process.env,
        PYTHONUTF8: '1'
      }
    }
  );

  return { stdout, stderr };
}

function safeName(name: string) {
  const ext = path.extname(name).toLowerCase();

  if (!['.csv', '.xlsx', '.xls'].includes(ext)) {
    throw new Error(
      'Format file harus CSV, XLSX, atau XLS.'
    );
  }

  return path
    .basename(name)
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
}

async function readProfile(work: string) {
  const p = JSON.parse(
    await fs.readFile(
      path.join(work, 'profile.json'),
      'utf8'
    )
  );

  const tables = Object.entries(p.tables ?? {}).map(
    ([name, raw]: [string, any]) => ({
      name,
      rows: raw.rows ?? 0,
      duplicateRows: raw.duplicate_rows ?? 0,

      columns: (raw.columns ?? []).map((c: any) => ({
        name: c.name,
        dtype: c.dtype,
        role: c.role,
        nulls: c.null ?? 0,
        nullPct: c.null_pct ?? 0,
        distinct: c.distinct ?? 0,
        sample: (c.sample ?? []).slice(0, 3),
        ambiguous: c.ambigu ?? false
      }))
    })
  );

  const all = tables.flatMap(t => t.columns);

  const measures = all.filter(
    c => c.role === 'measure'
  );

  const dims = all.filter(
    c => ['dimension', 'dimension_high'].includes(c.role)
  );

  const dates = all.filter(
    c => c.role === 'date' || c.dtype === 'date'
  );

  const focusOptions = [
    {
      value: 'auto',
      label: 'Otomatis (direkomendasikan)',
      detail:
        'AI memilih KPI dan visualisasi berdasarkan profil data.'
    }
  ];

  if (dates.length) {
    focusOptions.push({
      value: 'trend',
      label: 'Tren dari waktu ke waktu',
      detail: `Menggunakan kolom tanggal: ${dates
        .map(c => c.name)
        .join(', ')}`
    });
  }

  if (dims.length) {
    focusOptions.push({
      value: 'category',
      label: 'Perbandingan kategori',
      detail: `Membandingkan ${dims
        .slice(0, 4)
        .map(c => c.name)
        .join(', ')}`
    });
  }

  if (measures.length) {
    focusOptions.push({
      value: 'kpi',
      label: 'Performa / KPI utama',
      detail: `Mengutamakan ${measures
        .slice(0, 4)
        .map(c => c.name)
        .join(', ')}`
    });
  }

  if (dims.length && (measures.length || dates.length)) {
    focusOptions.push({
      value: 'distribution',
      label: 'Distribusi dan komposisi',
      detail:
        'Melihat sebaran nilai dan proporsi kategori.'
    });
  }

  if (
    dims.some(c => c.role === 'dimension_high') &&
    measures.length
  ) {
    focusOptions.push({
      value: 'topn',
      label: 'Top N dan peringkat',
      detail:
        'Memberi peringkat entitas berdasarkan ukuran numerik.'
    });
  }

  return {
    generated: p.generated,
    sources: p.sources ?? [],
    warnings: p.warnings ?? [],
    tables,

    summary: {
      tableCount: tables.length,
      rowCount: tables.reduce((n, t) => n + t.rows, 0),
      columnCount: all.length,
      missingCells: all.reduce(
        (n, c) => n + c.nulls,
        0
      ),
      measureCount: measures.length,
      dimensionCount: dims.length,
      dateCount: dates.length
    },

    focusOptions
  };
}

export async function profileUploadedDataset(
  filename: string,
  bytes: Buffer
) {
  const name = safeName(filename);

  if (!bytes.length || bytes.length > MAX_UPLOAD) {
    throw new Error(
      'Ukuran file kosong atau melebihi batas 40 MB.'
    );
  }

  const sessionId = randomUUID();

  const sessionDir = path.join(
    sessionsRoot,
    sessionId
  );

  const inputDir = path.join(sessionDir, 'input');
  const workDir = path.join(sessionDir, 'work');

  await fs.mkdir(inputDir, { recursive: true });
  await fs.mkdir(workDir, { recursive: true });

  const inputPath = path.join(inputDir, name);

  await fs.writeFile(inputPath, bytes, {
    flag: 'wx'
  });

  try {
    await runPython(
      'collect.py',
      ['--source', inputPath, '--out', workDir],
      sessionDir,
      240_000
    );

    const profile = await readProfile(workDir);

    const report = await fs.readFile(
      path.join(workDir, 'laporan_pengumpulan.md'),
      'utf8'
    ).catch(() => '');

    return {
      sessionId,
      filename: name,
      profile,
      report
    };
  } catch (e: any) {
    await fs.rm(sessionDir, {
      recursive: true,
      force: true
    });

    throw new Error(
      `Profiling gagal: ${e.stderr || e.message || e}`
    );
  }
}

export function createServer() {
  const server = new McpServer({
    name: 'AI Dashboard Generator',
    version: '2.0.0'
  });

  // TOOL 1: Open Dashboard Builder
  registerAppTool(
    server,
    'open_dashboard_builder',
    {
      title: 'Open Dashboard Builder',

      description:
        'Opens the interactive AI Dashboard Generator. The user uploads a CSV/Excel file, reviews profiling, selects analysis focus, layout, and theme, then explicitly generates the dashboard.',

      inputSchema: {},

      _meta: {
        ui: {
          resourceUri: RESOURCE_URI
        }
      }
    },
    async () => ({
      content: [
        {
          type: 'text',
          text:
            'Dashboard Builder ready. Upload a CSV, XLSX, or XLS file in the interactive view. Profiling runs before the three required configuration choices. No dashboard is built until the user presses Generate.'
        }
      ],

      structuredContent: {
        stage: 'upload',
        title: 'AI Dashboard Generator',
        apiBase:
          process.env.PUBLIC_BASE_URL?.replace(/\/$/, '') || ''
      }
    })
  );

  // TOOL 2: Profile Dataset
  registerAppTool(
    server,
    'profile_dataset',
    {
      title: 'Profile uploaded dataset',

      description:
        'Chat-visible tool. Stores an uploaded CSV/XLSX/XLS and runs the original dashboard-pipeline collection/profiling stage. Returns a sessionId and real profiling results; it does not build until configuration is complete.',

      inputSchema: {
        filename: z.string().min(1),
        contentBase64: z.string().min(1)
      },

      _meta: {
        ui: {
          resourceUri: RESOURCE_URI,
          visibility: ['model', 'app']
        }
      }
    },
    async ({ filename, contentBase64 }) => {
      const bytes = Buffer.from(
        contentBase64,
        'base64'
      );

      const result = await profileUploadedDataset(
        filename,
        bytes
      );

      return {
        content: [
          {
            type: 'text',
            text:
              `Profil selesai: ${result.profile.summary.rowCount} baris, ${result.profile.summary.columnCount} kolom.`
          }
        ],

        structuredContent: {
          stage: 'configured',
          ...result
        }
      };
    }
  );

  // TOOL 3: Generate Dashboard
  registerAppTool(
    server,
    'generate_dashboard',
    {
      title: 'Generate interactive dashboard',

      description:
        'Chat-visible tool. Runs the original bundled dashboard-pipeline only after the user explicitly selects focus, layout, and theme. Returns the generated HTML artifact and validation details.',

      inputSchema: {
        sessionId: z.string().uuid(),

        focus: z.enum([
          'auto',
          'trend',
          'category',
          'kpi',
          'distribution',
          'topn'
        ]),

        layout: z.enum([
          'executive',
          'explorer',
          'story',
          'bento'
        ]),

        theme: z.enum([
          'light',
          'dark'
        ])
      },

      _meta: {
        ui: {
          resourceUri: RESOURCE_URI,
          visibility: ['model', 'app']
        }
      }
    },
    async ({ sessionId, focus, layout, theme }) => {
      const sessionDir = path.join(
        sessionsRoot,
        sessionId
      );

      const workDir = path.join(
        sessionDir,
        'work'
      );

      const profile = await readProfile(workDir);

      const validFocus = profile.focusOptions.some(
        (x: any) => x.value === focus
      );

      if (!validFocus) {
        throw new Error(
          'Fokus analisis tidak didukung oleh dataset. Profil ulang sebelum melanjutkan.'
        );
      }

      const configPath = path.join(
        sessionDir,
        'build-config.json'
      );

      await fs.writeFile(
        configPath,
        JSON.stringify(
          { focus, layout, theme },
          null,
          2
        )
      );

      try {
        await runPython(
          'integrate.py',
          ['--work', workDir],
          sessionDir,
          300_000
        );

        const modelPath = path.join(
          workDir,
          'integrated',
          'model.json'
        );

        const model = JSON.parse(
          await fs.readFile(modelPath, 'utf8')
        );

        const dims = (model.columns ?? [])
          .filter((c: any) =>
            ['dimension', 'dimension_high'].includes(c.role)
          )
          .map((c: any) => c.name);

        const measures = model.measures ?? [];

        const dateDim =
          (model.columns ?? []).find(
            (c: any) =>
              /^(Year-Month|Tahun-Bulan)$/.test(c.name)
          )?.name ||
          (model.columns ?? []).find(
            (c: any) =>
              /Year-Month|Tahun-Bulan/i.test(c.name)
          )?.name ||
          (model.columns ?? []).find(
            (c: any) => c.role === 'date'
          )?.name;

        let measure = measures[0];
        let dimension = dims[0];

        if (focus === 'trend') {
          dimension = dateDim || dimension;
        }

        if (focus === 'topn') {
          dimension =
            dims.find((d: string) =>
              (model.columns ?? []).some(
                (c: any) =>
                  c.name === d &&
                  c.role === 'dimension_high'
              )
            ) || dimension;
        }

        const args = [
          '--work',
          workDir,
          '--desain',
          layout,
          '--default-theme',
          theme
        ];

        if (
          focus !== 'auto' &&
          measure &&
          dimension
        ) {
          args.push(
            '--fokus',
            `${measure}:${dimension}`
          );
        }

        await runPython(
          'build_dashboard.py',
          args,
          sessionDir,
          360_000
        );

        const htmlPath = path.join(
          workDir,
          'dashboard.html'
        );

        const stat = await fs.stat(htmlPath);

        if (!stat.size) {
          throw new Error(
            'dashboard.html kosong setelah build.'
          );
        }

        const id = randomUUID();

        const artifactPath = path.join(
          sessionDir,
          `${id}.html`
        );

        await fs.copyFile(
          htmlPath,
          artifactPath
        );

        const report = await fs.readFile(
          path.join(workDir, 'laporan_dashboard.md'),
          'utf8'
        ).catch(() => '');

        const integration = await fs.readFile(
          path.join(workDir, 'laporan_integrasi.md'),
          'utf8'
        ).catch(() => '');

        const spec = JSON.parse(
          await fs.readFile(
            path.join(workDir, 'dashboard_spec.json'),
            'utf8'
          ).catch(() => '{}')
        );

        const base =
          process.env.PUBLIC_BASE_URL?.replace(/\/$/, '');

        const downloadUrl = base
          ? `${base}/download/${sessionId}/${id}`
          : null;

        return {
          content: [
            {
              type: 'text',
              text:
                `Dashboard berhasil dibuat (${stat.size} bytes). Layout ${layout}, tema ${theme}.`
            }
          ],

          structuredContent: {
            stage: 'complete',
            sessionId,
            artifactId: id,
            filename: 'dashboard.html',
            bytes: stat.size,
            downloadUrl,
            layout,
            theme,
            focus,
            profileSummary: profile.summary,
            spec,
            report,
            integration,

            warning: downloadUrl
              ? null
              : 'PUBLIC_BASE_URL belum diatur; unduhan melalui endpoint publik belum tersedia.'
          }
        };
      } catch (e: any) {
        throw new Error(
          `Pembuatan dashboard gagal: ${e.stderr || e.message || e}`
        );
      }
    }
  );

  // APP RESOURCE
  registerAppResource(
    server,
    RESOURCE_URI,
    'AI Dashboard Generator configurator',
    {
      mimeType: MIME,

      _meta: {
        ui: {
          csp: {
            connectDomains: process.env.PUBLIC_BASE_URL
              ? [
                  new URL(
                    process.env.PUBLIC_BASE_URL
                  ).origin
                ]
              : [],

            resourceDomains: []
          }
        }
      }
    },
    async () => {
      const html = await fs.readFile(
        path.join(HERE, 'dist', 'mcp-app.html'),
        'utf8'
      );

      return {
        contents: [
          {
            uri: RESOURCE_URI,
            mimeType: MIME,
            text: html
          }
        ]
      };
    }
  );

  return server;
}
