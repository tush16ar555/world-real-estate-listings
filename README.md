# World Real Estate Listings: Cleaned, Ranked and Modelled (125k listings, 20 countries)

A cleaned, analysis-ready version of about 147,000 property listings from **realting.com**, plus market rankings adjusted for property mix, a price-prediction model and a list of listings that ask unusually little for their country.

> **Asking prices, not sales.** Every price here is what a seller listed on one site, converted to USD when the data was scraped. Coverage is uneven: Turkey, Hungary and Russia make up almost half the listings, and the site leans toward new builds and international buyers.

## Source and credit

Derived from the Kaggle dataset [**World's Real Estate Data (147k)**](https://www.kaggle.com/datasets/toriqulstu/worlds-real-estate-data147k) by toriqul (file `world_real_estate_data(147k).csv`, CC0: Public Domain), which was scraped from realting.com. Credit goes to its author. This derived dataset uses the same CC0 license. Listing and image URLs point to realting.com.

## Files

| File | Rows | What it is |
|---|---|---|
| `listings_clean.csv` | 126,241 | One row per listing after cleaning (all 26 countries) |
| `country_summary.csv` | 26 | Raw medians per country |
| `country_adjusted_prices.csv` | 20 | Countries ranked by price per m² for a standard 80 m² apartment, with 95% ranges |
| `city_adjusted_prices.csv` | ~300 | The same for cities and districts, with discount against the country level |
| `predictions_oof.csv` | 125,376 | Model estimate for every listing in the 20 main countries, plus the gap to its asking price |
| `accuracy_by_country.csv` | 20 | Model error per country |
| `flagged_underpriced_listings.csv` | 2,555 | Listings asking far below their estimate (possible bargain or likely data error) |
| `model_metrics.json` | | Headline model numbers and the flag rule |
| `price_model.joblib` | | Trained LightGBM model (LightGBM 4.7, scikit-learn 1.8, pandas 3.0) |
| `feats.py`, `model.py` | | Feature builder and training script |

## Cleaning (147,536 to 126,241 rows)

- Dropped rows with no country, a zero price or no area.
- Removed exact duplicates, then near-duplicates (same country, city, type, area and price), keeping the most complete copy.
- Kept areas from 10 to 5,000 m² and prices from $50 to $50,000 per m², then trimmed each country's top and bottom 1% of price per m².
- Converted area text ("120 m²") to numbers. Blanked impossible values: build years outside 1800 to 2030, living area larger than total area, and a floor above the building's top floor.
- Added `city`, `property_type`, `price_per_m2`, `market_level` and `reliable_country` (at least 500 listings: 20 countries).

## Columns in `listings_clean.csv`

| Column | Meaning |
|---|---|
| country, city, location | Country, city or area from the title, and the site's full location string |
| market_level | Whether `city` is a city, district or region |
| property_type | apartment, house, villa, townhouse or other |
| price_usd, price_per_m2 | Asking price in USD, and price divided by total area |
| total_area_m2, living_area_m2 | Areas in m² (living area is often blank) |
| rooms, bedrooms, bathrooms | As listed (often blank) |
| year_built, building_floors, floor | Building details (often blank) |
| reliable_country | True for countries with 500 or more listings |
| title, url, image | Listing title, link and image link on realting.com |

## Price model in brief

- **What it is:** LightGBM on log price, using location (country, region, city, full location), type and sub-type, areas, rooms, building details, listing agency and a few ratios.
- **Validation:** 5-fold, with units from the same development kept in the same fold.
- **Accuracy:** R² of **0.877**. Median error is **19.8%**, against 32.2% for a country-median price-per-m² rule. Error ranges from 8% in Russia to 32% in Finland.
- **Flags:** a listing is flagged when it asks at least 30% under its estimate and is at least 2 robust standard deviations below its country's typical gap. That gives 2,283 possible bargains and 272 likely data errors. Treat flags as leads to check, not confirmed deals.

The companion notebook walks through all of this with charts. Source code and files: https://github.com/tush16ar555/world-real-estate-listings

## License

CC0: Public Domain, matching the original dataset.
