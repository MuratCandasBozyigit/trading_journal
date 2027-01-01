import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scenario} from '../assets/js/market-impact.js';
test('USD payroll and inverse employment indicators',()=>{
    assert.deepEqual(scenario('Non-Farm Employment Change','USD',true).chips,['USD ↑','EUR/USD ↓','XAU/USD ↓','Nasdaq 100 ↕']);
    assert.equal(scenario('Unemployment Rate','USD',true).chips[0],'USD ↓');
});
test('Pair direction, inventories and unknown events',()=>{
    assert.equal(scenario('CPI','JPY',false).chips[1],'USD/JPY ↑');
    assert.equal(scenario('GDP','EUR',true).chips[1],'EUR/USD ↑');
    assert.equal(scenario('Crude Oil Inventories','USD',true).chips[0],'WTI ↓');
    assert.ok(scenario('Speech','USD',true).chips.every(c=>c.endsWith('↕')));
});
