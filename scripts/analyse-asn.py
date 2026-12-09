import json, collections

rows = json.load(open('/tmp/clicks.json'))
asn = {a['query']: a for a in json.load(open('/tmp/asn.json'))}
per_ip = collections.Counter(r['user_ip'] for r in rows)

agg = collections.Counter()
agg_clicks = collections.Counter()
for ip, n in per_ip.items():
    a = asn.get(ip, {})
    label = a.get('as') or a.get('isp') or 'unknown'
    agg[label] += 1
    agg_clicks[label] += n

print(f"{'ASN / org':48} {'ips':>4} {'clicks':>7}")
for label, n in agg_clicks.most_common(12):
    a = next((v for v in asn.values() if (v.get('as') or v.get('isp')) == label), {})
    print(f"{label[:46]:48} {agg[label]:4} {n:7}  proxy={a.get('proxy')} hosting={a.get('hosting')} mobile={a.get('mobile')} {a.get('country','')}")

print("\nTop 12 IPs with their network:")
for ip, n in per_ip.most_common(12):
    a = asn.get(ip, {})
    print(f"  {ip:16} {n:3} clicks  {a.get('as','?')[:34]:36} proxy={a.get('proxy')} hosting={a.get('hosting')} {a.get('country','')}")

# clicks from proxy / hosting / mobile networks
def bucket(ip):
    a = asn.get(ip, {})
    if a.get('hosting'): return 'hosting/datacentre'
    if a.get('proxy'): return 'proxy or VPN'
    if a.get('mobile'): return 'mobile carrier'
    return 'residential-looking'

b = collections.Counter()
for ip, n in per_ip.items():
    b[bucket(ip)] += n
print("\nclicks by network type:", dict(b.most_common()))
