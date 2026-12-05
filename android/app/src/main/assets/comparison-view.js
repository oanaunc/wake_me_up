'use strict';
const WC = WakeComparison;
let comparisonAlarmID = '', comparisonRouteIndex = 0, comparisonDetail = '';

function comparisonLink() {
    const active = S.comparisons.find(WC.active);
    const detail = active ? `${WC.logged(active)} of ${WC.target} mornings logged` : 'Try two routes with the same alarm.';
    return `<button class="card row between comparison-link" data-action="screen:comparison">
        ${icon('route')}<span class="grow"><strong>Wake-up comparison</strong><span class="small">${detail}</span></span>${icon('arrow')}
    </button>`;
}

function comparisonSetup() {
    const alarms = S.alarms.filter(WC.repeating);
    const alarm = alarms.find(item => item.id === comparisonAlarmID) || alarms[0];
    const routes = [...WC.starters(), ...S.presets]
        .filter(route => route.steps.length && (!alarm || !WC.sameSteps(alarm.route, route.steps)));
    if (!routes[comparisonRouteIndex]) comparisonRouteIndex = 0;
    return {alarms, alarm, routes, other: routes[comparisonRouteIndex]};
}

function comparisonScreen() {
    const current = S.comparisons.find(WC.active);
    const past = S.comparisons.filter(item => !WC.active(item)).reverse();
    const {alarms, alarm, routes, other} = comparisonSetup();
    const recent = current?.mornings.at(-1);
    const next = current && (!alarms.some(item => item.id === current.alarmID)
        ? 'Enable this repeating alarm to continue.'
        : recent?.outcome === 'inProgress'
            ? `In progress · ${current.routes[recent.side].name}`
            : `Next route · ${current.routes[WC.nextSide(current)].name}`);
    const setup = card(`<p>Alternate between two routes three times each. Compare how often you finish, how long it takes, and how you feel afterward.</p>
        ${alarm && other ? `
            <label class="field">Repeating alarm ${select('alarm', alarm.id, alarms.map(item => [item.id, `${item.label} · ${timeOf(item)}`]), 'comparison')}</label>
            <div class="field col"><strong>First route</strong><span>${esc(routeText(alarm))}</span></div>
            <label class="field">Second route ${select('route', comparisonRouteIndex, routes.map((route, index) => [index, route.name]), 'comparison')}</label>
            <p>${esc(routeText({route: other.steps}))}</p>
            ${btn('Practice the second route', 'comparisonPractice', 'play', 'textbutton')}
            ${btn('Start comparison', 'comparisonStart', 'route')}
            <p class="small">A morning counts when you open its route from the alarm. Practice doesn’t count.</p>
        ` : '<p><strong>Set and enable a repeating alarm from Morning to begin.</strong></p>'}`);
    modal('Wake-up comparison', `
        ${current ? card(`<h3>${esc(current.alarmLabel)}</h3>
            <progress aria-label="Mornings logged" value="${WC.logged(current)}" max="${WC.target}"></progress>
            <strong>${WC.logged(current)} of ${WC.target} mornings logged</strong>
            <p>${esc(next)}</p>${btn('End comparison', 'comparisonEnd', '', 'textbutton')}`, 'comparison-progress') + comparisonResults(current) : setup}
        ${past.length ? `<h3>Past comparisons</h3>${past.map(item =>
            btn(`${item.alarmLabel} · ${WC.logged(item)}/${WC.target}`, 'comparisonDetail:' + item.id, 'arrow', 'card row between')).join('')}` : ''}
        ${btn('View example results', 'screen:comparisonExample', 'arrow', 'card row between')}
    `);
}

function comparisonResults(comparison) {
    const outcomes = {inProgress: 'In progress', finished: 'Finished', adapted: 'Used a gentle alternative', leftEarly: 'Ended early'};
    const metrics = comparison.routes.map((route, index) => {
        const mornings = comparison.mornings.filter(item => item.side === index && item.outcome !== 'inProgress');
        const finished = mornings.filter(item => item.outcome === 'finished').length;
        const median = WC.medianSeconds(comparison, index);
        const duration = median !== null && (median >= 60 ? `${Math.floor(median / 60)} min ${median % 60} sec` : `${median} sec`);
        return card(`<h3>${esc(route.name)}</h3><p>${esc(routeText({route: route.steps}))}</p>
            <progress aria-hidden="true" value="${finished}" max="${WC.morningsPerRoute}"></progress>
            <strong>${mornings.length ? `${finished} of ${mornings.length} logged mornings finished as planned` : 'No mornings logged yet'}</strong>
            ${duration ? `<p class="small">${duration} median from opening to saving</p>` : ''}`, index ? 'peach' : 'green');
    }).join('');
    const log = comparison.mornings.map(item => `<div class="comparison-log-item">
        <strong>${fmt(item.startedAt, {weekday: 'long', month: 'short', day: 'numeric'})}</strong>
        <span>${esc(comparison.routes[item.side].name)} · ${outcomes[item.outcome]}</span>
        ${item.mood ? `<span class="small">${esc(item.mood)}</span>` : ''}
    </div>`).join('');
    return `<div class="comparison-routes">${metrics}</div>${log ? card(`<h3>Morning log</h3>${log}`) : ''}`;
}

function comparisonDetailScreen() {
    const comparison = S.comparisons.find(item => item.id === comparisonDetail);
    if (!comparison) { openScreen('comparison'); return; }
    const alarm = S.alarms.find(item => item.id === comparison.alarmID);
    const actions = alarm && WC.logged(comparison) > 0 && !S.comparisons.some(WC.active)
        ? card(`<h3>Choose a route for ${esc(alarm.label)}</h3>${comparison.routes.map((route, index) =>
            WC.sameSteps(alarm.route, route.steps)
                ? `<p>${esc(route.name)} is set</p>`
                : btn(`Use ${route.name.toLowerCase()}`, 'comparisonApply:' + index, 'check')).join('')}`)
        : '';
    modal('Comparison results', comparisonResults(comparison) + actions);
}

function comparisonAction(action, id) {
    if (action === 'comparisonDetail') {
        comparisonDetail = id;
        openScreen('comparisonDetail');
        return;
    }
    const old = structuredClone(S.comparisons);
    if (action === 'comparisonStart' || action === 'comparisonPractice') {
        const {alarm, other} = comparisonSetup();
        if (!alarm || !other) return;
        if (action === 'comparisonPractice') {
            startSession({...alarm, route: other.steps}, true);
            return;
        }
        if (S.comparisons.some(WC.active)) return;
        S.comparisons.push(WC.create(alarm, other));
    } else if (action === 'comparisonEnd') {
        const comparison = S.comparisons.find(WC.active);
        if (!comparison) return;
        WC.end(comparison);
    } else if (action === 'comparisonApply') {
        const comparison = S.comparisons.find(item => item.id === comparisonDetail);
        const alarm = S.alarms.find(item => item.id === comparison?.alarmID);
        const route = comparison?.routes[Number(id)];
        if (!alarm || !route || !WC.logged(comparison) || S.comparisons.some(WC.active)) return;
        const previous = alarm.route;
        alarm.route = structuredClone(route.steps);
        for (const step of alarm.route) {
            if (step.destinationID && !S.destinations.some(destination => destination.id === step.destinationID)) {
                step.destinationID = null;
            }
        }
        if (!save()) alarm.route = previous;
        render();
        return;
    }
    if (!save()) S.comparisons = old;
    render();
}
