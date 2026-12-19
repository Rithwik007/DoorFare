// The build supplies core's public entry. All journey wording and display values belong to core.
function start(core: typeof import('../../packages/core/src/index.ts')) {
  function get(id: string) {
    const node = document.getElementById(id);
    if (!node) throw Error('Missing page control');
    return node;
  }
  function make(tag: string, style: string, text = '') {
    const el = document.createElement(tag);
    el.className = style;
    el.textContent = text;
    return el;
  }
  function arrivalInput() {
    const field = get('arrival');
    if (!('value' in field) || typeof field.value !== 'string') throw Error('Missing arrival');
    return field;
  }
  const input = arrivalInput();
  const parsed = core.parseSample(JSON.parse(get('sample').textContent ?? ''));
  if (!parsed.ok) throw Error('Invalid embedded sample');
  const sample = parsed.value;
  const recorded = core.plan(sample);
  if (!recorded.ok) throw Error('Invalid baseline');
  const baseline = recorded.value;

  // Preserve the replay's full evidence annotation while giving it a quieter style.
  function line(parent: HTMLElement, text: string, code?: string) {
    const split = text.indexOf('  [');
    const item = make('div', 'detail');
    item.append(make('span', 'sentence', split < 0 ? text : text.slice(0,split)));
    if (split >= 0) item.append(make('span', 'evidence', text.slice(split)));
    if (code) item.append(make('code', 'reason', code));
    parent.append(item);
  }

  function show(edit: string | null) {
    const result = core.replayView(sample, edit);
    if (!result.ok) {
      const reason = core.explainArrivalError(result.error);
      get('error').textContent = reason.text;
      get('error-code').textContent = reason.code;
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    const view = result.value;
    const lines = core.renderReplay(view).split('\n');
    const scenario = view.selected === 'scenario';
    const rowIndex = scenario ? 1 : 0;
    const row = view.rows[rowIndex];
    const rowText = lines[5 + rowIndex];
    const other = core.plan(sample, view.rows[1]?.arrival);
    if (!row || !rowText || !other.ok) throw Error('Invalid comparison');
    const comparison = core.explainPlan(sample, other.value, baseline);
    const why = scenario ? comparison : core.explainPlan(sample, baseline);

    input.removeAttribute('aria-invalid');
    get('error').textContent = '';
    get('error-code').textContent = '';
    if (!scenario) input.value = row.arrival ?? '';
    get('status').textContent = view.label;
    get('unknown').textContent = lines[1] ?? '';
    get('section-title').textContent = lines[3] ?? '';
    // Read the formatted table cells verbatim, including missing values and seconds.
    const [summary, annotation] = rowText.split('  [');
    const cells = summary?.split(' | ');
    if (!cells || cells.length !== 6 || !annotation) throw Error('Invalid replay row');
    for (const [i,id] of ['selected-arrival','ready','earliest','service','gate','alternative'].entries())
      get(id).textContent = cells[i] ?? '';
    get('row-evidence').textContent = '[' + annotation;
    get('summary').setAttribute('data-state', view.status);
    const journey = get('journey');
    const fares = get('fares');
    const backup = get('backup');
    const connection = get('connection');
    const difference = get('comparison');
    for (const area of [journey, fares, backup, connection, difference]) area.replaceChildren();

    const end = lines.indexOf(view.journey[0] ?? '');
    get('journey-title').textContent = lines[end - 1] ?? '';
    get('fare-title').textContent = lines[lines.length - view.fares.length - 1] ?? '';
    let day = journey;
    for (const text of view.journey) {
      if (!text) continue;
      const sentence = text.split('  [')[0];
      if (sentence === why.connection.text) line(connection, text, why.connection.code);
      else if (why.backup && sentence === why.backup.text) line(backup, text, why.backup.code);
      else if (!text.includes('  [')) {
        day = make('section', 'day');
        day.append(make('h3','day-label', text));
        journey.append(day);
      } else {
        line(day, text, sentence === why.sources.text ? why.sources.code : undefined);
      }
    }
    for (const text of view.fares)
      line(fares, text, why.fare && text.split('  [')[0] === why.fare.text ? why.fare.code : undefined);
    if (view.comparison && comparison.comparison) line(difference, view.comparison, comparison.comparison.code);
    get('comparison-card').hidden = !view.comparison;
    get('backup-card').hidden = !why.backup;
    get('compare-title').textContent = scenario ? 'Change from the default' : 'If the listing time holds';
  }

  get('editor').addEventListener('submit', event => {
    event.preventDefault();
    if (typeof input.value === 'string') show(input.value);
  });
  get('reset').addEventListener('click', () => {
    show(null);
    input.focus();
  });
  show(null);
}
