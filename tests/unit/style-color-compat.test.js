import { it, expect } from 'vitest';
import { createQuizEngine, quizTrait, quizProduct, quizDictionary, quizAvailableFilters, renderQuizSection } from '../helpers/style-quiz-renderer.mjs';
import { buildQuizCollectionURL } from '../../assets/lemoon-style-quiz-filters.js';

const movedCodes = ['plain', 'tortoise', 'opaque', 'translucent', 'transparent'];
const move = trait => movedCodes.includes(trait.code.value) && ['pattern', 'transparency'].includes(trait.group.value)
  ? { ...trait, group: { value: 'color' } } : trait;
const config = traits => JSON.parse(renderQuizSection({ traits }).match(/data-quiz-filter-config>([\s\S]*?)<\/script>/)[1]);
const legacyDictionary = () => [...quizDictionary(),
  ...[['pattern', 'plain'], ['transparency', 'opaque'], ['transparency', 'translucent']].map(([group, code], index) => ({ id: `gid://shopify/Metaobject/${900 + index}`, group, code })),
];
const canonicalDictionary = rows => rows.map(row => movedCodes.includes(row.code) && ['pattern', 'transparency'].includes(row.group) ? { ...row, group: 'color' } : row);

it('keeps the dictionary, IDs, public UI and every color-selection URL identical after the move', () => {
  const traits = legacyDictionary();
  const before = config(traits); const after = config(canonicalDictionary(traits));
  expect(after).toEqual(before);
  const withoutConfig = html => html.replace(/(<script type="application\/json" data-quiz-filter-config>)[\s\S]*?<\/script>/, '');
  expect(withoutConfig(renderQuizSection({ traits: canonicalDictionary(traits) }))).toBe(withoutConfig(renderQuizSection({ traits })));
  const choices = [['color', 'bold'], ['color', 'neutral'], ['color', 'black'], ['pattern', 'tortoise'], ['color', 'two_tone'], ['transparency', 'transparent'], ['color', 'silver']];
  for (let mask = 0; mask < 128; mask++) {
    const answers = { category: ['optical'], shape: ['round'], finish: ['matte'], material: ['metal'], use: ['everyday'], presence: ['medium'] };
    choices.forEach(([axis, code], index) => { if (mask & (1 << index)) (answers[axis] ??= []).push(code); });
    expect(buildQuizCollectionURL(answers, after), `selection ${mask}`).toBe(buildQuizCollectionURL(answers, before));
  }
  for (const [axis, code] of [['pattern', 'plain'], ['transparency', 'opaque'], ['transparency', 'translucent'], ['color', 'tortoise'], ['color', 'transparent']]) {
    expect(() => buildQuizCollectionURL({ [axis]: [code] }, after)).toThrow();
  }
});

it('preserves supplemental chip IDs, native params, labels and escaping when canonical colors move', () => {
  const engine = createQuizEngine();
  const render = rows => engine.renderFileSync('lemoon-active-filters', {
    collection: { url: '/collections/all', filters: quizAvailableFilters().map(param_name => ({ param_name, label: param_name, active_values: [] })) },
    metaobjects: { lemoon_style_trait: { values_count: rows.length, values: rows } },
  });
  const rows = legacyDictionary().map(({ id, group, code }) => ({ system: { id: Number(id.split('/').at(-1)), handle: `${group}-${code}` }, ...quizTrait(group, code, `<${code}>`) }));
  const before = render(rows); const after = render(rows.map(move));
  expect(after).toBe(before);
  expect(after).toContain('data-filter-param="filter.v.m.custom.style_filter_pattern"');
  expect(after).toContain('&lt;tortoise&gt;');
});

it('inherits and overrides each projected logical dimension independently in the legacy candidate', () => {
  const engine = createQuizEngine();
  const render = (common, own) => {
    const product = quizProduct(123);
    product.metafields.custom.style_traits.value = common;
    product.variants[0].metafields.custom.style_traits.value = own;
    return JSON.parse(engine.renderFileSync('lemoon-quiz-candidate', { product, variant: product.variants[0] }));
  };
  const common = [quizTrait('color', 'black'), quizTrait('pattern', 'plain'), quizTrait('transparency', 'transparent'), quizTrait('finish', 'matte')];
  const variants = [
    [quizTrait('color', 'bold')],
    [quizTrait('pattern', 'tortoise')],
    [quizTrait('transparency', 'opaque')],
    [quizTrait('transparency', 'translucent')],
    [quizTrait('color', 'brown'), quizTrait('pattern', 'tortoise')],
    [],
  ];
  for (const own of variants) {
    const before = render(common, own);
    expect(render(common.map(move), own.map(move))).toEqual(before);
    expect(render(common.map(move), own)).toEqual(before);
    expect(render(common, own.map(move))).toEqual(before);
  }
  expect(render(common.map(move), [quizTrait('color', 'bold')]).attributes).toMatchObject({ color: ['bold'], pattern: ['plain'], transparency: ['transparent'] });
});

it('does not project matching codes from unrelated groups or unrecognized color codes', () => {
  const traits = [
    { id: 'gid://shopify/Metaobject/991', group: 'use', code: 'transparent' },
    { id: 'gid://shopify/Metaobject/992', group: 'finish', code: 'tortoise' },
    { id: 'gid://shopify/Metaobject/993', group: 'color', code: 'unknown' },
  ];
  expect(config(traits).traits).toEqual(traits);
});
