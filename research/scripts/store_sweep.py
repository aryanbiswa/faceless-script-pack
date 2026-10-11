"""Sweep the public Apify Store API by niche keyword and measure demand vs. supply.

Usage: python store_sweep.py  -> writes ../data/store_sweep.json and ../data/store_sweep.csv
No API key needed (public endpoint). Polite: 1 request/sec.
"""
import csv
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

QUERIES = [
    # e-commerce / DTC
    "shopify store", "new shopify stores", "store leads ecommerce", "shopify app store",
    "builtwith tech stack", "tiktok shop", "etsy shop", "amazon seller",
    # ad intelligence
    "facebook ad library", "tiktok ads library", "google ads transparency", "linkedin ad library",
    # funding / startups
    "sec form d", "crunchbase", "funded startups", "y combinator", "product hunt", "wellfound",
    # hiring signals
    "hiring signals", "greenhouse jobs", "lever jobs", "ashby jobs", "linkedin jobs", "indeed jobs",
    # local business
    "google maps", "businesses without website", "website audit", "google reviews",
    "yelp", "new business filings", "building permits", "fmcsa", "liquor license",
    "restaurant inspection", "npi registry",
    # B2B directories / marketplaces
    "clutch", "g2", "capterra", "trustpilot", "upwork", "trade show exhibitors",
    "conference speakers", "eventbrite", "chamber of commerce", "bbb",
    # creators / communities
    "skool", "whop", "substack", "beehiiv newsletter", "podcast", "gumroad",
    # misc
    "sam.gov contracts", "new domains", "app store", "chrome web store", "kickstarter",
    "zillow", "realtor agents", "email finder",
]

API = "https://api.apify.com/v2/store?search={q}&limit=100"
OUT = Path(__file__).resolve().parent.parent / "data"


def primary_price(item):
    info = item.get("currentPricingInfo") or {}
    model = info.get("pricingModel")
    if model == "PAY_PER_EVENT":
        events = (info.get("pricingPerEvent") or {}).get("actorChargeEvents") or {}
        for ev in events.values():
            if ev.get("isPrimaryEvent"):
                return model, round(ev.get("eventPriceUsd", 0) * 1000, 2)  # $ per 1,000
        return model, None
    if model == "PRICE_PER_DATASET_ITEM":
        return model, info.get("pricePerUnitUsd", 0) * 1000
    if model == "FLAT_PRICE_PER_MONTH":
        return model, info.get("pricePerUnitUsd")
    return model or "FREE/USAGE", None


def summarize(item):
    s = item.get("stats") or {}
    runs = s.get("publicActorRunStats30Days") or {}
    total = runs.get("TOTAL") or 0
    bad = (runs.get("FAILED") or 0) + (runs.get("TIMED-OUT") or 0) + (runs.get("ABORTED") or 0)
    model, price = primary_price(item)
    return {
        "url": item.get("url"),
        "title": item.get("title"),
        "users_total": s.get("totalUsers", 0),
        "users_30d": s.get("totalUsers30Days", 0),
        "users_90d": s.get("totalUsers90Days", 0),
        "rating": s.get("actorReviewRating", 0),
        "reviews": s.get("actorReviewCount", 0),
        "runs_30d": total,
        "fail_rate_30d": round(bad / total, 3) if total else None,
        "last_run": s.get("lastRunStartedAt"),
        "pricing_model": model,
        "price": price,
        "notice": item.get("notice"),
    }


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    raw, rows = {}, []
    for q in QUERIES:
        url = API.format(q=urllib.parse.quote(q))
        with urllib.request.urlopen(url, timeout=30) as resp:
            data = json.load(resp)["data"]
        actors = sorted((summarize(i) for i in data["items"]), key=lambda a: -a["users_30d"])
        raw[q] = {"total_matches": data.get("total"), "actors": actors}
        top = actors[0] if actors else {}
        rows.append({
            "query": q,
            "total_matches": data.get("total"),
            "sum_users_30d_top100": sum(a["users_30d"] for a in actors),
            "actors_ge_100_users_30d": sum(1 for a in actors if a["users_30d"] >= 100),
            "actors_ge_20_users_30d": sum(1 for a in actors if a["users_30d"] >= 20),
            "top_title": top.get("title"),
            "top_url": top.get("url"),
            "top_users_30d": top.get("users_30d"),
            "top_rating": top.get("rating"),
            "top_reviews": top.get("reviews"),
            "top_fail_rate": top.get("fail_rate_30d"),
            "top_price": top.get("price"),
            "top_model": top.get("pricing_model"),
        })
        print(f"{q:28s} matches={data.get('total'):>5}  30d_users={rows[-1]['sum_users_30d_top100']:>7}  top={top.get('users_30d')}")
        time.sleep(1)

    (OUT / "store_sweep.json").write_text(json.dumps(raw, indent=1), encoding="utf-8")
    with open(OUT / "store_sweep.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)


if __name__ == "__main__":
    main()
