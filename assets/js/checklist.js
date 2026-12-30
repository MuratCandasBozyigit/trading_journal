export function checklist(host, field, scope, en, initial, history=[]) {
    const text=(tr,eng)=>en?eng:tr;
    const key='tradeolog:checks:'+scope;
    let templates=new Map();
    try { templates=new Map(JSON.parse(localStorage.getItem(key)||'[]')); } catch {}
    function make(parent,tag,label=''){
        const el=document.createElement(tag);
        el.textContent=label;
        if(tag==='button')el.type='button';
        parent.append(el);
        return el;
    }
    const choices=make(host,'datalist');
    choices.id='strategy-list-'+scope;
    field.setAttribute('list',choices.id);
    for(const name of new Set([...templates.keys(),...history].filter(Boolean)))make(choices,'option').value=name;
    host.classList.add('checks');
    const title=make(host,'strong'), list=make(host,'div'), edit=make(host,'div');
    title.setAttribute('aria-live','polite');
    const entry=make(edit,'input');
    entry.placeholder=text('Yeni teyit · ör. BOS','New check · e.g. BOS');
    entry.setAttribute('aria-label',entry.placeholder);
    entry.maxLength=48;
    const add=make(edit,'button',text('+ Ekle','+ Add'));
    const manage=make(edit,'button',text('Düzenle','Edit'));
    const note=make(host,'small');
    let editing=false, name, items;
    function remember(){
        templates.set(name,items.map(i=>i.label));
        try { localStorage.setItem(key,JSON.stringify([...templates])); }
        catch { note.textContent=text('Şablon bu cihazda saklanamadı.','Template could not be saved.'); }
    }
    function count(){
        title.textContent=text('Giriş teyitleri','Entry checks')+'  '+items.filter(i=>i.checked).length+'/'+items.length+' · '+text('İsteğe bağlı','Optional');
    }
    function draw(){
        count();
        list.replaceChildren();
        manage.textContent=editing?text('Bitti','Done'):text('Düzenle','Edit');
        add.disabled=items.length>=30;
        for(const item of items){
            const button=make(list,'button');
            function update(){
                button.textContent=(editing?'× ':item.checked?'✓ ':'○ ')+item.label;
                button.setAttribute('aria-pressed',String(!editing&&item.checked));
                button.setAttribute('aria-label',(editing?text('Kaldır ','Remove '):'')+item.label);
            }
            update();
            button.onclick=()=>{
                if(editing){items=items.filter(i=>i!==item);remember();draw();}
                else {item.checked=!item.checked;update();count();}
            };
        }
    }
    function load(saved){
        name=field.value.trim();
        items=saved?.map(i=>({...i}))??(templates.get(name)??['Liq sweep','FVG','CISD']).map(label=>({label,checked:false}));
        editing=false;entry.value='';note.textContent='';draw();
    }
    manage.onclick=()=>{editing=!editing;draw()};
    add.onclick=()=>{
        const label=entry.value.trim();
        if(!label||items.some(i=>i.label.toLowerCase()===label.toLowerCase()))return entry.focus();
        items.push({label,checked:false});entry.value='';remember();draw();entry.focus();
    };
    entry.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();add.click()}};
    field.oninput=()=>{if(field.value.trim()!==name)load()};
    load(initial);
    return {load,value:()=>items};
}
