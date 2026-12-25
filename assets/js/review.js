export function stats(rows) {
    const sum = rows.reduce((v,r)=>v+r.pnl,0);
    const gain = rows.reduce((v,r)=>v+Math.max(r.pnl,0),0);
    const loss = gain-sum;
    return {sum, wins: rows.filter(r=>r.pnl>0).length, avg:rows.length?sum/rows.length:null,
        factor:loss>1e-8?gain/loss:null};
}
export function review(el, input, initial='USD', lang='tr', demo=false) {
    const tr=lang==='tr', t=(a,b)=>tr?a:b;
    const rows=input.filter(r=>Number.isFinite(r.pnl)&&Number.isFinite(+new Date(r.date)))
        .map(r=>({...r,date:new Date(r.date)})).sort((a,b)=>a.date-b.date);
    let currency=initial, month=new Date(rows.at(-1)?.date??Date.now()), day=0, setup='';
    month.setDate(1);
    function add(parent,tag,text,cls=''){
        const n=document.createElement(tag);
        n.className=cls;n.textContent=text;parent.append(n);return n;
    }
    function draw(){
        el.replaceChildren();
        const fmt=new Intl.NumberFormat(lang,{style:'currency',currency,maximumFractionDigits:2});
        const money=v=>v==null?'—':fmt.format(v);
        const tone=v=>v>0?'up':v<0?'down':'';
        const head=add(el,'div','','rv-head');
        add(head,'h2',t('Aylık günlük','Monthly journal'));
        function select(label,values,current,change){
            const n=add(head,'select','');n.setAttribute('aria-label',label);
            for(const [v,s] of values)n.add(new Option(s,v,false,v===current));
            n.onchange=()=>{change(n.value);day=0;draw()};
        }
        select(t('Para birimi','Currency'),[...new Set([initial,...rows.map(r=>r.currency)])].map(v=>[v,v]),currency,v=>currency=v);
        select(t('Strateji','Setup'),[['',t('Tüm stratejiler','All setups')],...[...new Set(rows.map(r=>r.setup).filter(Boolean))].map(v=>[v,v])],setup,v=>setup=v);
        const nav=add(head,'div','','rv-nav');
        const flip=delta=>{month.setMonth(month.getMonth()+delta);day=0;draw()};
        const prev=add(nav,'button','‹');prev.type='button';prev.ariaLabel=t('Önceki ay','Previous month');prev.onclick=()=>flip(-1);
        add(nav,'strong',month.toLocaleDateString(lang,{month:'long',year:'numeric'}));
        const next=add(nav,'button','›');next.type='button';next.ariaLabel=t('Sonraki ay','Next month');next.onclick=()=>flip(1);
        const y=month.getFullYear(),m=month.getMonth();
        const list=rows.filter(r=>r.currency===currency&&r.date.getMonth()===m&&r.date.getFullYear()===y&&(!setup||r.setup===setup));
        const s=stats(list), metrics=add(el,'div','','rv-metrics');
        for(const [label,value] of [[t('Net K/Z','Net P&L'),money(s.sum)],[t('Kazanma oranı','Win rate'),list.length?(100*s.wins/list.length).toFixed(1)+'%':'—'],[t('İşlem başına','Expectancy'),money(s.avg)],[t('Kâr faktörü','Profit factor'),s.factor?.toFixed(2)??'—']]){
            const card=add(metrics,'div','');add(card,'small',label);add(card,'strong',value);
        }
        const grid=add(el,'div','','rv-grid'),cal=add(grid,'div','','rv-cal');
        for(let i=0;i<7;i++)add(cal,'small',new Date(2024,0,i+1).toLocaleDateString(lang,{weekday:'short'}));
        for(let i=0;i<(month.getDay()+6)%7;i++)add(cal,'span','');
        for(let d=1;d<=new Date(y,m+1,0).getDate();d++){
            const part=list.filter(r=>r.date.getDate()===d), net=stats(part).sum;
            const btn=add(cal,'button',d,tone(net));btn.type='button';btn.disabled=!part.length;
            btn.setAttribute('aria-pressed',String(day===d));
            if(part.length){
                add(btn,'b',new Intl.NumberFormat(lang,{notation:'compact',maximumFractionDigits:1,signDisplay:'exceptZero'}).format(net));
                btn.title=money(net);btn.onclick=()=>{day=day===d?0:d;draw()};
            }
        }
        const side=add(grid,'div','','rv-side');
        add(side,'h3',t('Birikimli K/Z','Cumulative P&L')+' · '+currency);
        const points=[0];for(const r of list)points.push(points.at(-1)+r.pnl);
        const hi=Math.max(...points),lo=Math.min(...points);
        if(list.length){
            const coords=points.map((v,i)=>[i*300/list.length,94-88*(v-lo)/(hi-lo||1)].join(',')).join(' ');
            const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
            svg.setAttribute('viewBox','0 0 300 100');svg.setAttribute('aria-label',money(s.sum));svg.setAttribute('role','img');
            svg.innerHTML='<polygon points="0,100 '+coords+' 300,100" fill="currentColor" opacity=".09"/><polyline points="'+coords+'" stroke="currentColor" stroke-width="2.5" fill="none"/>';
            svg.classList.add(tone(s.sum)||'flat');side.append(svg);
        }
        const detail=day?list.filter(r=>r.date.getDate()===day):list;
        const bar=add(side,'div','','rv-line');
        add(bar,'h3',(day?new Date(y,m,day).toLocaleDateString(lang):t('Tüm ay','Full month'))+' · '+detail.length);
        if(day)add(bar,'button',t('Ayı göster','Show month')).onclick=()=>{day=0;draw()};
        const ledger=add(side,'div','','rv-list');
        if(!detail.length)add(ledger,'p',t('Bu seçimde kapanmış işlem yok.','No closed trades for this selection.'));
        for(const r of detail.slice().reverse()){
            const item=add(ledger,'div','','rv-line'),left=add(item,'div','');
            add(left,'b',r.symbol);add(left,'small',[r.date.toLocaleDateString(lang,{day:'numeric',month:'short'}),r.setup].filter(Boolean).join(' · '));
            add(item,'strong',money(r.pnl),tone(r.pnl));
        }
        if(demo){
            const form=add(el,'form','','rv-form');
            add(form,'small',t('Demo · Kayıtlar sayfa yenilenince sıfırlanır','Demo · Entries reset on reload'));
            for(const [name,label] of [['symbol',t('Sembol','Symbol')],['setup',t('Strateji','Setup')],['pnl',t('Net K/Z','Net P&L')+' '+currency]]){
                const field=add(form,'input','');field.name=name;field.placeholder=label;field.ariaLabel=label;field.required=true;field.maxLength=28;
                if(name==='pnl'){field.type='number';field.step='0.01'}else field.pattern='.*\\S.*';
            }
            add(form,'button',t('+ İşlem ekle','+ Add trade'));
            form.onsubmit=e=>{e.preventDefault();const data=Object.fromEntries(new FormData(form));
                rows.push({...data,symbol:data.symbol.trim().toUpperCase(),setup:data.setup.trim(),currency,pnl:Number(data.pnl),date:new Date(y,m,day||1,12)});
                rows.sort((a,b)=>a.date-b.date);setup='';draw()};
            add(form,'small',t('Kayıt günü','Entry date')+' · '+new Date(y,m,day||1).toLocaleDateString(lang));
        }
    }
    draw();
}
