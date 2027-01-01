"""Collect headline links from public publisher feeds. All display times are Istanbul."""
import concurrent.futures
import datetime as dt
import html
import json
import re
from email.utils import parsedate_to_datetime
from pathlib import Path
import subprocess
import urllib.parse
import xml.etree.ElementTree as ET
from zoneinfo import ZoneInfo

TR = ZoneInfo('Europe/Istanbul')
INV = 'Investing.com'
FEEDS = {key:(INV,'https://tr.investing.com/rss/news'+suffix+'.rss',key)
         for key,suffix in {'latest':'','fx':'_1','commodities':'_11','stocks':'_25','macro':'_14','crypto':'_301'}.items()}
FEEDS.update({
    'bht':('Bloomberg HT','https://www.bloomberght.com/rss','latest'),
    'cnbce':('CNBC-e','https://www.cnbce.com/rss','latest'),
    'dunya':('Dünya','https://www.dunya.com/rss','latest'),
    'fed':('Fed','https://www.federalreserve.gov/feeds/press_all.xml','macro'),
    'ecb':('ECB','https://www.ecb.europa.eu/rss/press.html','macro'),
    'coindesk':('CoinDesk','https://www.coindesk.com/arc/outboundfeeds/rss/','crypto')
})
RULES={
    'fx':r'\b(dolar|euro|sterlin|parite|döviz|yen\b|yuan|forex|eurusd|usdtry)',
    'commodities':r'\b(altın|gümüş|emtia|petrol|brent|bakır|doğal gaz|ons|gold|crude oil)',
    'stocks':r'\b(borsa|bist|hisse|halka arz|nasdaq|s&p|dow jones|wall street|temettü)',
    'macro':r'\b(fed\b|tcmb|faiz|enflasyon|merkez bankası|istihdam|işsizlik|gsyh|büyüme|tüfe|üfe)',
    'crypto':r'\b(bitcoin|ethereum|kripto|btc\b|blockchain|solana|xrp\b)'
}

def parse(raw,key='latest'):
    if not raw or len(raw)>500000 or b'<!DOCTYPE' in raw.upper():
        raise ValueError('Invalid feed')
    source,feed,_=FEEDS[key]
    for item in ET.fromstring(raw).findall('./channel/item')[:250]:
        title=' '.join(html.unescape(item.findtext('title') or '').split())
        url=urllib.parse.urlsplit((item.findtext('link') or '').strip())
        if not title or len(title)>400 or url.scheme!='https' or url.netloc!=urllib.parse.urlsplit(feed).netloc:
            continue
        if source==INV and not url.path.startswith('/news/'):
            continue
        try:
            stamp=item.findtext('pubDate') or ''
            if source==INV:
                date=dt.datetime.strptime(stamp,'%Y-%m-%d %H:%M:%S').replace(tzinfo=TR)
            else:
                date=parsedate_to_datetime(stamp)
                if not date.tzinfo:
                    continue
        except (ValueError,TypeError,OverflowError):
            continue
        yield dict(title=title,url='https://'+url.netloc+url.path,date=date.astimezone(TR).isoformat(),source=source)

def fetch(key):
    try:
        raw=subprocess.check_output(['curl','-fsSL','--max-time','15','--retry','1','--max-filesize','500000',FEEDS[key][1]])
        return list(parse(raw,key))
    except (ValueError,ET.ParseError,subprocess.CalledProcessError):
        return []

def build():
    articles={}
    titles={}
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        for key,items in zip(FEEDS,pool.map(fetch,FEEDS)):
            print(key,len(items))
            for item in items:
                signature=(item['date'][:10],re.sub(r'\W+','',item['title'].casefold()))
                url=titles.setdefault(signature,item['url'])
                row=articles.setdefault(url,dict(**item,tags=[]))
                for tag in [FEEDS[key][2]]+[k for k,v in RULES.items() if re.search(v,item['title'],re.I)]:
                    if tag not in row['tags']:
                        row['tags'].append(tag)
    if not articles:
        raise SystemExit('No news available. Keep existing index.')
    return {'updated':dt.datetime.now(dt.timezone.utc).isoformat(),'items':sorted(articles.values(),key=lambda item:item['date'],reverse=True)}

if __name__=='__main__':
    Path('news.json').write_text(json.dumps(build(),ensure_ascii=False),encoding='utf-8')
