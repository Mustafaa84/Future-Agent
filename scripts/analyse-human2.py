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

# burst of 5+ within 10s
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

# same visitor fingerprint clicking more than one tool within 60 seconds
fp = collections.defaultdict(list)
for r in rows:
    fp[(r['user_ip'], r['user_agent'])].append(r)
multi = set()
for key, rs in fp.items():
    rs.sort(key=lambda r: r['dt'])
    for a, b in zip(rs, rs[1:]):
        if a['tool_slug'] != b['tool_slug'] and (b['dt'] - a['dt']).total_seconds() <= 60:
            multi.add(id(a)); multi.add(id(b))
for r in rows:
    r['multi'] = id(r) in multi

ip_clicks = collections.Counter(r['user_ip'] for r in rows)

remaining = rows[:]
steps = []
def drop(name, pred):
    global remaining
    gone = [r for r in remaining if pred(r)]
    remaining = [r for r in remaining if not pred(r)]
    steps.append((name, len(gone), len(remaining)))

drop('our own curl requests', lambda r: r['cls'] == 'ours-curl')
drop('named bots (serpstatbot and friends)', lambda r: r['cls'] == 'named-bot')
drop('bare "Mozilla/5.0" scripts', lambda r: r['cls'] == 'bare-ua')
drop('clicks inside a 5+ burst within 10s', lambda r: r['burst'])
drop('same fingerprint, 2+ tools within 60s', lambda r: r['multi'])
drop('IPs that clicked 5+ times in the week', lambda r: ip_clicks[r['user_ip']] >= 5)

print(f"{'filter':42} {'removed':>8} {'left':>6}")
print(f"{'clicks with a tool in the last 7 days':42} {'':>8} {len(rows):6}")
for name, gone, left in steps:
    print(f"{name:42} {gone:8} {left:6}")

print("\nremaining by day:", dict(sorted(collections.Counter(r['created_at'][:10] for r in remaining).items())))
print("remaining by tool:", dict(collections.Counter(r['tool_slug'] for r in remaining).most_common()))
print("remaining with referrer:", sum(1 for r in remaining if r['referrer']), "of", len(remaining))
print("remaining distinct IPs:", len(set(r['user_ip'] for r in remaining)))
print("\nremaining rows:")
for r in remaining:
    print(f"  {r['created_at'][:16]} {r['tool_slug']:16} {(r['user_agent'] or '')[:44]:46} ref={'yes' if r['referrer'] else 'no '} ip={r['user_ip']}")
