import { buildQuizCollectionURL, QuizNoMatchesError } from './lemoon-style-quiz-filters.js';

const AXES = ['category', 'shape', 'color', 'finish', 'pattern', 'material', 'transparency', 'use'];
const STAGES = ['intro', 'category', 'shape', 'color', 'details', 'use'];
const HISTORY_KEY = 'lemoonStyleQuiz';
const HISTORY_VERSION = 2;
const LAST_STAGE = STAGES.at(-1);

/** Enhance the five-question flow; Shopify owns collection results and pagination. */
export function initializeQuiz(root) {
  if (!root || root.dataset.ready) return;
  const form = root.querySelector('[data-quiz-form]');
  const intro = root.querySelector('[data-quiz-intro]');
  const start = root.querySelector('[data-quiz-start]');
  const fallback = root.querySelector('[data-quiz-fallback]');
  const status = root.querySelector('[data-quiz-status]');
  const next = root.querySelector('[data-quiz-next]');
  const back = root.querySelector('[data-quiz-back]');
  const progress = root.querySelector('[data-quiz-progress]');
  const steps = [...(form?.querySelectorAll('[data-step]') || [])];
  function showFeedback(label = root.dataset.errorLabel) {
    status?.classList.remove('visually-hidden');
    if (status) status.textContent = label || '';
    if (fallback) fallback.hidden = false;
  }
  let config;
  try {
    if (!form || !intro || !start || !fallback || !next || !back || steps.length !== STAGES.length - 1 || steps.some((node, index) => node.dataset.step !== STAGES[index + 1])) throw new Error('Quiz markup');
    config = JSON.parse(root.querySelector('[data-quiz-filter-config]')?.textContent || '');
    if (!config.categories || typeof config.categories !== 'object' || !Array.isArray(config.traits)) throw new Error('Quiz configuration');
    buildQuizCollectionURL({}, config);
  } catch {
    root.classList.remove('lemoon-quiz--enhancing');
    showFeedback();
    return;
  }
  const view = root.ownerDocument.defaultView;
  const { history, location } = view;
  const inputs = [...form.querySelectorAll('input[name]')];
  const allowed = Object.fromEntries(AXES.map(axis => [axis, new Set(inputs.filter(input => input.name === axis).map(input => input.value))]));
  let stage = 'intro';
  let position = 0;
  let trail = ['intro'];
  let completed = new Set();
  const readAnswers = () => Object.fromEntries(AXES.map(axis => [axis, inputs.filter(input => input.name === axis && input.checked).map(input => input.value)]));
  function snapshot() {
    return { version: HISTORY_VERSION, path: location.pathname, stage, position, trail: [...trail], answers: readAnswers(), completed: [...completed] };
  }
  function readSnapshot(saved) {
    if (saved?.version !== 1 || !Array.isArray(saved.trail) || !Array.isArray(saved.completed)
      || !saved.answers || typeof saved.answers !== 'object' || Array.isArray(saved.answers)
      || saved.position !== saved.trail.length - 1 || saved.trail[saved.position] !== saved.stage) return saved;
    // The retired step still occupies a browser history entry.
    const migratedTrail = saved.trail.map(step => step === 'presence' ? LAST_STAGE : step);
    const answers = { ...saved.answers };
    delete answers.presence;
    return {
      ...saved,
      version: HISTORY_VERSION,
      stage: saved.stage === 'presence' ? LAST_STAGE : saved.stage,
      trail: migratedTrail,
      answers,
      completed: saved.completed.filter(step => step !== 'presence'),
    };
  }
  function validSnapshot(state) {
    if (!state || state.version !== HISTORY_VERSION || state.path !== location.pathname || !STAGES.includes(state.stage)) return false;
    if (!Number.isSafeInteger(state.position) || state.position < 0 || state.position > 100 || !Array.isArray(state.trail) || state.trail.length !== state.position + 1 || state.trail[state.position] !== state.stage || state.trail.some(name => !STAGES.includes(name))) return false;
    if (!state.answers || typeof state.answers !== 'object' || Array.isArray(state.answers)) return false;
    if (Object.keys(state.answers).some(axis => !AXES.includes(axis))) return false;
    if (!AXES.every(axis => Array.isArray(state.answers[axis]) && state.answers[axis].every(code => allowed[axis].has(code)) && (axis !== 'category' || state.answers[axis].length <= 1))) return false;
    return Array.isArray(state.completed) && state.completed.every(name => STAGES.slice(1).includes(name));
  }
  function writeHistory(method = 'replaceState') {
    const foreign = history.state;
    const state = foreign && typeof foreign === 'object' && !Array.isArray(foreign)
      ? { ...foreign } : foreign == null ? {} : { lemoonStyleQuizForeignState: foreign };
    state[HISTORY_KEY] = snapshot();
    history[method](state, '', `${location.pathname}${location.search}#style-quiz-${stage}`);
  }
  function updateCategory() {
    const sun = inputs.find(input => input.name === 'category' && input.checked)?.value === 'sun';
    const work = inputs.find(input => input.name === 'use' && input.value === 'work');
    if (work) {
      work.disabled = sun;
      work.closest('label').hidden = sun;
      if (sun) work.checked = false;
    }
    root.querySelectorAll('[data-optical-label][data-sun-label]').forEach(node => {
      node.textContent = sun ? node.dataset.sunLabel : node.dataset.opticalLabel;
    });
  }
  function render(shouldFocus = false) {
    updateCategory();
    intro.hidden = stage !== 'intro';
    form.hidden = stage === 'intro';
    fallback.hidden = true;
    steps.forEach(node => { node.hidden = node.dataset.step !== stage; });
    next.textContent = stage === LAST_STAGE ? root.dataset.resultLabel : root.dataset.nextLabel;
    if (progress) {
      progress.setAttribute('aria-valuenow', String(completed.size));
      progress.querySelectorAll('[data-quiz-segment]').forEach(segment => {
        segment.dataset.complete = String(completed.has(segment.dataset.quizSegment));
        segment.dataset.current = String(segment.dataset.quizSegment === stage);
      });
    }
    status?.classList.add('visually-hidden');
    if (status) status.textContent = stage === 'intro' ? '' : (root.dataset.stepLabel || '').replace('[current]', String(STAGES.indexOf(stage))).replace('[total]', String(steps.length));
    if (shouldFocus) (stage === 'intro' ? start : steps.find(node => node.dataset.step === stage)?.querySelector('[data-quiz-question]'))?.focus();
  }
  function restore(state, shouldFocus) {
    const saved = readSnapshot(state?.[HISTORY_KEY]);
    if (validSnapshot(saved)) {
      stage = saved.stage;
      position = saved.position; trail = [...saved.trail];
      completed = new Set(saved.completed);
      inputs.forEach(input => { input.checked = saved.answers[input.name]?.includes(input.value) || false; });
    } else {
      stage = 'intro'; position = 0; trail = ['intro']; completed = new Set();
      inputs.forEach(input => { input.checked = false; });
    }
    render(shouldFocus);
  }
  function moveTo(destination) {
    writeHistory();
    stage = destination;
    // Only forward navigation adds an entry; drop the obsolete forward branch.
    trail = [...trail.slice(0, position + 1), destination];
    position += 1;
    writeHistory('pushState');
    render(true);
  }
  const restoredStage = readSnapshot(history.state?.[HISTORY_KEY]);
  restore(history.state, validSnapshot(restoredStage) && restoredStage.stage !== 'intro');
  try { writeHistory(); } catch {
    root.classList.remove('lemoon-quiz--enhancing');
    form.hidden = true; intro.hidden = false;
    showFeedback();
    return;
  }
  root.dataset.ready = 'true';
  start.disabled = false;
  start.addEventListener('click', () => moveTo('category'));
  back.addEventListener('click', () => {
    const previous = STAGES[STAGES.indexOf(stage) - 1] || 'intro';
    writeHistory();
    if (position > 0 && trail[position - 1] === previous) history.back();
    else {
      // A restored/direct entry may have no preceding entry owned by this quiz.
      stage = previous; trail[position] = previous;
      writeHistory(); render(true);
    }
  });
  form.addEventListener('change', event => {
    if (event.target.name === 'category') updateCategory();
    writeHistory();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    completed.add(stage);
    if (stage !== LAST_STAGE) { moveTo(STAGES[STAGES.indexOf(stage) + 1]); return; }
    writeHistory();
    render();
    try { location.assign(buildQuizCollectionURL(readAnswers(), config)); }
    catch (error) {
      showFeedback(error instanceof QuizNoMatchesError ? root.dataset.emptyLabel : root.dataset.errorLabel);
      status?.focus();
    }
  });
  view.addEventListener('popstate', event => restore(event.state, true));
  // Rehydrate from the history entry even when the browser rebuilds the document.
  view.addEventListener('pageshow', event => restore(history.state, event.persisted && stage !== 'intro'));
}
if (typeof document !== 'undefined') {
  document.querySelectorAll('[data-style-quiz]').forEach(initializeQuiz);
  document.addEventListener('shopify:section:load', event => {
    if (event.target.matches?.('[data-style-quiz]')) initializeQuiz(event.target);
    event.target.querySelectorAll('[data-style-quiz]').forEach(initializeQuiz);
  });
}
