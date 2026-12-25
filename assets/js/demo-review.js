import {review} from './review.js';
const now=new Date();
const rows=[120,-85,230,140,-74,53,215,-51,-64,170,62,94,-35,81,230,-112,260,75].map((pnl,i)=>({
    pnl,currency:'USD',date:new Date(now.getFullYear(),now.getMonth(),[1,2,3,3,5,8,9,10,10,11,12,15,16,17,19,20,22,23][i],12),
    symbol:['XAUUSD','EURUSD','NAS100','GBPUSD'][i%4],setup:['FVG','CISD','IFVG'][i%3]
}));
function render(){review(document.querySelector('#review'),rows,'USD',document.documentElement.lang||'en',true)}
render();
new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
