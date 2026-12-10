import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zonesOf, contractOf, levelOf, explicitInfo, enrich } from '../lib/classify.js';
import { canonicalUrl } from '../lib/store.js';

test('zones', () => {
  assert.deepEqual(zonesOf('Belfast, Northern Ireland, United Kingdom'), []);
  assert.deepEqual(zonesOf('Dublin, Leinster, Ireland'), ['Dublin']);
  assert.deepEqual(zonesOf('Montrouge, France'), ['Paris']);
  assert.deepEqual(zonesOf('Lyon, France'), []);
  assert.deepEqual(zonesOf('Geneve, GE, Switzerland'), ['Suisse']);
  assert.deepEqual(zonesOf('LONDON, United Kingdom ; Dublin, Ireland'), ['Dublin', 'Londres']);
});

test('contrats indépendants', () => {
  assert.equal(contractOf('Permanent Contract', 'Risk Analyst'), 'CDI');
  assert.equal(contractOf('', 'Risk Expertise VIE'), 'V.I.E.');
  assert.equal(contractOf('Internship/Trainee', 'Stage'), 'Stage');
  assert.equal(contractOf('', '2027 Full-Time Analyst Program - EMEA'), 'Graduate programme');
  assert.equal(contractOf('Fixed term', 'Analyst'), 'CDD');
  assert.equal(contractOf('', 'Analyst'), 'Non précisé');
});

test('expérience', () => {
  assert.equal(levelOf('Risk Analyst', 'Minimum 3 years of experience'), 'Confirmé (3-5 ans)');
  assert.equal(levelOf('Executive Director, Market Risk', ''), 'Senior (6 ans et +)');
});

test('rémunération affichée seulement si explicite', () => {
  assert.equal(explicitInfo('We offer a competitive base salary.').salary, undefined);
  assert.equal(explicitInfo('Amundi manages close to €2,300,000 million of assets.').salary, undefined);
  assert.match(explicitInfo('The salary range for this role is £55,000 - £65,000 per annum.').salary, /55,000/);
  assert.match(explicitInfo('We cannot sponsor visa applications for this program.').visa, /visa/);
  assert.equal(explicitInfo('with senior sponsorship to eliminate steps').visa, undefined);
});

test('mise en avant profil', () => {
  const j = enrich({ title: 'Client Portfolio Manager - Fixed Income', location: 'Dublin, Ireland', contractRaw: 'Permanent', description: 'UCITS funds' });
  assert.ok(j.match.reasons.length > 0);
  const it = enrich({ title: 'Senior Java Developer', location: 'London', contractRaw: 'Permanent', description: '' });
  assert.equal(it.match.reasons.length, 0);
});

test('URL canonique (déduplication des ajouts manuels)', () => {
  assert.equal(canonicalUrl('https://www.x.com/job/1/?utm_source=li#top'), canonicalUrl('https://x.com/job/1'));
  assert.notEqual(canonicalUrl('https://x.com/job/1'), canonicalUrl('https://x.com/job/2'));
});
