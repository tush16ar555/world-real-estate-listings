"""Step 3 (v2): price-prediction model and underpriced-listing flags.

Usage: python model.py ../step1-cleaning/listings_clean.csv .

Changes from v1:
- LightGBM instead of HistGradientBoosting, so every city and full location string can be used
  (v1 was capped at the 250 most common cities).
- Extra inputs from the title and location: sub-type (penthouse, duplex, cottage ...), region,
  area per room, living-area share, relative floor, count of blank fields.
- Validation keeps each development together (GroupKFold on country + location + build year +
  building floors), so units from one complex never sit on both sides. This is the honest number;
  plain random folds are reported too, for comparison with v1.
- Flags are relative to each country's own spread of residuals, not a flat 35%.
"""
import sys, json
import numpy as np, pandas as pd, lightgbm as lgb, joblib
from sklearn.model_selection import KFold, GroupKFold
from feats import build, CATS

IN, OUT = sys.argv[1], sys.argv[2]
df = pd.read_csv(IN)
df = df[df.reliable_country].reset_index(drop=True)
X = build(df)
COLS = [c for c in X.columns]
categories = {}
for c in CATS:
    X[c] = X[c].fillna("na").astype("category"); categories[c] = list(X[c].cat.categories)
y = np.log(df.price_usd)
# a "development" = same location, build year and building height. Only defined when both are known;
# other listings are their own group (grouping them by location alone would turn validation into
# "price a place the model has never seen", which is a different question).
known = df.year_built.notna() & df.building_floors.notna()
dev_key = (df.country + "|" + df.location.fillna("") + "|" + df.year_built.astype(str) + "|"
           + df.building_floors.astype(str))
groups = dev_key.where(known, "single_" + df.index.astype(str)).factorize()[0]

P = dict(n_estimators=3000, learning_rate=0.04, num_leaves=127, min_child_samples=20, cat_smooth=20,
         min_data_per_group=30, cat_l2=10, subsample=0.8, subsample_freq=1, colsample_bytree=0.7,
         verbose=-1, n_jobs=4, random_state=0)

def cv(splits):
    oof, iters = np.zeros(len(df)), []
    for tr, te in splits:
        m = lgb.LGBMRegressor(**P).fit(X.iloc[tr], y.iloc[tr], eval_set=[(X.iloc[te], y.iloc[te])],
                                       callbacks=[lgb.early_stopping(100, verbose=False)])
        oof[te] = m.predict(X.iloc[te]); iters.append(m.best_iteration_)
    return oof, iters

def score(pred_log, mask=slice(None)):
    yy, pp = y[mask], pred_log[mask]
    ape = np.abs(np.exp(pp - yy) - 1)
    return {"r2_log_price": round(float(1 - ((yy - pp) ** 2).sum() / ((yy - yy.mean()) ** 2).sum()), 3),
            "median_abs_pct_error": round(float(np.median(ape)) * 100, 1),
            "share_within_20pct": round(float((ape <= .2).mean()) * 100, 1)}

oof, iters = cv(GroupKFold(5).split(X, groups=groups))          # honest: headline
oof_rand, _ = cv(KFold(5, shuffle=True, random_state=0).split(X))  # comparable with v1

overall = {"listings": len(df), "validation": "5-fold, developments kept together", **score(oof)}
overall["random_split"] = score(oof_rand)
base = df.country.map(df.groupby("country").price_per_m2.median()) * df.total_area_m2
overall["baseline_median_abs_pct_error"] = round(float(np.median(np.abs(base / df.price_usd - 1))) * 100, 1)

pred = np.exp(oof)
ape = np.abs(pred / df.price_usd - 1)
rows = []
for c, idx in df.groupby("country").groups.items():
    m = df.index.isin(idx)
    rows.append({"country": c, "listings": int(m.sum()),
                 "median_abs_pct_error": round(float(np.median(ape[m])) * 100, 1),
                 "share_within_20pct": round(float((ape[m] <= .2).mean()) * 100, 1),
                 "r2_log_price": score(oof, m)["r2_log_price"],
                 "median_abs_pct_error_random_split": score(oof_rand, m)["median_abs_pct_error"]})
per_c = pd.DataFrame(rows).set_index("country").sort_values("median_abs_pct_error")

# flags: how unusual is the gap for this country? robust z-score of the log residual
df["predicted_price_usd"] = pred.round(0)
df["gap_pct"] = ((df.price_usd / pred - 1) * 100).round(1)
resid = y - oof
med = resid.groupby(df.country).transform("median")
mad = resid.groupby(df.country).transform(lambda s: (s - s.median()).abs().median() * 1.4826)
df["gap_z"] = ((resid - med) / mad).round(2)
detail = df[["rooms", "year_built", "building_floors", "bedrooms", "bathrooms"]].notna().sum(axis=1)
deals = df[(df.gap_z <= -2) & (df.gap_pct <= -30) & (detail >= 2)].copy()
# gaps beyond -65% are mostly listing errors (area in sq ft, deposit shown as price)
deals["flag"] = np.where(deals.gap_pct < -65, "likely data error", "possible bargain")
deals = deals.sort_values("gap_pct")
cols = ["flag", "country", "city", "property_type", "price_usd", "predicted_price_usd", "gap_pct", "gap_z",
        "total_area_m2", "price_per_m2", "rooms", "year_built", "title", "url", "image"]
deals[cols].to_csv(f"{OUT}/flagged_underpriced_listings.csv", index=False)
bargains = deals[deals.flag == "possible bargain"]
deals_by_c = bargains.country.value_counts().rename("flagged").to_frame()
deals_by_c["share_pct"] = (deals_by_c.flagged / df.country.value_counts() * 100).round(1)
deals_by_c = deals_by_c.dropna().sort_values("share_pct", ascending=False)

# final model on all data, trees = median of the CV early-stopping points
final = lgb.LGBMRegressor(**{**P, "n_estimators": int(np.median(iters))}).fit(X, y)
joblib.dump({"model": final, "columns": COLS, "cat": CATS, "categories": categories,
             "feature_builder": "feats.build"}, f"{OUT}/price_model.joblib")
df[["country", "city", "property_type", "price_usd", "predicted_price_usd", "gap_pct", "gap_z", "url"]].to_csv(
    f"{OUT}/predictions_oof.csv", index=False)
per_c.to_csv(f"{OUT}/accuracy_by_country.csv")
json.dump({"model_version": 2, "overall": overall, "flagged_total": len(deals), "possible_bargains": len(bargains),
           "likely_data_errors": int((deals.flag == "likely data error").sum()),
           "flag_rule": "asking price at least 2 robust SDs below the country's typical gap, at least 30% under the estimate, and at least 2 detail fields given",
           "flagged_by_country": deals_by_c.to_dict("index")}, open(f"{OUT}/model_metrics.json", "w"), indent=1)
print(json.dumps(overall, indent=1)); print(per_c.to_string()); print(deals.flag.value_counts()); print(deals_by_c.to_string())
