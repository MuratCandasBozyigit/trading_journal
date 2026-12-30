import {checklist} from './checklist.js?v=1';
export function stats(rows) {
    const sum = rows.reduce((v,r)=>v+r.pnl,0);
    const gain = rows.reduce((v,r)=>v+Math.max(r.pnl,0),0);
    const loss = gain-sum;
    return {sum, wins: rows.filter(r=>r.pnl>0).length, avg:rows.length?sum/rows.length:null,
        factor:loss>1e-8?gain/loss:null};
}
export function review(el, input, initial='USD', lang='tr', demo=false) {
    const tr=lang==='tr', t=(a,b)=>tr?a:b;
    const rows=input.filter(r=>(r.pnl===null||Number.isFinite(r.pnl))&&Number.isFinite(+new Date(r.date)))
        .map(r=>({...r,date:new Date(r.date)})).sort((a,b)=>a.date-b.date);
    const key=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    const localTime=d=>key(d)+'T'+d.toTimeString().slice(0,5);
    let examples=!!demo&&!rows.some(r=>!r.sample),history=false,query='',expanded=null;
    let currency=initial,month=new Date(),day=0,setup='';
    const last=rows.filter(r=>!r.sample&&r.currency===initial).at(-1);
    if(last)month=new Date(last.date);
    month.setDate(1);
    function add(parent,tag,text,cls=''){
        const n=document.createElement(tag);
        n.className=cls;n.textContent=text;parent.append(n);return n;
    }
    function action(parent,label,fn,cls=''){
        const b=add(parent,'button',label,cls);b.type='button';b.onclick=fn;return b;
    }
    function jump(r){
        examples=!!r.sample;month=new Date(r.date);month.setDate(1);day=r.date.getDate();
        currency=r.currency;history=false;setup='';query='';expanded=r.id;draw(true);
    }
    function draw(scroll=false){
        el.replaceChildren();
        const fmt=new Intl.NumberFormat(lang,{style:'currency',currency,maximumFractionDigits:2});
        const money=v=>v==null?'—':fmt.format(v);
        const tone=v=>v>0?'up':v<0?'down':'';
        const scope=rows.filter(r=>!!r.sample===examples);
        if(demo){
            const tools=add(el,'div','','rv-tools');
            for(const [value,label] of [[false,t('İşlemlerim','My trades')],[true,t('Örnek işlemler','Sample trades')]]){
                const b=action(tools,label,()=>{examples=value;day=0;setup='';query='';currency='USD';month=new Date(rows.filter(r=>!!r.sample===value).at(-1)?.date||Date.now());month.setDate(1);draw()});
                b.setAttribute('aria-pressed',String(examples===value));
            }
            const note=add(tools,'small',demo.available?t('Kişisel kayıtlar yalnızca bu tarayıcıda saklanır.','Personal entries stay in this browser only.'):t('Tarayıcı depolaması kapalı.','Browser storage unavailable.'));
            note.role='status';
            action(tools,t('+ İşlem ekle','+ Add trade'),()=>editor(), 'rv-primary').disabled=!demo.available;
        }
        const head=add(el,'div','','rv-head');
        add(head,'h2',t('Aylık günlük','Monthly journal'));
        function select(label,values,current,change){
            const n=add(head,'select','');n.setAttribute('aria-label',label);
            for(const [v,s] of values)n.add(new Option(s,v,false,v===current));
            n.onchange=()=>{change(n.value);day=0;draw()};
        }
        select(t('Para birimi','Currency'),[...new Set([initial,...scope.map(r=>r.currency)])].map(v=>[v,v]),currency,v=>currency=v);
        select(t('Strateji','Setup'),[['',t('Tüm stratejiler','All setups')],...[...new Set(scope.map(r=>r.setup).filter(Boolean))].map(v=>[v,v])],setup,v=>setup=v);
        const nav=add(head,'div','','rv-nav');
        const flip=delta=>{month.setMonth(month.getMonth()+delta);day=0;history=false;draw()};
        const prev=add(nav,'button','‹');prev.type='button';prev.ariaLabel=t('Önceki ay','Previous month');prev.onclick=()=>flip(-1);
        add(nav,'strong',month.toLocaleDateString(lang,{month:'long',year:'numeric'}));
        const next=add(nav,'button','›');next.type='button';next.ariaLabel=t('Sonraki ay','Next month');next.onclick=()=>flip(1);
        const y=month.getFullYear(),m=month.getMonth();
        const monthly=scope.filter(r=>r.currency===currency&&r.date.getMonth()===m&&r.date.getFullYear()===y&&(!setup||r.setup===setup));
        const list=monthly.filter(r=>r.pnl!==null);
        const s=stats(list), metrics=add(el,'div','','rv-metrics');
        for(const [label,value] of [[t('Net K/Z','Net P&L'),money(s.sum)],[t('Kazanma oranı','Win rate'),list.length?(100*s.wins/list.length).toFixed(1)+'%':'—'],[t('İşlem başına','Expectancy'),money(s.avg)],[t('Kâr faktörü','Profit factor'),s.factor?.toFixed(2)??'—']]){
            const card=add(metrics,'div','');add(card,'small',label);add(card,'strong',value);
        }
        const grid=add(el,'div','','rv-grid'),cal=add(grid,'div','','rv-cal');
        for(let i=0;i<7;i++)add(cal,'small',new Date(2024,0,i+1).toLocaleDateString(lang,{weekday:'short'}));
        for(let i=0;i<(month.getDay()+6)%7;i++)add(cal,'span','');
        for(let d=1;d<=new Date(y,m+1,0).getDate();d++){
            const part=monthly.filter(r=>r.date.getDate()===d), closed=part.filter(r=>r.pnl!==null),net=stats(closed).sum;
            const btn=add(cal,'button',d,tone(net));btn.type='button';btn.disabled=!part.length&&!demo;
            btn.onclick=()=>{day=day===d?0:d;history=false;query='';expanded=null;draw(true)};
            btn.setAttribute('aria-pressed',String(day===d));
            if(part.length){
                add(btn,'small',part.length+t(' işlem',part.length===1?' trade':' trades'));
                add(btn,'b',closed.length?new Intl.NumberFormat(lang,{notation:'compact',maximumFractionDigits:1,signDisplay:'exceptZero'}).format(net):t('Açık','Open'));
                btn.title=key(new Date(y,m,d))+' · '+money(net);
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
        const profit=list.filter(r=>r.pnl>0).length, loss=list.filter(r=>r.pnl<0).length;
        const split=add(side,'div','','rv-split');
        for(const [count,label,cls] of [[profit,t('Kâr','Wins'),'up'],[loss,t('Zarar','Losses'),'down'],[monthly.length-list.length,t('Açık','Open'),'']]){
            const item=add(split,'div','');add(item,'strong',count,cls);add(item,'small',label);
        }
        const panel=add(el,'section','','rv-panel');
        const top=add(panel,'div','','rv-head');
        const chosen=new Date(y,m,day||1);
        const dateLabel=d=>d.toLocaleDateString(lang,{weekday:'short',day:'numeric',month:'long',year:'numeric'});
        add(top,'h2',day?dateLabel(chosen):t('İşlem geçmişi','Trade history'));
        for(const [all,label] of [[false,t('Bu ay','Selected month')],[true,t('Tüm geçmiş','All history')]]){
            const b=action(top,label,()=>{history=all;day=0;query='';draw(true)});
            b.setAttribute('aria-pressed',String(!day&&history===all));
        }
        const search=add(top,'input','');search.type='search';search.placeholder=t('Sembol, strateji veya not ara','Search symbol, setup or notes');search.ariaLabel=search.placeholder;search.value=query;
        if(day&&demo)action(top,t('+ Bu güne ekle','+ Add on this day'),()=>editor(),'rv-primary').disabled=!demo.available;
        const ledger=add(panel,'div','');
        function renderHistory(){
            ledger.replaceChildren();
            const results=scope.filter(r=>r.currency===currency&&(!setup||r.setup===setup)
                &&(history||(r.date.getMonth()===m&&r.date.getFullYear()===y&&(!day||r.date.getDate()===day)))
                &&[r.symbol,r.setup,r.entryReason,r.exitNotes,r.notes,key(r.date)].join(' ').toLowerCase().includes(query.trim().toLowerCase())).reverse();
            if(!results.length)add(ledger,'p',t('Bu seçimde işlem yok.','No trades match this selection.'));
            const groups=new Map();
            for(const row of results){
                const k=key(row.date);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(row);
            }
            for(const group of groups.values()){
                const line=add(ledger,'div','','rv-day');
                const settled=group.filter(r=>r.pnl!==null);
                const net=stats(settled).sum;
                action(line,dateLabel(group[0].date),()=>jump(group[0]));
                add(line,'small',group.length+t(' işlem',group.length===1?' trade':' trades'));
                add(line,'strong',settled.length?money(net):'—',tone(net));
                for(const r of group){
                    const item=add(ledger,'details','','rv-entry');
                    item.open=r.id===expanded||!!day;
                    const summary=add(item,'summary','');
                    add(summary,'small',r.date.toTimeString().slice(0,5));
                    add(summary,'strong',r.symbol);
                    add(summary,'span',r.side==='short'?'Short':'Long',r.side==='short'?'down':'up');
                    add(summary,'span',r.setup||'—','rv-tag');
                    add(summary,'strong',r.pnl===null?t('Açık','Open'):money(r.pnl),tone(r.pnl));
                    const body=add(item,'div','','rv-pair');
                    for(const phase of ['entry','exit']){
                        const opening=phase==='entry';
                        const box=add(body,'section','');
                        const title=opening?t('Giriş düşüncem','Entry notes'):t('Çıkış düşüncem','Exit notes');
                        add(box,'h3',title);
                        add(box,'p',(opening?r.entryReason:r.exitNotes)||t('Not eklenmedi.','No notes yet.'));
                        const pics=(r.attachments||[]).filter(a=>a.name.startsWith('exit-')===!opening).map(a=>a.url);
                        if(r[phase+'Image'])pics.push(r[phase+'Image']);
                        for(const src of pics){
                            const view=action(box,'',()=>{
                                const dialog=add(el,'dialog','','rv-zoom');
                                action(dialog,t('Kapat','Close'),()=>dialog.close());
                                const img=add(dialog,'img','');img.src=src;img.alt=title;
                                dialog.onclose=()=>dialog.remove();dialog.showModal();
                            },'rv-thumb');
                            const img=add(view,'img','');img.loading='lazy';img.src=src;img.alt=title;
                        }
                    }
                    if(r.checks?.length)add(item,'p',t('Giriş teyitleri','Entry checks')+' · '+r.checks.map(i=>(i.checked?'✓ ':'○ ')+i.label).join('  ·  '));
                    if(r.notes)add(item,'p',r.notes);
                    const controls=add(item,'div','','rv-actions');
                    if(!day)action(controls,t('Takvimde göster','Show on calendar'),()=>jump(r));
                    if(!r.sample)action(controls,t('Düzenle','Edit'),()=>demo?editor(r):r.edit());
                    if(demo&&!r.sample)action(controls,t('Sil','Delete'),async()=>{
                        if(!confirm(t('Bu işlem ve görselleri silinsin mi?','Delete this trade and its images?')))return;
                        try{await demo.remove(r);rows.splice(rows.indexOf(r),1);draw(true)}catch{alert(t('Silinemedi.','Delete failed.'))}
                    });
                }
            }
        }
        search.oninput=()=>{query=search.value;renderHistory()};
        renderHistory();
        if(scroll)panel.scrollIntoView({block:'start'});
        function editor(old){
            const modal=add(el,'dialog','','rv-modal');
            const form=add(modal,'form','');
            const title=add(form,'div','','rv-head');
            add(title,'h2',old?t('İşlemi düzenle','Edit trade'):t('Yeni işlem','New trade'));
            action(title,'×',()=>modal.close()).ariaLabel=t('Kapat','Close');
            const fields=add(form,'div','','rv-fields');
            function input(name,label,value,type='text'){
                const wrap=add(fields,'label',label);
                const n=add(wrap,type==='select'?'select':'input','');n.name=name;
                if(type==='select')for(const v of ['Long','Short'])n.add(new Option(v,v.toLowerCase()));
                else n.type=type;
                n.value=value??'';return n;
            }
            const date=new Date();
            if(day||date.getMonth()!==m||date.getFullYear()!==y)date.setFullYear(y,m,day||1);
            input('date',t('İşlem tarihi ve saati','Trade date and time'),localTime(old?.date||date),'datetime-local').required=true;
            const symbol=input('symbol',t('Sembol','Symbol'),old?.symbol);symbol.required=true;symbol.maxLength=30;symbol.pattern='.*\\S.*';symbol.placeholder='XAUUSD';
            input('side',t('Yön','Side'),old?.side||'long','select');
            input('setup',t('Strateji','Setup'),old?.setup??setup).maxLength=50;
            const pnl=input('pnl',t('Net K/Z','Net P&L')+' · '+currency,old?.pnl,'number');pnl.step='0.01';pnl.placeholder=t('Açıksa boş bırak','Blank if open');
            const checks=checklist(add(form,'section',''),form.elements.setup,'demo',lang==='en',old?.checks,rows.map(r=>r.setup));
            const images={};
            const pair=add(form,'div','','rv-pair');
            for(const phase of ['entry','exit']){
                const opening=phase==='entry';
                const box=add(pair,'section','');
                const label=opening?t('Giriş','Entry'):t('Çıkış','Exit');
                const note=add(box,'label',label+t(' düşüncem',' notes'));
                const area=add(note,'textarea','');area.rows=4;area.name=opening?'entryReason':'exitNotes';area.maxLength=opening?3000:2000;
                area.value=old?.[area.name]||'';
                area.placeholder=opening?t('Neyi gördüm, neden girdim?','Why did I enter?'):t('Neden çıktım, ne öğrendim?','Why did I exit?');
                const fileLabel=add(box,'label',label+t(' grafiği',' chart'));
                const file=add(fileLabel,'input','');file.type='file';file.accept='image/jpeg,image/png,image/webp';
                const preview=add(box,'img','');preview.alt=label;
                const clear=action(box,t('Görseli kaldır','Remove image'),()=>{file.value='';update('')});
                const id=phase+'Image';
                function update(src){images[id]=src;preview.hidden=clear.hidden=!src;if(src)preview.src=src;else preview.removeAttribute('src')}
                update(old?.[id]||'');
                file.onchange=async()=>{
                    const f=file.files[0];if(!f)return;
                    submit.disabled=true;file.disabled=true;clear.disabled=true;
                    try{
                        if(f.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(f.type))throw Error();
                        const reader=new FileReader();
                        const src=await new Promise((ok,fail)=>{reader.onload=()=>ok(reader.result);reader.onerror=fail;reader.readAsDataURL(f)});
                        const img=new Image();img.src=src;await img.decode();
                        update(src);error.textContent='';
                    }catch{file.value='';error.textContent=t('Geçerli bir PNG, JPG veya WebP seç (en fazla 5 MB).','Choose a valid PNG, JPG or WebP up to 5 MB.')}
                    finally{file.disabled=false;clear.disabled=false;submit.disabled=!!form.querySelector('input:disabled')}
                };
            }
            const error=add(form,'p','','down');error.role='alert';
            const bottom=add(form,'div','','rv-actions');
            add(bottom,'small',t('Notlar ve görseller isteğe bağlı.','Notes and charts are optional.'));
            const submit=add(bottom,'button',t('İşlemi kaydet','Save trade'),'rv-primary');submit.type='submit';
            form.onsubmit=async e=>{
                e.preventDefault();if(submit.disabled)return;
                const data=Object.fromEntries(new FormData(form));
                const row={...data,...images,checks:checks.value(),id:old?.id||crypto.randomUUID(),date:new Date(data.date),symbol:data.symbol.trim().toUpperCase(),setup:data.setup.trim(),currency,pnl:data.pnl===''?null:Number(data.pnl)};
                if(!Number.isFinite(+row.date))return;
                submit.disabled=true;
                try{await demo.save(row)}catch{error.textContent=t('Kayıt yapılamadı. Tarayıcı alanını kontrol et.','Could not save. Check browser storage.');submit.disabled=false;return}
                if(old)rows.splice(rows.indexOf(old),1);
                rows.push(row);rows.sort((a,b)=>a.date-b.date);modal.close();jump(row);
            };
            modal.onclose=()=>modal.remove();modal.showModal();
        }
    }
    draw();
}
