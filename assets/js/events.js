import {scenario} from './market-impact.js';
(() => {
    const byId=id=>document.getElementById(id);
    const periods=byId('periods'), list=byId('event-list'), status=byId('event-status');
    const currency=byId('currency-filter'), high=byId('high-only');
    const sources={
        'Forex Factory':'https://www.forexfactory.com/calendar',
        Fed:'https://www.federalreserve.gov/newsevents/calendar.htm',
        FOMC:'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm',
        ECB:'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html',
        BEA:'https://www.bea.gov/news/schedule'
    };
    const titles={
        'Gross Domestic Product':'ABD gayrisafi yurt içi hasıla (GSYH)',
        'Personal Income and Outlays':'ABD kişisel gelir ve harcamalar (PCE)',
        'U.S. International Trade in Goods and Services':'ABD dış ticaret dengesi',
        'ECB monetary policy meeting':'ECB para politikası toplantısı',
        'FOMC meeting · Day 2':'Fed faiz toplantısı · 2. gün',
        'Non-Farm Employment Change':'Tarım dışı istihdam (NFP)',
        'Unemployment Rate':'İşsizlik oranı',
        'CPI m/m':'Aylık tüketici enflasyonu (CPI)',
        'CPI y/y':'Yıllık tüketici enflasyonu (CPI)'
    };
    const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul'});
    const add=(parent,tag,text)=>{
        const item=document.createElement(tag);
        item.textContent=text;parent.append(item);return item;
    };
    const sim=byId('sim-event'), fx=byId('sim-currency');
    for(const c of ['USD','EUR','GBP','JPY','CAD','AUD','NZD','CHF','TRY','CNY'])fx.add(new Option(c,c));
    const indicators=['CPI','Interest Rate','Non-Farm Employment Change','Unemployment Rate','GDP','Crude Oil Inventories'];
    function present(host,title,code,tr){
        host.replaceChildren();
        const actions=add(host,'div','');actions.className='outcomes';
        const answer=add(host,'div','');answer.setAttribute('aria-live','polite');
        function choose(above){
            const {chips,note}=scenario(title,code,above,tr);
            answer.replaceChildren();
            for(const value of chips)add(answer,'span',value);
            add(answer,'p',note);
            [...actions.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(above===(i===0))));
        }
        for(const above of [true,false]){
            const btn=add(actions,'button',above?(tr?'Beklenti üstü':'Above forecast'):(tr?'Beklenti altı':'Below forecast'));
            btn.onclick=()=>choose(above);
        }
        choose(true);
        add(host,'small',tr?'↕ Belirsiz · Koşullu örnek, fiyat tahmini değil.':'↕ Uncertain · Conditional illustration, not a forecast.');
    }
    let lastView, period=0, feed, failed=false;
    function render(){
        const lang=document.documentElement.lang;
        const tr=lang==='tr', t=(a,b)=>tr?a:b;
        if(byId('nav-calendar'))byId('nav-calendar').textContent=({tr:'Takvim',fr:'Calendrier',de:'Kalender',es:'Calendario'})[lang]||'Calendar';
        const levels={High:t('Yüksek','High'),Medium:t('Orta','Medium'),Low:t('Düşük','Low')};
        const legend=byId('legend');
        legend.replaceChildren();
        for(const [k,v] of Object.entries(levels))add(legend,'span',v).className=k;
        add(legend,'small',t('Beklenen oynaklık','Expected volatility'));
        byId('sim-title').textContent=t('Etki simülatörü · Örnek senaryo','Impact simulator · Example');
        if(!sim.length||sim.lang!==lang){
            const previous=sim.value;
            sim.lang=lang;sim.replaceChildren();
            const names=['Enflasyon (CPI)','Politika faizi','ABD istihdamı (NFP)','İşsizlik oranı','Büyüme (GSYH)','ABD petrol stokları'];
            indicators.forEach((v,i)=>sim.add(new Option(tr?names[i]:v,v)));
            sim.value=previous||'CPI';
            sim.onchange=fx.onchange=()=>{
                fx.disabled=[indicators[2],indicators[5]].includes(sim.value);
                if(fx.disabled)fx.value='USD';
                present(byId('simulation'),sim.value,fx.value,tr);
            };
            sim.onchange();
        }
        byId('agenda-title').textContent=t('Ekonomik takvim','Economic calendar');
        document.title=tr?'Ekonomik Takvim | İstanbul Saatiyle Forex Verileri – Tradeolog':'Economic Calendar | Tradeolog';
        byId('impact-label').textContent=t('Yüksek etki','High impact');
        high.title=t('Yalnızca kaynakta yüksek etki olarak işaretlenenler','Only events rated high by the source');
        currency.ariaLabel=t('Para birimi','Currency');
        const selected=currency.value;
        currency.replaceChildren(new Option(t('Tüm para birimleri','All currencies'),''));
        for(const code of [...new Set(feed?.items.map(r=>r.currency)||[])].sort())currency.add(new Option(code,code));
        currency.value=selected;
        [t('Yaklaşan','Upcoming'),t('Bugün','Today'),t('Yarın','Tomorrow'),t('7 gün','7 days')].forEach((label,i)=>{
            const btn=periods.children[i]||add(periods,'button','');
            btn.textContent=label;btn.setAttribute('aria-pressed',String(period===i));
            btn.onclick=()=>{period=i;list.scrollTop=0;render()};
        });
        if(!feed){
            status.textContent=failed?t('Takvim alınamadı. Kaynak bağlantısını kullanabilirsin.','Calendar unavailable. Use the source link.'):'…';
            return;
        }
        const now=Date.now(), today=day.format(now),tomorrow=day.format(now+86400000),end=day.format(now+7*86400000);
        const rows=feed.items.filter(r=>{
            const d=r.date.slice(0,10);
            if(currency.value&&r.currency!==currency.value||high.checked&&r.impact!=='High')return false;
            if(period===1)return d===today;
            if(period===2)return d===tomorrow;
            if(period===3)return d>=today&&d<end;
            return r.date.length===10?d>=today:Date.parse(r.date)>=now;
        });
        const dateFmt=new Intl.DateTimeFormat(lang,{timeZone:'Europe/Istanbul',weekday:'short',day:'numeric',month:'short'});
        const updated=new Date(feed.updated).toLocaleString(lang,{timeZone:'Europe/Istanbul',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
        status.textContent=[rows.length+' '+t('etkinlik','events'),updated,
            failed||now-Date.parse(feed.updated)>7200000?t('Eski veri','Older data'):'',
            !feed.missing?.includes('Forex Factory')&&!feed.items.some(r=>r.source==='Forex Factory'&&Date.parse(r.date)>now)?t('Forex Factory haftalık akışında yaklaşan kayıt yok','No upcoming events in the weekly Forex Factory feed'):'',
            feed.missing?.length?t('Eksik kaynak','Unavailable')+' · '+feed.missing.join(', '):''].filter(Boolean).join(' · ');
        const content=document.createDocumentFragment();
        let group='';
        for(const row of rows){
            const d=row.date.slice(0,10);
            if(group!==d){
                group=d;
                add(content,'h3',dateFmt.format(new Date(d+'T12:00:00+03:00')));
            }
            const card=add(content,'details','');
            const a=add(card,'summary','');
            const time=add(a,'time',row.date.length===10?'—':row.date.slice(11,16));
            time.dateTime=row.date;
            const info=add(a,'div','');
            add(info,'small',row.currency+' · '+row.source);
            if(Object.hasOwn(levels,row.impact))add(info,'b',levels[row.impact]).className=row.impact;
            add(info,'strong',tr&&Object.hasOwn(titles,row.title)?titles[row.title]:row.title);
            const details=[row.date.length===10?t('Saat belirtilmedi','Time not listed'):'',
                row.forecast?t('Beklenti ','Forecast ')+row.forecast:'',
                row.previous?t('Önceki ','Previous ')+row.previous:''].filter(Boolean);
            if(details.length)add(info,'small',details.join(' · '));
            card.ontoggle=()=>{
                if(!card.open||card.children.length>1)return;
                const analysis=add(card,'div','');analysis.className='impact-body';
                const sample=scenario(row.title,row.currency,true,tr);
                if(sample.chips.some(c=>c.endsWith('↑')||c.endsWith('↓')))present(analysis,row.title,row.currency,tr);
                else add(analysis,'p',sample.chips.join(' · ')+' — '+sample.note);
                const source=add(analysis,'a',row.source+' ↗');
                source.href=sources[row.source];source.target='_blank';source.rel='noopener noreferrer';
            };
        }
        if(!rows.length)add(content,'p',t('Bu seçim için kaynaklarda kayıt yok.','No entries reported for this selection.'));
        const view=[lang,period,currency.value,high.checked,feed.updated,rows.length].join('|');
        if(view!==lastView){list.replaceChildren(content);lastView=view;}
    }
    async function load(){
        try{
            const response=await fetch('/events.json',{cache:'no-store',signal:AbortSignal.timeout(15000)});
            if(!response.ok)throw Error();
            const data=await response.json();
            if(!Number.isFinite(Date.parse(data.updated))||!data.items?.length||!data.items.every(r=>Object.hasOwn(sources,r.source)&&typeof r.date==='string'&&Number.isFinite(Date.parse(r.date))))throw Error();
            feed=data;failed=false;
        }catch{failed=true}
        render();
    }
    currency.onchange=high.onchange=()=>{list.scrollTop=0;render()};
    new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
    render();load();
    setInterval(()=>{if(!document.hidden)render()},60000);
    setInterval(()=>{if(!document.hidden)load()},300000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)render()});
})();
