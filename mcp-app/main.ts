
import { createMcpExpressApp } from '@modelcontextprotocol/sdk/server/express.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response } from 'express';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import multer from 'multer';
import cors from 'cors';
import { createServer, profileUploadedDataset } from './server.ts';

async function startHTTP(create: () => McpServer) {
  const port = Number(process.env.PORT || 3001);
  const app = createMcpExpressApp({ host: '0.0.0.0' });

  app.use(cors({
    origin: true,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'mcp-session-id',
      'mcp-protocol-version'
    ]
  }));

  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'ai-dashboard-generator',
      version: '2.0.0'
    });
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 40 * 1024 * 1024,
      files: 1
    }
  });

  app.post(
    '/upload',
    upload.single('file'),
    async (req: Request, res: Response) => {
      try {
        if (!req.file) {
          return res.status(400).json({
            error: 'Pilih satu file CSV/XLSX/XLS.'
          });
        }

        const result = await profileUploadedDataset(
          req.file.originalname,
          req.file.buffer
        );

        res.json(result);
      } catch (err: any) {
        res.status(400).json({
          error: err.message || 'Profiling gagal.'
        });
      }
    }
  );

  app.get(
    '/download/:sessionId/:artifactId',
    async (req: Request, res: Response) => {
      const sessionParam = req.params.sessionId;
      const artifactParam = req.params.artifactId;

      const sessionId = Array.isArray(sessionParam)
        ? sessionParam[0]
        : sessionParam;

      const artifactId = Array.isArray(artifactParam)
        ? artifactParam[0]
        : artifactParam;

      if (
        !sessionId ||
        !artifactId ||
        !/^[0-9a-f-]{36}$/i.test(sessionId) ||
        !/^[0-9a-f-]{36}$/i.test(artifactId)
      ) {
        return res.sendStatus(404);
      }

      const file = path.join(
        os.tmpdir(),
        'ai-dashboard-generator-sessions',
        sessionId,
        `${artifactId}.html`
      );

      try {
        await fs.access(file);

        res.setHeader(
          'Content-Type',
          'text/html; charset=utf-8'
        );

        res.setHeader(
          'Content-Disposition',
          'attachment; filename="dashboard.html"'
        );

        res.setHeader('Cache-Control', 'private, no-store');
        res.sendFile(file);
      } catch {
        res.sendStatus(404);
      }
    }
  );

  app.all('/mcp', async (req: Request, res: Response) => {
    const server = create();

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined
    });

    res.on('close', () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error('MCP request failed:', err);

      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal server error'
          },
          id: null
        });
      }
    }
  });

  app.listen(port, '0.0.0.0', () => {
    console.log(
      `AI Dashboard Generator MCP listening on :${port}/mcp`
    );
  });
}

async function main() {
  if (process.argv.includes('--stdio')) {
    await createServer().connect(new StdioServerTransport());
  } else {
    await startHTTP(createServer);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
