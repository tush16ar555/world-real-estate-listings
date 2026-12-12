import pandas as pd, numpy as np, re
SUB = ["penthouse","duplex","studio","cottage","bungalow","condo","townhouse","villa","house","apartment","land","commercial","office","hotel","farm","chalet","mansion","castle"]
def build(df):
    X = pd.DataFrame(index=df.index)
    for c in ["total_area_m2","living_area_m2","rooms","bedrooms","bathrooms","year_built","building_floors","floor"]:
        X[c] = df[c]
    t = df.title.str.lower()
    X["subtype"] = t.apply(lambda s: next((w for w in SUB if w in s.split(" in ")[0]), "other"))
    parts = df.location.fillna("").str.split(r",\s*")
    X["location"] = df.location
    X["region"] = parts.apply(lambda p: p[-2] if len(p) >= 2 else "none") + "|" + df.country
    X["city"] = df.city + "|" + df.country
    X["country"] = df.country
    X["property_type"] = df.property_type
    X["agency"] = df.url.str.extract(r"property-for-sale/[^/]+/([^/]+)/")[0]
    X["area_per_room"] = df.total_area_m2 / df.rooms
    X["living_share"] = df.living_area_m2 / df.total_area_m2
    X["floor_share"] = df.floor / df.building_floors
    X["n_missing"] = df[["living_area_m2","rooms","bedrooms","bathrooms","year_built","building_floors","floor"]].isna().sum(axis=1)
    X["loc_depth"] = parts.str.len()
    return X
CATS = ["subtype","location","region","city","country","property_type","agency"]
