import json, re, collections, datetime

rows = json.load(open('/tmp/clicks.json'))

def parse(s):
    s = s.replace('Z', '+00:00')
    if '.' in s:
        h, rest = s.split('.', 1)
        frac, tz = re.match(r'(\d+)(.*)', rest).groups()
        s = f"{h}.{frac[:6].ljust(6, '0')}{tz}"
    return datetime.datetime.fromisoformat(s)

for r in rows:
    r['dt'] = parse(r['created_at'])

def cls(r):
    l = (r['user_agent'] or '').lower()
    if l.startswith('curl/'): return 'curl-ours'
    if re.search(r'bot|crawl|spider|slurp', l): return 'named-bot'
    if re.fullmatch(r'mozilla/5\.0\s*', l): return 'bare-ua'
    if 'linux' in l and 'chrome' in l: return 'linux-chrome'
    if 'iphone' in l or 'ipad' in l: return 'iOS'
    if 'android' in l: return 'Android'
    if 'windows' in l: return 'Windows'
    if 'macintosh' in l: return 'Mac'
    return 'other'

for r in rows:
    r['cls'] = cls(r)

print("classes:", dict(collections.Counter(r['cls'] for r in rows).most_common()))
plaus = [r for r in rows if r['cls'] in ('iOS', 'Android', 'Windows', 'Mac', 'linux-chrome')]
print(f"\nplausible-browser rows: {len(plaus)}")
for k in ('iOS', 'Android', 'Windows', 'Mac', 'linux-chrome'):
    v = [r for r in plaus if r['cls'] == k]
    if v:
        print(f"  {k:12} n={len(v):3} refs={sum(1 for r in v if r['referrer']):3} ips={len(set(r['user_ip'] for r in v)):3} days={sorted(set(r['created_at'][:10] for r in v))}")

plaus.sort(key=lambda r: r['dt'])
burst = 0
i = 0
while i < len(plaus):
    j = i
    while j + 1 < len(plaus) and (plaus[j + 1]['dt'] - plaus[j]['dt']).total_seconds() <= 10:
        j += 1
    if j - i + 1 >= 5:
        burst += j - i + 1
    i = j + 1
print(f"\nplausible rows inside a burst of 5+ within 10s: {burst}")
human = [r for r in plaus if r['referrer']]
print(f"plausible AND carries a referrer: {len(human)}")
print("  by tool:", dict(collections.Counter(r['tool_slug'] for r in human).most_common()))
print("  by day:", dict(sorted(collections.Counter(r['created_at'][:10] for r in human).items())))
print("\nDec 8 clicks by hour:", dict(sorted(collections.Counter(r['created_at'][11:13] for r in rows if r['created_at'][:10] == '2026-12-08').items())))
print("Dec 9 clicks by hour:", dict(sorted(collections.Counter(r['created_at'][11:13] for r in rows if r['created_at'][:10] == '2026-12-09').items())))
