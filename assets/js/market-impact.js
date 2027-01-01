const pairs={USD:['EUR/USD','Nasdaq 100'],EUR:['EUR/USD','DAX'],GBP:['GBP/USD','FTSE 100'],JPY:['USD/JPY','Nikkei 225'],CAD:['USD/CAD','TSX'],AUD:['AUD/USD','ASX 200'],NZD:['NZD/USD','NZX 50'],CHF:['USD/CHF','SMI'],TRY:['USD/TRY','BIST 100'],CNY:['USD/CNH','CSI 300']};
export function scenario(title,code,above,tr=true){
    const t=(a,b)=>tr?a:b, arrow=v=>v?' ↑':' ↓';
    const [pair,index]=Object.hasOwn(pairs,code)?pairs[code]:[];
    if(/crude oil (inventories|stocks)/i.test(title))return {chips:['WTI'+arrow(!above),'Brent ↕'],note:t('Beklentiden fazla stok, diğer koşullar sabitse ABD petrol fiyatını baskılayabilir.','Higher than expected inventories can pressure US oil, all else equal.')};
    const inverse=/unemployment rate|unemployment claims|jobless claims|claimant count/i.test(title);
    const policy=/\b(cpi|ppi|pce|inflation|cash rate|bank rate|federal funds rate|refinancing rate|policy rate|interest rate|overnight rate)\b|personal income and outlays/i.test(title);
    const growth=/\b(gdp|pmi|retail sales|employment change|nonfarm payrolls|industrial production|gross domestic product)\b/i.test(title);
    if(!pair||(!policy&&!inverse&&!growth))return {chips:pair?[pair+' ↕',index+' ↕']:[code+' ↕'],note:t('İçerik ve beklentiler görülmeden yön belirlenemez.','Direction depends on wording and prior pricing.')};
    const up=inverse?!above:above;
    const chips=[code+arrow(up),pair+arrow(pair.startsWith(code)?up:!up)];
    if(code==='USD')chips.push('XAU/USD'+arrow(!up));
    chips.push(index+(policy?arrow(!up):' ↕'));
    const note=policy?t('Faiz beklentileri aynı yönde değişirse yüksek faiz yerel parayı destekleyip hisseleri baskılayabilir.','If rate expectations move with the release, higher rates may support the currency and weigh on equities.'):t('Güçlü büyüme veya düşük işsizlik yerel parayı destekleyebilir. Hisselerde büyüme ve faiz etkileri karşılaşır.','Growth or lower unemployment may support the currency. Equities face competing growth and rate effects.');
    return {chips,note:note+(code==='USD'?t(' Altın için reel faizin dolarla aynı yönde hareket ettiği varsayılır.',' Gold assumes real yields move with the dollar.'):'')};
}
