import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stats} from '../assets/js/review.js';
test('profit factor and expectancy include flat trades',()=>assert.deepEqual(stats([120,-60,0].map(pnl=>({pnl}))),{sum:60,wins:1,avg:20,factor:2}));
test('no loss or empty sample',()=>{assert.equal(stats([]).avg,null);assert.equal(stats([{pnl:2}]).factor,null)});
