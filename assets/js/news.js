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
    const home=!!el('markets'), pageSize=home?5:12;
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
        if(!home)document.title='Tradeolog — '+t[6];
        el('news-title').textContent=t[6];
        reload.textContent='↻ '+t[7];
        more.textContent=t[8];
        if(home)el('all-news').textContent=t[0]+' · '+t[6]+' ↗';
        else el('to-demo').textContent='← '+t[9];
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
        const stamp=new Date(feed.updated);
        el('updated').textContent=t[11]+' · '+stamp.toLocaleString(lang,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
        const term=normalize(input.value.trim());
        const rows=feed.items.filter(row=>(current==='all'||row.tags.includes(current))&&normalize(row.title).includes(term));
        if(!rows.length)status.textContent=t[13];
        else if(failed||Date.now()-stamp>7200000)status.textContent=t[15];
        else status.textContent=rows.length+' · '+t[14];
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
            add(a,'small',category>0?t[category]:'Investing.com');
            add(a,'strong',row.title);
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
            if(!Number.isFinite(Date.parse(data.updated))||!data.items?.length||!data.items.every(r=>
                typeof r.title==='string'&&Array.isArray(r.tags)&&/^https:\/\/tr\.investing\.com\/news\//.test(r.url)&&
                typeof r.date==='string'&&Number.isFinite(Date.parse(r.date))))throw Error();
            feed=data;
            failed=false;
        }catch{failed=true;}
        finally{reload.disabled=false;draw();}
    }
    reload.onclick=refresh;
    input.oninput=()=>{limit=pageSize;draw();};
    more.onclick=()=>{limit+=pageSize;draw();};
    new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
    draw();refresh();
    setInterval(()=>{if(!document.hidden)refresh();},300000);
})();
