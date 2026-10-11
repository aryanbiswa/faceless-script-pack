"""Print the top actors for given sweep queries. Usage: python show_top.py "query one" "query two" ..."""
import json
import sys
from pathlib import Path

d = json.loads((Path(__file__).resolve().parent.parent / "data" / "store_sweep.json").read_text(encoding="utf-8"))
n = 7
for q in sys.argv[1:]:
    print("\n==", q)
    for a in d[q]["actors"][:n]:
        print(f"  {a['users_30d']:>6} 30d | {a['users_total']:>7} tot | r{a['rating']:.1f}({a['reviews']}) | "
              f"fail {a['fail_rate_30d']} | {a['pricing_model']} {a['price']} | {a['title'][:55]} | {a['url']}")
