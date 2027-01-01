"""Build a bounded, link-only Turkish market news index."""
import concurrent.futures
import datetime as dt
import html
import json
from pathlib import Path
import subprocess
import urllib.parse
import xml.etree.ElementTree as ET

FEEDS = {'latest':'', 'fx':'_1', 'commodities':'_11', 'stocks':'_25', 'macro':'_14', 'crypto':'_301'}

def parse(raw):
    if not raw or len(raw)>500000 or b'<!DOCTYPE' in raw.upper():
        raise ValueError('Invalid feed')
    for item in ET.fromstring(raw).findall('./channel/item')[:25]:
        title = ' '.join(html.unescape(item.findtext('title') or '').split())
        link = (item.findtext('link') or '').strip()
        url = urllib.parse.urlsplit(link)
        if not title or len(title)>400 or url.scheme!='https' or url.netloc!='tr.investing.com' or not url.path.startswith('/news/'):
            continue
        try:
            date=dt.datetime.strptime(item.findtext('pubDate') or '', '%Y-%m-%d %H:%M:%S')
        except ValueError:
            continue
        yield dict(title=title,url='https://tr.investing.com'+url.path,date=date.isoformat())

def fetch(key):
    try:
        raw=subprocess.check_output(['curl','--fail','--silent','--show-error','--max-time','15','--retry','1','--max-filesize','500000','https://tr.investing.com/rss/news'+FEEDS[key]+'.rss'])
        return list(parse(raw))
    except (ValueError,ET.ParseError,subprocess.CalledProcessError):
        return []

def build():
    articles={}
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        for category,items in zip(FEEDS,pool.map(fetch,FEEDS)):
            print(category,len(items))
            for item in items:
                row=articles.setdefault(item['url'],dict(**item,tags=[]))
                if category not in row['tags']:
                    row['tags'].append(category)
    if not articles:
        raise SystemExit('No news available. Keep existing index.')
    return {'updated':dt.datetime.now(dt.timezone.utc).isoformat(),'items':sorted(articles.values(),key=lambda item:item['date'],reverse=True)}

if __name__=='__main__':
    Path('news.json').write_text(json.dumps(build(),ensure_ascii=False),encoding='utf-8')
