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
    if l.startswith('curl/'): return 'ours-curl'
    if re.search(r'bot|crawl|spider|slurp', l): return 'named-bot'
    if re.fullmatch(r'mozilla/5\.0\s*', l): return 'bare-ua'
    return 'browser-ua'

for r in rows:
    r['cls'] = cls(r)

rows.sort(key=lambda r: r['dt'])
# flag rows inside a burst of 5+ clicks within 10 seconds
burst = set()
i = 0
while i < len(rows):
    j = i
    while j + 1 < len(rows) and (rows[j + 1]['dt'] - rows[j]['dt']).total_seconds() <= 10:
        j += 1
    if j - i + 1 >= 5:
        for k in range(i, j + 1):
            burst.add(k)
    i = j + 1

for idx, r in enumerate(rows):
    r['burst'] = idx in burst

ip_clicks = collections.Counter(r['user_ip'] for r in rows)

steps = []
remaining = rows[:]
def drop(name, pred):
    global remaining
    gone = [r for r in remaining if pred(r)]
    remaining = [r for r in remaining if not pred(r)]
    steps.append((name, len(gone), len(remaining)))

drop('our own curl requests', lambda r: r['cls'] == 'ours-curl')
drop('named bots (serpstatbot etc)', lambda r: r['cls'] == 'named-bot')
drop('bare "Mozilla/5.0" scripts', lambda r: r['cls'] == 'bare-ua')
drop('inside a 5+ burst within 10s', lambda r: r['burst'])
drop('IPs that clicked 5+ times in the week', lambda r: ip_clicks[r['user_ip']] >= 5)

print(f"{'filter':40} {'removed':>8} {'left':>6}")
print(f"{'all clicks with a tool':40} {'':>8} {len(rows):6}")
for name, gone, left in steps:
    print(f"{name:40} {gone:8} {left:6}")

print("\nwhat is left, by day:", dict(sorted(collections.Counter(r['created_at'][:10] for r in remaining).items())))
print("what is left, by tool:", dict(collections.Counter(r['tool_slug'] for r in remaining).most_common()))
print("what is left, with a referrer:", sum(1 for r in remaining if r['referrer']), "of", len(remaining))
print("\nsample of what is left:")
for r in remaining[:12]:
    print(f"  {r['created_at'][:16]} {r['tool_slug']:16} {(r['user_agent'] or '')[:52]:54} ref={'yes' if r['referrer'] else 'no'}")
