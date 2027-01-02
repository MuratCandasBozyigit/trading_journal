(() => {
    const $=q=>document.querySelector(q);
    const all=q=>[...document.querySelectorAll(q)];
    const labels=all('[data-en]').map(el=>[el,el.textContent]);
    const menu=all('#main-nav details');
    function close(except){
        menu.forEach(el=>{if(el!==except)el.open=false});
    }
    document.addEventListener('click',e=>close(e.target.closest('summary')?.parentElement));
    document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
    const tr=()=>document.documentElement.lang==='tr';
    const t=(a,b)=>tr()?a:b;
    const money=n=>(n<0?'−':n>0?'+':'')+'$'+Math.abs(n).toLocaleString('en-US');
    const results=[-70, -80, 150, 40, -25, -65, -65, 40, 150, 40, -70, 40, -30, 40, -30, -65, -30, 190, -80, -25, 100, 150, 255, 255, -70, 255, -65, -70, -65, -65, 190, -25, 110, 100, -65, 255, 150, 255, 40, -65, 190, -30, -30, -150, -25, 25, -65, 255, 190, 25, 100, -25, 110, 110, 100, -30, -30, 110, 190, -30, 100, -80, -30, 40, 110, 100, -70, 40, 150, 255, 150, 255, -70, -65, -65, 150, 150, 255, 25, -70, 25, 100, 40, 110, -80, 190, -65, 110, -30, 100];
    const demo=results.map((net,i)=>({
        symbol:['EUR/USD','XAU/USD','NAS100','BTC/USD'][i%4],
        net
    }));
    let count=30;
    const slider=$('#day'),curve=$('#curve');
    function render(){
        labels.forEach(([el,original])=>el.textContent=t(original,el.dataset.en));
        const rows=demo.slice(-count), values=rows.map(r=>r.net);
        const sums=[0], totals={};
        for(const r of rows){
            sums.push(sums.at(-1)+r.net);
            totals[r.symbol]=(totals[r.symbol]||0)+r.net;
        }
        const gains=values.filter(v=>v>0);
        const gross=gains.reduce((a,b)=>a+b,0);
        const net=sums.at(-1);
        const metrics=[
            [t('Net sonuç','Net P&L'),money(net)],
            [t('Kazanma oranı','Win rate'),(100*gains.length/count).toFixed(1)+'%'],
            [t('Kâr faktörü','Profit factor'),(gross/(gross-net)).toFixed(2)],
            [t('En iyi','Best trade'),money(Math.max(...values))],
            [t('En kötü','Worst trade'),money(Math.min(...values))]
        ];
        $('.numbers').innerHTML=metrics.map(([name,value])=>'<div><small>'+name+'</small><b>'+value+'</b></div>').join('');
        const max=Math.max(...sums),min=Math.min(...sums);
        const points=sums.map((v,i)=>[6+588*i/count,200-190*(v-min)/(max-min||1)]);
        const line='M'+points.join(' L');
        curve.querySelectorAll('path')[0].setAttribute('d',line+' L594 210 H6 Z');
        curve.querySelectorAll('path')[1].setAttribute('d',line);
        slider.max=count;
        slider.value=count;
        slider.oninput=()=>{
            const i=Number(slider.value);
            const dot=curve.querySelector('circle');
            dot.setAttribute('cx',points[i][0]);
            dot.setAttribute('cy',points[i][1]);
            $('#point').textContent=t(i+'. gün','Day '+i)+' · '+money(sums[i]);
        };
        slider.oninput();
        const biggest=Math.max(...Object.values(totals).map(Math.abs));
        $('#bars').innerHTML=Object.entries(totals).map(([key,v])=>'<div class="row">'+key+'<b>'+money(v)+'</b></div><meter max="'+biggest+'" value="'+Math.abs(v)+'" class="'+(v<0?'loss':'gain')+'"></meter>').join('');
        calculate();
        clocks();
    }
    all('#ranges button').forEach(b=>b.onclick=()=>{
        count=Number(b.dataset.n);
        all('#ranges button').forEach(other=>other.setAttribute('aria-pressed',String(other===b)));
        render();
    });
    curve.onpointermove=e=>{
        const box=curve.getBoundingClientRect();
        slider.value=Math.round((e.clientX-box.left)/box.width*count);
        slider.oninput();
    };
    function calculate(){
        const inputs=all('.calculator input').map(el=>el.valueAsNumber);
        const [budget,stop,tick,target]=inputs;
        const size=Math.floor(budget/(stop*tick)), ratio=target/stop;
        $('.calculator output').textContent=inputs.every(n=>n>0)&&Number.isSafeInteger(size)&&Number.isFinite(ratio)
            ?size+t(' birim',' units')+'  ·  '+t('Risk','Risk')+' '+(size*stop*tick).toFixed(2)+'  ·  1 : '+ratio.toFixed(2)
            :t('Pozitif değerler gir.','Enter positive values.');
    }
    $('.calculator').oninput=calculate;
    function clocks(){
        $('.clocks').replaceChildren();
        for(const timeZone of ['Asia/Tokyo','Europe/Istanbul','Europe/London','America/New_York']){
            const item=document.createElement('div');
            item.textContent=timeZone.split('/')[1].replace('_',' ');
            const time=document.createElement('strong');
            time.textContent=new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',minute:'2-digit'}).format(new Date());
            item.append(time);$('.clocks').append(item);
        }
    }
    setInterval(clocks,15000);
    new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
    render();
})();
