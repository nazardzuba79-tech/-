import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

test('decorative /card artwork cannot intercept clicks on either hero action', () => {
  const read = (name: string) => readFileSync(resolve(__dirname, '../../pages/crypto-card-final', name), 'utf8');
  const rule = read('crypto-card.css').match(/\.crypto-card-page \.vc-card-hero-artwork \{([^}]*)\}/);
  expect(rule?.[1]).toMatch(/pointer-events:\s*none/);
  const hero = read('components/Hero.tsx');
  expect(hero).toContain('<img className="vc-card-hero-artwork" alt=""');
  expect(hero).toContain('href="#possibilities"');
  expect(hero).toContain('href="#apply"');
});
