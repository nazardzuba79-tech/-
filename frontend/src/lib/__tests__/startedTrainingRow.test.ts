import { trainingPairLabel } from '../trainingListingLabel';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { createRequire } from 'module';
import ts from 'typescript';

const frontend = resolve(__dirname, '../../..');
const requireFrontend = createRequire(resolve(frontend, 'package.json'));
const React = requireFrontend('react');
const { renderToStaticMarkup } = requireFrontend('react-dom/server');
const { Link, MemoryRouter } = requireFrontend('react-router-dom');

function declaration(file: string, name: string) {
  const source = readFileSync(resolve(frontend, file), 'utf8');
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const node = parsed.statements.find(s => ts.isFunctionDeclaration(s) && s.name?.text === name);
  if (!node) throw new Error('Missing ' + name);
  return node.getText(parsed).replace(/^export /, '');
}

function compile(source: string) {
  return ts.transpileModule(source, { compilerOptions: {
    jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None,
  } }).outputText;
}

test('started listings show their price and change without the New Listing badge', () => {
  const source = declaration('src/components/PairListSidebar.tsx', 'StartedTrainingRow');
  const component = new Function('React', 'Link', 'formatSpotBookNumber', 'trainingPairLabel',
    compile(source) + '\nreturn StartedTrainingRow;')(React, Link, String, trainingPairLabel);
  const html = renderToStaticMarkup(React.createElement(MemoryRouter, null,
    React.createElement(component, { active: true, stats: { lastPrice: 0.528627, changePercent: 10.13 }, slot: {
      id: 'LQ-01', pair: 'MRVE/SIMUSDT', market: 'MRVE', training: { name: 'Miravelle', logo: '/logo.png' },
    } })));
  expect(html).toContain('aria-label="MRVE/USDT"');
  expect(html).toContain('data-pair="MRVE/SIMUSDT"');
  expect(html).toContain('0.528627');
  expect(html).toContain('+10.13%');
  expect(html).not.toContain('New Listing');
});

test('a listing is started only after the server confirms its start', () => {
  const source = declaration('src/pages/markets-bolt/trainingSession.ts', 'hasStarted');
  const hasStarted = new Function(compile(source) + '\nreturn hasStarted;')();
  expect(hasStarted({ status: 'READY', startedAt: null, at: 1000 }, 2000)).toBe(false);
  expect(hasStarted({ status: 'ACTIVE', startedAt: 1000, at: 1000 }, 999)).toBe(false);
  expect(hasStarted({ status: 'ACTIVE', startedAt: 1000, at: 1000 }, 1000)).toBe(true);
});
