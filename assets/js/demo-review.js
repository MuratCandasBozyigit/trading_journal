import {review} from './review.js?v=journal2';

// The public demo never sends journal data to a server.
function openStore(){
    return new Promise((resolve,reject)=>{
        const req=indexedDB.open('tradeolog-journal',1);
        req.onupgradeneeded=()=>req.result.createObjectStore('trades',{keyPath:'id'});
        req.onsuccess=()=>resolve(req.result);
        req.onerror=()=>reject(req.error);
    });
}
function transaction(db,method,value){
    return new Promise((resolve,reject)=>{
        const tx=db.transaction('trades',method==='getAll'?'readonly':'readwrite');
        const store=tx.objectStore('trades');
        const request=method==='getAll'?store.getAll():store[method](value);
        tx.oncomplete=()=>resolve(request.result);
        tx.onabort=()=>reject(tx.error);
    });
}
const host=document.querySelector('#review');
let db, saved=[];
try {db=await openStore();saved=await transaction(db,'getAll')} catch {db=null}
const now=new Date();
const samples=[120,-85,230,140,-74,53,215,-51,-64,170,62,94,-35,81,230,-112,260,75].map((pnl,i)=>({
    id:'demo-'+i,sample:true,pnl,currency:'USD',date:new Date(now.getFullYear(),now.getMonth(),[1,2,3,3,5,8,9,10,10,11,12,15,16,17,19,20,22,23][i],10+i%6,15),
    entryReason:i===2?(document.documentElement.lang==='tr'?'Londra dibinin altından dönüşü ve IFVG kapanışını bekledim.':'I waited for a reversal below the London low and a close through the IFVG.'):'',
    exitNotes:i===2?(document.documentElement.lang==='tr'?'Önceki günün tepesinde hedefe ulaştım.':'I took profit at the previous day’s high.'):'',
    symbol:['XAUUSD','EURUSD','NAS100','GBPUSD'][i%4],setup:['FVG','CISD','IFVG'][i%3],side:i%2?'short':'long'
}));
function render(){
    const lang=document.documentElement.lang||'en';
    review(host,[...samples,...saved],'USD',lang,{
        available:!!db,
        async save(row){
            if(!db)throw Error('storage');
            await transaction(db,'put',row);
            saved=[row,...saved.filter(r=>r.id!==row.id)];
        },
        async remove(row){
            await transaction(db,'delete',row.id);
            saved=saved.filter(r=>r.id!==row.id);
        }
    });
}
render();
new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
