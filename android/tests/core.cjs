const assert=require('node:assert/strict');require('../app/src/main/assets/mission-data.js');const C=require('../app/src/main/assets/core.js');
const WC = require('../app/src/main/assets/comparison.js');
const at=x=>new Date(x).getTime();let tests=0;function test(name,fn){fn();console.log('PASS '+name);tests++}
process.env.TZ='Europe/Bucharest';
test('all thirteen challenges preserve Apple content and default targets',()=>{assert.equal(MISSIONS.length,13);for(const m of MISSIONS){assert.ok(m.instructions.length>60);assert.ok(m.title&&m.subtitle&&m.countingHint);assert.equal(C.step(m.id).target,m.target)}});
test('weekday plans roll to Monday',()=>{let a=C.alarm();assert.equal(C.nextFire(a,at('2026-11-06T08:00:00+02:00')),at('2026-11-09T07:00:00+02:00'))});
test('one-shot dated alarms expire',()=>{let a=C.alarm();a.scheduleMode='dated';a.datedAt=at('2026-11-05T10:00:00+02:00');assert.equal(C.occurrences(a,at('2026-11-05T09:00:00+02:00')).length,1);assert.equal(C.nextFire(a,a.datedAt),null)});
test('work rest cycles and pause',()=>{let a=C.alarm();a.scheduleMode='rotation';a.cycleStart=at('2026-11-01T00:00:00+02:00');a.pausedUntil=at('2026-11-03T00:00:00+02:00');assert.equal(C.nextFire(a,at('2026-11-01T00:00:00+02:00')),at('2026-11-05T07:00:00+02:00'))});
test('skip and override cannot duplicate a day',()=>{let a=C.alarm();a.skippedDates=['2026-11-05'];a.nextOverride=at('2026-11-06T06:00:00+02:00');let dates=C.occurrences(a,at('2026-11-05T00:00:00+02:00'),3);assert.deepEqual(dates,[at('2026-11-06T06:00:00+02:00'),at('2026-11-09T07:00:00+02:00'),at('2026-11-10T07:00:00+02:00')])});
test('spring DST keeps wall-clock time',()=>{let a=C.alarm();a.weekdays=[];let fire=C.nextFire(a,at('2026-03-28T08:00:00+02:00'));assert.equal(fire,at('2026-03-29T07:00:00+03:00'))});
test('autumn DST keeps wall-clock time',()=>{let a=C.alarm();a.weekdays=[0];assert.equal(C.nextFire(a,at('2026-10-24T08:00:00+03:00')),at('2026-10-25T07:00:00+02:00'))});
test('streak merges multiple completions on the same date',()=>{let records=['2026-11-04T07:00:00+02:00','2026-11-04T08:00:00+02:00','2026-11-03T07:00:00+02:00'].map(x=>({date:at(x)}));assert.equal(C.streak(records,at('2026-11-05T08:00:00+02:00')),2)});
test('intentions ignore punctuation case and diacritics',()=>assert.equal(C.normalize('Today, I will start SMALL!'),C.normalize('today I will start small.')));
test('wake comparison alternates six alarm mornings and preserves recorded outcomes across recovery', () => {
    const alarm = C.alarm();
    const alternate = WC.starters()[0];
    let comparisons = [WC.create(alarm, alternate)];
    for (let index = 0; index < 6; index++) {
        const startedAt = at(`2026-12-0${index + 1}T07:00:00+02:00`);
        const session = {id: C.uid(), alarm, steps: alarm.route, startedAt, practice: false};
        WC.recordStart(comparisons, {...session, id: 'practice', practice: true});
        assert.equal(comparisons[0].mornings.length, index);
        WC.recordStart(comparisons, session);
        assert.equal(session.comparisonSide, index % 2);
        assert.deepEqual(session.steps, index % 2 ? alternate.steps : alarm.route);
        comparisons = JSON.parse(JSON.stringify(comparisons));
        if (index === 2) session.steps = [C.step('stretch')];
        WC.recordEnd(comparisons, session, index === 3 ? 'leftEarly' : 'finished', 'Okay', startedAt + (index + 1) * 10000);
        WC.recordStart(comparisons, {...session, id: 'duplicate'});
        assert.equal(comparisons[0].mornings.length, index + 1);
    }
    const [comparison] = comparisons;
    assert.equal(WC.logged(comparison), 6);
    assert.equal(WC.active(comparison), false);
    assert.deepEqual(comparison.mornings.map(item => item.outcome),
        ['finished', 'finished', 'adapted', 'leftEarly', 'finished', 'finished']);
    assert.equal(WC.medianSeconds(comparison, 0), 30);
    assert.equal(WC.medianSeconds(comparison, 1), 40);
    assert.equal(WC.active(WC.example()), false);
});
console.log(tests+' core tests passed');
