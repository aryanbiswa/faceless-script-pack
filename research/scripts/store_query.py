"""Ad-hoc Apify Store lookups. Usage: python store_query.py "term one" "term two" ..."""
import json
import sys
import time
import urllib.parse
import urllib.request

from store_sweep import summarize

for q in sys.argv[1:]:
    url = f"https://api.apify.com/v2/store?search={urllib.parse.quote(q)}&limit=100"
    with urllib.request.urlopen(url, timeout=30) as resp:
        data = json.load(resp)["data"]
    actors = sorted((summarize(i) for i in data["items"]), key=lambda a: -a["users_30d"])
    print(f"\n== {q}  (matches={data['total']}, sum30d={sum(a['users_30d'] for a in actors)})")
    for a in actors[:6]:
        print(f"  {a['users_30d']:>6} 30d | {a['users_total']:>6} tot | r{a['rating']:.1f}({a['reviews']}) | "
              f"fail {a['fail_rate_30d']} | {a['title'][:60]} | {a['url']}")
    time.sleep(1)
