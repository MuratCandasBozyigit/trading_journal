import calendar
import datetime as dt
import html
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from zoneinfo import ZoneInfo

TR = ZoneInfo("Europe/Istanbul")
NY = ZoneInfo("America/New_York")
URLS = {
    'Fed':'https://www.federalreserve.gov/json/calendar.json',
    'BEA':'https://apps.bea.gov/API/signup/release_dates.json',
    'Forex Factory':'https://nfs.faireconomy.media/ff_calendar_thisweek.json',
    'ECB':'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html',
    'FOMC':'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm',
}

def event(when,title,currency='USD',impact='',forecast='',previous=''):
    if isinstance(when,dt.datetime):
        if when.tzinfo is None:
            raise ValueError('Missing timezone')
        when=when.astimezone(TR)
    return dict(date=when.isoformat(),title=html.unescape(title).strip(),currency=currency,
                impact=impact,forecast=forecast,previous=previous)

def parse(src,raw):
    if src=='Fed':
        for row in json.loads(raw)['events']:
            t=row.get('time','').replace('.','').strip()
            if not re.fullmatch(r'\d{1,2}:\d\d [ap]m',t,re.I):
                continue
            for d in row['days'].split(','):
                if d.strip().isdigit():
                    try:
                        when=dt.datetime.strptime(row['month']+'-'+d.strip()+' '+t,'%Y-%m-%d %I:%M %p')
                    except (ValueError,KeyError):
                        continue
                    yield event(when.replace(tzinfo=NY),row['title'])
    elif src=='BEA':
        for title,info in json.loads(raw).items():
            if isinstance(info,dict):
                for t in info.get('release_dates',[]):
                    yield event(dt.datetime.fromisoformat(t),title)
    elif src=='Forex Factory':
        for r in json.loads(raw):
            if r['impact']!='Holiday':
                yield event(dt.datetime.fromisoformat(r['date']),r['title'],r['country'],r['impact'],r.get('forecast'),r.get('previous'))
    elif src=='ECB':
        for day,desc in re.findall(r'<dt>\s*(\d\d/\d\d/\d{4})\s*</dt>\s*<dd>(.*?)</dd>',raw,re.S):
            if 'monetary policy meeting' in desc and 'Day 2' in desc:
                yield event(dt.datetime.strptime(day,'%d/%m/%Y').date(),'ECB monetary policy meeting','EUR')
    elif src=='FOMC':
        parts=re.split(r'>(\d{4}) FOMC Meetings<',raw)
        for year,section in zip(parts[1::2],parts[2::2]):
            for month,d in re.findall(r'fomc-meeting__month[^>]*><strong>([^<]+)</strong>.*?fomc-meeting__date[^>]*>\d+-(\d+)',section,re.S):
                m=month.split('/')[-1].strip()[:3]
                if m in calendar.month_abbr:
                    yield event(dt.date(int(year),list(calendar.month_abbr).index(m),int(d)),'FOMC meeting · Day 2')

def fetch(source):
    try:
        raw=subprocess.check_output(['curl','-fsSL','--max-time','18','--retry','1','--max-filesize','3000000',URLS[source]])
        return list(parse(source,raw.decode('utf-8-sig')))
    except (subprocess.CalledProcessError,ValueError,TypeError,KeyError,AttributeError):
        return []

def build():
    now=dt.datetime.now(TR)
    end=now.date()+dt.timedelta(days=60)
    items={}
    missing=[]
    with ThreadPoolExecutor(5) as pool:
        for src,rows in zip(URLS,pool.map(fetch,URLS)):
            if not rows:
                missing.append(src)
            for r in rows:
                if now.date().isoformat()<=r['date'][:10]<=end.isoformat():
                    items[(r['date'],r['title'],r['currency'])]=dict(source=src,**r)
    if not items:
        raise SystemExit('Calendar unavailable')
    print('Events',len(items),'Unavailable sources',missing)
    return dict(updated=now.isoformat(),missing=missing,items=[items[k] for k in sorted(items)])

if __name__=='__main__':
    Path('events.json').write_text(json.dumps(build(),ensure_ascii=False),encoding='utf-8')
