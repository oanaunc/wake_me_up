(function (root) {
'use strict';
const C = root.Core;
const morningsPerRoute = 3;
const target = morningsPerRoute * 2;
const logged = comparison => comparison.mornings.filter(morning => morning.outcome !== 'inProgress').length;
const active = comparison => !comparison.ended && logged(comparison) < target;
const nextSide = comparison => comparison.mornings.length % 2;
const repeating = alarm => alarm.enabled && !alarm.isNap &&
    (alarm.scheduleMode === 'rotation' || alarm.scheduleMode === 'weekly' && alarm.weekdays.length > 0);

function sameSteps(first, second) {
    return first.length === second.length && first.every((step, index) => {
        const other = second[index];
        return step.mission === other.mission && step.target === other.target &&
            step.difficulty === other.difficulty && step.intention === other.intention &&
            step.destinationID === other.destinationID;
    });
}

function starters() {
    return [
        {name: 'Light and stretch', steps: [C.step('daylight'), C.step('stretch')]},
        {name: 'Focus and march', steps: [C.step('sunTaps'), C.step('march')]},
        {name: 'Breathe and sip', steps: [C.step('breathe'), C.step('water')]}
    ];
}

function create(alarm, other) {
    return {
        id: C.uid(), alarmID: alarm.id, alarmLabel: alarm.label,
        routes: structuredClone([{name: 'Current route', steps: alarm.route}, other]),
        mornings: [], ended: false
    };
}

function recordStart(comparisons, session) {
    if (session.practice) return;
    const comparison = comparisons.find(item => item.alarmID === session.alarm.id && active(item));
    if (!comparison || comparison.mornings.length >= target ||
        comparison.mornings.some(item => item.outcome === 'inProgress' ||
            C.localDate(item.startedAt) === C.localDate(session.startedAt))) return;
    const side = nextSide(comparison);
    comparison.mornings.push({id: session.id, startedAt: session.startedAt, side, outcome: 'inProgress'});
    session.steps = structuredClone(comparison.routes[side].steps);
    session.comparisonSide = side;
}

function recordEnd(comparisons, session, outcome, mood, now = Date.now()) {
    if (session.practice) return;
    for (const comparison of comparisons) {
        const morning = comparison.mornings.find(item => item.id === session.id && item.outcome === 'inProgress');
        if (!morning) continue;
        if (outcome === 'finished' && !sameSteps(session.steps, comparison.routes[morning.side].steps)) {
            outcome = 'adapted';
        }
        morning.outcome = outcome;
        if (outcome === 'finished') morning.seconds = Math.round(Math.max(0, now - morning.startedAt) / 1000);
        morning.mood = mood;
        return;
    }
}

function end(comparison) {
    for (const morning of comparison.mornings) {
        if (morning.outcome === 'inProgress') morning.outcome = 'leftEarly';
    }
    comparison.ended = true;
}

function medianSeconds(comparison, side) {
    const samples = comparison.mornings
        .filter(morning => morning.side === side && Number.isInteger(morning.seconds))
        .map(morning => morning.seconds).sort((a, b) => a - b);
    if (!samples.length) return null;
    return Math.floor((samples[Math.floor(samples.length / 2)] + samples[Math.floor((samples.length - 1) / 2)]) / 2);
}

function example() {
    const routes = starters();
    const comparison = create({id: 'example', label: 'Weekday alarm', route: routes[0].steps}, routes[1]);
    comparison.routes[0].name = routes[0].name;
    comparison.mornings = [69, 108, 81, null, 73, 132].map((seconds, index) => {
        const date = new Date();
        date.setDate(date.getDate() - 7 + index);
        return {
            id: 'example-' + index, startedAt: +date, side: index % 2,
            outcome: seconds === null ? 'leftEarly' : 'finished', seconds,
            mood: seconds === null ? null : index % 2 ? 'Okay' : 'Bright'
        };
    });
    return comparison;
}

const api = {morningsPerRoute, target, logged, active, nextSide, repeating, sameSteps, starters, create, recordStart, recordEnd, end, medianSeconds, example};
root.WakeComparison = api;
if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
