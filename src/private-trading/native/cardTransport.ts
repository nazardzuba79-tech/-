import cors from 'cors';
import { performance } from 'node:perf_hooks';
import type { Express } from 'express';

const capturePath = '/api/v1/private-trading/native/cards';

export function mountCardTransport(app: Express, origins: string[]) {
  // Cache only the browser's permission to send this authenticated POST.
  // The private router authorizes each actual response and sends private, no-store.
  const preflight = cors({ origin: origins, methods: ['POST'], maxAge: 600 });
  app.options(capturePath, (req, res, next) => {
    if (req.get('Access-Control-Request-Method') === 'POST') return preflight(req, res, next);
    next();
  });
  app.post(capturePath, (_req, res, next) => {
    res.locals.cardRequestStart = performance.now();
    next();
  });
}

export class CardReadTiming {
  private readonly started = performance.now();
  private sqlMs = 0;
  private quoteMs = 0;

  addSql(start: number) { this.sqlMs += performance.now() - start; }
  addQuote(start: number) { this.quoteMs += performance.now() - start; }

  header(requestStart = this.started) {
    const end = performance.now();
    const local = Math.max(0, end - this.started - this.sqlMs - this.quoteMs);
    return [
      `sql;dur=${this.sqlMs.toFixed(2)}`, `quote;dur=${this.quoteMs.toFixed(2)}`,
      `compute;dur=${local.toFixed(2)}`, `admission;dur=${(this.started - requestStart).toFixed(2)}`,
      `app;dur=${(end - requestStart).toFixed(2)}`,
    ].join(', ');
  }
}
