(() => {
    const el = id => document.getElementById(id);
    const categories = ['all','fx','commodities','stocks','macro','crypto'];
    const labels = {
        tr:['Tümü','Döviz','Emtia','Borsa','Ekonomi','Kripto','Piyasa haberleri','Yenile','Daha fazla','Günlük','Haber ara','Son kontrol','Haberler yüklenemedi.','Sonuç bulunamadı.','Kaynak saatleri','Önceki veriler gösteriliyor.'],
        en:['All','Forex','Commodities','Stocks','Economy','Crypto','Market news','Refresh','Show more','Journal','Search news','Last checked','News unavailable.','No matches.','Source times','Showing older data.'],
        fr:['Tout','Forex','Matières premières','Bourse','Économie','Crypto','Actualités des marchés','Actualiser','Voir plus','Journal','Rechercher','Dernière vérification','Actualités indisponibles.','Aucun résultat.','Heures de la source','Données anciennes.'],
        de:['Alle','Devisen','Rohstoffe','Aktien','Wirtschaft','Krypto','Marktnachrichten','Aktualisieren','Mehr anzeigen','Tagebuch','Suchen','Zuletzt geprüft','Nicht verfügbar.','Keine Treffer.','Quellzeiten','Ältere Daten.'],
        es:['Todo','Forex','Materias primas','Bolsa','Economía','Cripto','Noticias de mercado','Actualizar','Ver más','Diario','Buscar','Última consulta','Noticias no disponibles.','Sin resultados.','Hora de origen','Datos anteriores.']
    };
    const home=!!el('markets'), pageSize=home?24:40;
    const publishers=new Map([
        ['tr.investing.com','Investing.com'],['www.bloomberght.com','Bloomberg HT'],
        ['www.cnbce.com','CNBC-e'],['www.dunya.com','Dünya'],
        ['www.federalreserve.gov','Fed'],['www.ecb.europa.eu','ECB'],['www.coindesk.com','CoinDesk']
    ]);
    const english=new Set(['Fed','ECB','CoinDesk']);
    const source=el('publisher');
    const terms={
        tr:['Tüm kaynaklar','haber','kaynak'],en:['All sources','stories','sources'],
        fr:['Toutes les sources','articles','sources'],de:['Alle Quellen','Artikel','Quellen'],
        es:['Todas las fuentes','noticias','fuentes']
    };
    function article(row){
        try{
            const url=new URL(row.url);
            const name=publishers.get(url.host);
            if(!name||url.protocol!=='https:'||url.username||url.password||
                (name==='Investing.com'&&!url.pathname.startsWith('/news/'))||
                typeof row.title!=='string'||!Array.isArray(row.tags)||typeof row.date!=='string'||
                !Number.isFinite(Date.parse(row.date)))return null;
            return {...row,source:name,language:english.has(name)?'en':'tr'};
        }catch{return null;}
    }
    let feed, failed=false, limit=pageSize, current='all';
    const input=el('find-news'), more=el('more-news'), reload=el('refresh');
    const normalize=text=>text.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ı','i');
    const add=(parent,tag,text)=>{
        const child=document.createElement(tag);
        child.textContent=text;
        parent.append(child);
        return child;
    };
    function draw(){
        const lang=document.documentElement.lang, t=labels[lang]||labels.tr;
        if(!home)document.title=lang==='tr'?'Finans ve Piyasa Haberleri | Forex, Borsa, Kripto – Tradeolog':t[6]+' | Tradeolog';
        el('news-title').textContent=t[6];
        reload.textContent='↻ '+t[7];
        more.textContent=t[8];
        if(home)el('all-news').textContent=t[0]+' · '+t[6]+' ↗';
        else el('to-demo').textContent='← '+t[9];
        input.placeholder=t[10]+'…';
        input.setAttribute('aria-label',t[10]);
        const group=el('categories');
        categories.forEach((key,i)=>{
            const btn=group.children[i]||add(group,'button','');
            btn.textContent=t[i];
            btn.setAttribute('aria-pressed',String(key===current));
            btn.onclick=()=>{ current=key; limit=pageSize; draw(); };
        });
        const status=el('news-status');
        status.textContent=failed?t[12]:reload.disabled?'…':'';
        if(!feed)return;
        const words=terms[lang]||terms.tr;
        const sources=[...new Set(feed.items.map(row=>row.source))].sort();
        const selection=source.value;
        source.setAttribute('aria-label',words[0]);
        source.replaceChildren(new Option(words[0],''),new Option('TR · Türkçe','tr'),new Option('EN · English','en'));
        for(const name of sources)source.add(new Option(name,name));
        source.value=sources.includes(selection)||['tr','en'].includes(selection)?selection:'';
        el('feed-count').textContent=feed.items.length+' '+words[1]+'  /  '+sources.length+' '+words[2];
        const stamp=new Date(feed.updated);
        el('updated').textContent=t[11]+' · '+stamp.toLocaleString(lang,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
        const term=normalize(input.value.trim());
        const rows=feed.items.filter(row=>(current==='all'||row.tags.includes(current))&&(!source.value||source.value===row.source||source.value===row.language)&&
            normalize(row.title+' '+row.source).includes(term));
        if(!rows.length)status.textContent=t[13];
        else if(failed||Date.now()-stamp>7200000)status.textContent=t[15];
        else status.textContent=Math.min(limit,rows.length)+' / '+rows.length+' '+words[1]+'  ·  İstanbul (UTC+3)';
        const list=el('headlines');
        list.replaceChildren();
        let last='';
        for(const row of rows.slice(0,limit)){
            const day=row.date.slice(0,10);
            if(day!==last){
                add(list,'h2',new Date(day+'T12:00:00').toLocaleDateString(lang,{weekday:'long',day:'numeric',month:'long',year:'numeric'}));
                last=day;
            }
            const a=add(list,'a','');
            a.href=row.url; a.target='_blank'; a.rel='noopener noreferrer';
            add(a,'time',row.date.slice(11,16)).dateTime=row.date;
            const category=categories.findIndex(k=>row.tags.includes(k));
            const body=add(a,'div','');
            add(body,'strong',row.title).lang=row.language;
            const meta=add(body,'small',row.source);
            if(category>0)add(meta,'b',t[category]).className=categories[category];
            const minutes=Math.floor((Date.now()-Date.parse(row.date))/60000);
            if(minutes>=0&&minutes<1440){
                const relative=new Intl.RelativeTimeFormat(lang,{style:'short'});
                add(meta,'em',relative.format(minutes<60?-minutes:-Math.floor(minutes/60),minutes<60?'minute':'hour'));
            }
            add(a,'span','↗').setAttribute('aria-hidden','true');
        }
        more.hidden=rows.length<=limit;
    }
    async function refresh(){
        if(reload.disabled)return;
        reload.disabled=true;
        try{
            const res=await fetch('/news.json',{cache:'no-store',signal:AbortSignal.timeout(12000)});
            if(!res.ok)throw Error();
            const data=await res.json();
            const items=data.items.map(article).filter(Boolean);
            if(!Number.isFinite(Date.parse(data.updated))||!items.length)throw Error();
            feed={updated:data.updated,items};
            failed=false;
        }catch{failed=true;}
        finally{reload.disabled=false;draw();}
    }
    reload.onclick=refresh;
    source.onchange=input.oninput=()=>{limit=pageSize;draw();};
    more.onclick=()=>{limit+=pageSize;draw();};
    new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
    draw();refresh();
    setInterval(()=>{if(!document.hidden)refresh();},300000);
})();
