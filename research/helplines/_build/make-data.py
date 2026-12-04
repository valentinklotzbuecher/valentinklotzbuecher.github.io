"""The data of the helpline tour, from the papers' published source data.

Run from the repository root, in the site's Python environment (pandas and
openpyxl):

    python research/helplines/_build/make-data.py

Reads the source data files in data/ and writes
research/helplines/tour/helplines.json. The tour states broad patterns and
few numbers. This script checks each of them and stops if one no longer
holds: change a statement on the page only together with its check here.

The files, all public:
  nature_fig1_call_volumes.xlsx        Source Data Fig. 1 \
  nature_fig2_topics.xlsx              Source Data Fig. 2  | Brülhart, Klotzbücher,
  nature_fig4_lifeline_us.xlsx         Source Data Fig. 4  | Lalive & Reich, Nature
  nature_edfig6_disaster_distress.xlsx Source Data ED Fig. 6 / 600 (2021)
  SI_Data.xlsx   Brülhart, Klotzbücher & Lalive, Scientific Reports 13 (2023),
                 doi.org/10.5281/zenodo.7090520
"""
import json
import re
import warnings
from pathlib import Path

import pandas as pd

warnings.filterwarnings("ignore")           # openpyxl on unstyled sheets

ROOT = Path(__file__).resolve().parents[3]
DATA = ROOT / "data"
OUT = ROOT / "research" / "helplines" / "tour" / "helplines.json"

facts = {}


def check(name, value, test):
    """Keep what the page states, and stop if it no longer holds."""
    assert test, f"{name}: {value!r} no longer holds"
    facts[name] = value


def r(x, digits=1):
    return None if pd.isna(x) else round(float(x), digits)


# --- 1. Call volumes in the first wave (Nature, Fig. 1a) ----------------------
f1 = pd.read_excel(DATA / "nature_fig1_call_volumes.xlsx", sheet_name="Panel a")
f1.columns = ["var", "coef", "lo", "hi", "n", "helplines", "calls", "weighted",
              "event"]
f1 = f1[f1.weighted == "Yes"].copy()          # weighted by calls: the paper's main line
f1["week"] = f1["var"].map(
    lambda s: int(re.search(r"\d+", s).group()) * (-1 if "pre" in s else 1))
f1 = f1.sort_values("week")
# Week 0 is the reference week: no coefficient, zero by construction
wave = {"weeks": [0], "coef": [0.0], "lo": [0.0], "hi": [0.0]}
for _, row in f1.iterrows():
    for k, col in (("weeks", "week"), ("coef", "coef"), ("lo", "lo"), ("hi", "hi")):
        wave[k].append(int(row[col]) if k == "weeks" else r(row[col], 2))
order = sorted(range(len(wave["weeks"])), key=lambda i: wave["weeks"][i])
wave = {k: [v[i] for i in order] for k, v in wave.items()}
assert wave["weeks"] == list(range(-4, 13))

w = f1.set_index("week")
check("volumes: helplines", int(f1.helplines.iloc[0]), f1.helplines.iloc[0] == 21)
check("volumes: peak, six weeks after the outbreak (%)", [int(w.coef.idxmax()), r(w.coef[6])],
      w.coef.idxmax() == 6 and round(w.coef[6]) == 35 and w.lo[6] > 0)
check("volumes: a gradual return", [r(w.coef[k]) for k in (8, 10, 12)],
      w.coef[6] > w.coef[8] > w.coef[10] > w.coef[12] and w.coef[12] < 10)

# --- 2. What the conversations are about (Nature, Fig. 2) --------------------
LABEL8 = {"Fears (incl. of infection)": "Fear", "Loneliness": "Loneliness",
          "Suicidality": "Suicidality", "Addiction": "Addiction",
          "Violence": "Violence", "Physical health": "Physical health",
          "Livelihood": "Livelihood", "Relationships": "Relationships"}
f2a = pd.read_excel(DATA / "nature_fig2_topics.xlsx", sheet_name="Panel a")
f2b = pd.read_excel(DATA / "nature_fig2_topics.xlsx", sheet_name="Panel b")
f2b.columns = ["topic", "coef", "se", "lo", "hi", "n", "helplines"]
# Panel a stacks six groups of callers; the sixth column is the share of all
before = dict(zip(f2a.topic, f2a.Tpremean6))
shares = [{"name": t, "label": LABEL8[t], "before": r(before[t]),
           "change": r(c, 2), "lo": r(lo, 2), "hi": r(hi, 2)}
          for t, c, lo, hi in zip(f2b.topic, f2b.coef, f2b.lo, f2b.hi)]
b = f2b.set_index("topic")
FEAR = "Fears (incl. of infection)"
check("topics: helplines", int(f2b.helplines.max()), f2b.helplines.max() == 12)
check("topics: the two most frequent before the pandemic",
      sorted(before, key=before.get)[-2:],
      sorted(before, key=before.get)[-2:] == ["Loneliness", "Relationships"])
check("topics: the shares of fear and of loneliness increase",
      [r(b.coef[FEAR]), r(b.coef["Loneliness"])],
      b.lo[FEAR] > 0 and b.lo["Loneliness"] > 0)
check("topics: the others remain stable or decrease",
      {LABEL8[t]: r(b.coef[t]) for t in b.index if t not in (FEAR, "Loneliness")},
      all(b.coef[t] < 0 for t in b.index if t not in (FEAR, "Loneliness")))
check("topics: suicidality stable", r(b.coef["Suicidality"], 2),
      b.lo["Suicidality"] < 0 < b.hi["Suicidality"])

# --- 3. The two US helplines (Nature, Fig. 4 and Extended Data Fig. 6) --------
# The files date a week by Stata's week of the year. The raw data are weeks
# that end on a Sunday (obtain_USA.do: nweek = week(ddate - 2), ddate being
# the "date, end of week"), so that Sunday is the first one on or after the
# given date plus two days.


def week_end(d):
    d = pd.Timestamp(d) + pd.Timedelta(days=2)
    return d + pd.Timedelta(days=(6 - d.dayofweek) % 7)


def us_line(path, sheet_total, sheet_states):
    a = pd.read_excel(DATA / path, sheet_name=sheet_total)
    a.columns = ["wdate", "calls", "ma3"]
    a["end"] = a.wdate.map(week_end)
    a["calls"] = (a.calls * 1000).round().astype(int)       # given in thousands
    s = pd.read_excel(DATA / path, sheet_name=sheet_states).iloc[:, :4]
    s.columns = ["state", "wdate", "resid", "avg"]
    s["end"] = s.wdate.map(week_end)
    return a.sort_values("end"), s.sort_values(["state", "end"])


life_t, life_s = us_line("nature_fig4_lifeline_us.xlsx", "Panel a", "Panels b-e")
ddh_t, ddh_s = us_line("nature_edfig6_disaster_distress.xlsx", "Panel a", "Panel b")
assert list(life_t.end) == list(ddh_t.end) and len(life_t) == 116
assert life_t.end.is_unique and (life_t.end.diff().dropna() == pd.Timedelta(days=7)).all()
# The paper's Methods: from the week to 6 January 2019 to the week ending on
# Sunday, 21 March 2021
assert life_t.end.iloc[0] == pd.Timestamp("2019-01-06")
assert life_t.end.iloc[-1] == pd.Timestamp("2021-03-21")
us_weeks = [d.strftime("%Y-%m-%d") for d in life_t.end]
state_weeks = sorted(life_s.end.unique())
assert state_weeks == sorted(ddh_s.end.unique()) and len(state_weeks) == 64
assert state_weeks == list(life_t.end[life_t.end >= "2020-01-01"])


def states_block(s):
    names = sorted(s.state.unique())
    wide = s.pivot(index="state", columns="end", values="resid").reindex(
        index=names, columns=state_weeks)
    avg = s.drop_duplicates("end").set_index("end").avg.reindex(state_weeks)
    return {"names": names,
            "resid": [[r(v) for v in row] for row in wide.values],
            "avg": [r(v) for v in avg]}


lt = life_t.set_index("end").calls
dt = ddh_t.set_index("end").calls
check("Lifeline: calls a week in 2019", int(round(lt["2019"].mean(), -3)),
      round(lt["2019"].mean(), -3) == 32_000)
# The first wave, to the end of June 2020, against the same weeks of 2019
# (52 weeks earlier)
first = lt["2020-03-15":"2020-06-30"]
year_before = lt.shift(52)["2020-03-15":"2020-06-30"]
assert len(first) == 16 and year_before.notna().all()
check("Lifeline: first wave no higher than the same weeks of 2019 (ratio)",
      r(first.mean() / year_before.mean(), 3), first.mean() <= year_before.mean())
check("Lifeline: over 35,000 a week in late 2020 and early 2021",
      [int(lt["2020-09-01":"2020-12-31"].mean()), int(lt["2021"].mean())],
      lt["2020-09-01":"2020-12-31"].mean() > 35_000 and lt["2021"].mean() > 35_000)
check("Lifeline: states", int(life_s.state.nunique()), life_s.state.nunique() == 51)
early20 = dt["2020-01-01":"2020-02-29"].mean()
check("Disaster Distress Helpline: calls rise sharply in March 2020",
      [dt.idxmax().strftime("%Y-%m-%d"), r(dt.max() / early20)],
      dt.idxmax() == pd.Timestamp("2020-03-29") and dt.max() > 5 * early20)

us = {"weeks": us_weeks,
      "stateWeeks": [d.strftime("%Y-%m-%d") for d in state_weeks],
      "lifeline": {"total": [int(v) for v in life_t.calls], **states_block(life_s)},
      "ddh": {"total": [int(v) for v in ddh_t.calls], **states_block(ddh_s)}}

# --- 4. Germany, by age (Scientific Reports, Figs. 1B and 2) ------------------
SI = DATA / "SI_Data.xlsx"
AGES = {"0-14": "children", "15-19": "teens", "20+": "adults"}

# 4a. Calls a day by month, against February 2020 (percent)
v = pd.read_excel(SI, sheet_name="Fig 1B")
v.columns = ["month", "coef", "lo", "hi", "age"]
v["age"] = v.age.map(AGES)
months = sorted(set(v.month) | {pd.Timestamp("2020-02-01")})
volumes = {}
for age, g in v.groupby("age"):
    g = g.set_index("month")[["coef", "lo", "hi"]].reindex(months)
    g.loc[pd.Timestamp("2020-02-01")] = 0.0             # the month of reference
    volumes[age] = {k: [r(x) for x in g[k]] for k in ("coef", "lo", "hi")}
after = [m for m in months if m >= pd.Timestamp("2020-03-01")]
va = v[v.age == "adults"].set_index("month")
vt = v[v.age == "teens"].set_index("month")
vc = v[v.age == "children"].set_index("month")
check("adults: more conversations after the outbreak (months clearly above February 2020)",
      [int((va.lo[after] > 0).sum()), len(after)], (va.lo[after] > 0).all())
check("children: no sustained increase (months clearly above)",
      int((vc.lo[after] > 0).sum()), (vc.lo[after] > 0).sum() == 0)
check("adolescents: no sustained increase (months clearly above)",
      [int((vt.lo[after] > 0).sum()), len(after)],
      (vt.lo[after] > 0).sum() < len(after) / 3 and vt.coef[after[-12:]].mean() < 5)

# 4b. Twenty topics, week by week: distance of a topic's share of
# conversations from the same week of 2019, in percentage points. The sheet
# gives no age group; the number of observations does (as on the home page).
t = pd.read_excel(SI, sheet_name="Fig 2")
t.columns = ["topic", "week", "coef", "se", "lo", "hi", "n", "shown"]
t["age"] = pd.cut(t.n, [0, 200_000, 1_000_000, float("inf")],
                  labels=["children", "teens", "adults"]).astype(str)


def split(label):
    m = re.match(r"^\s*(.*?)\s*\[([\d.]*)\]\s*$", str(label))
    name, base = m.group(1).strip() or "Other topics", m.group(2)
    return name, (float(base) if base not in ("", ".") else None)


t["name"] = t.topic.map(lambda s: split(s)[0])
t["base"] = t.topic.map(lambda s: split(s)[1])
LABEL20 = {
    "Family relations": "Family", "Mental health (severe)": "Mental health, severe",
    "Sexuality": "Sexuality", "School/education": "School", "Love/romance": "Love",
    "Peers/friends": "Peers and friends",
    "Mental h. (moderate)": "Mental health, moderate",
    "Physical health": "Physical health", "Violence": "Violence",
    "Suicidality": "Suicidality", "Fears/anxiety": "Fears",
    "Loneliness": "Loneliness", "Life with partner": "Life with a partner",
    "Addiction": "Addiction", "Grief/loss": "Grief", "Money/Work": "Money and work",
    "Pregnancy": "Pregnancy", "Leisure/hobbies": "Leisure",
    "Society/religion": "Society and religion", "Other topics": "Other topics"}
# Short names, for the steps of the tour to call a topic by
ID20 = {
    "Family relations": "family", "Mental health (severe)": "severe",
    "Sexuality": "sexuality", "School/education": "school", "Love/romance": "love",
    "Peers/friends": "peers", "Mental h. (moderate)": "moderate",
    "Physical health": "health", "Violence": "violence", "Suicidality": "suicide",
    "Fears/anxiety": "fears", "Loneliness": "loneliness",
    "Life with partner": "partner", "Addiction": "addiction", "Grief/loss": "grief",
    "Money/Work": "money", "Pregnancy": "pregnancy", "Leisure/hobbies": "leisure",
    "Society/religion": "society", "Other topics": "other"}
assert set(t.name) == set(LABEL20) == set(ID20), sorted(set(t.name) ^ set(LABEL20))
weeks = sorted(t.week.unique())
assert len(weeks) == 126
names = list(LABEL20)                       # the order of the paper's figure
topics = []
for nm in names:
    g = t[t.name == nm].drop_duplicates("age").set_index("age").base
    topics.append({"id": ID20[nm], "name": nm, "label": LABEL20[nm],
                   "base": {a: g[a] for a in ("children", "teens", "adults")}})
coef, n_obs = {}, {}
for age in ("children", "teens", "adults"):
    g = t[t.age == age]
    wide = g.pivot(index="name", columns="week", values="coef").reindex(
        index=names, columns=weeks)
    assert not wide.isna().any().any()
    coef[age] = [[r(x, 2) for x in row] for row in wide.values]
    n_obs[age] = int(g.n.iloc[0])


def topic(age, name, since="2020-03-18"):
    """One topic's weekly estimates from the first lockdown on."""
    return t[(t.age == age) & (t.name == name)].set_index("week")[since:]


def weeks_clear(age, name):
    """In how many weeks the topic is clearly below, and clearly above, 2019."""
    g = topic(age, name)
    return [int((g.hi < 0).sum()), int((g.lo > 0).sum()), len(g)]


def less(age, name):
    below, above, n = weeks_clear(age, name)
    return below > n / 2 and above < n / 10 and topic(age, name).coef.mean() < 0


def more(age, name):
    below, above, n = weeks_clear(age, name)
    return above > 2 * below and above > n / 3 and topic(age, name).coef.mean() > 0


check("conversations by age", n_obs, 2_600_000 < sum(n_obs.values()) < 3_000_000)
check("children: school comes up less (weeks below, above, all)",
      weeks_clear("children", "School/education"), less("children", "School/education"))
check("children: peers come up less", weeks_clear("children", "Peers/friends"),
      less("children", "Peers/friends"))
check("children: family comes up more", weeks_clear("children", "Family relations"),
      more("children", "Family relations"))
sev = topic("children", "Mental health (severe)").coef
check("children: mental health more often later in the pandemic (mean 2020, 2021, 2022)",
      [r(sev[str(y)].mean()) for y in (2020, 2021, 2022)],
      more("children", "Mental health (severe)")
      and sev["2021"].mean() > sev["2020"].mean() and sev["2022"].mean() > sev["2020"].mean())
for nm in ("Violence", "Suicidality"):
    check(f"children: {nm.lower()} more frequent than before the pandemic",
          weeks_clear("children", nm), more("children", nm))
check("adolescents: sexuality comes up less", weeks_clear("teens", "Sexuality"),
      less("teens", "Sexuality"))
check("adolescents: family comes up more", weeks_clear("teens", "Family relations"),
      more("teens", "Family relations"))
check("adolescents: violence more frequent than before the pandemic",
      weeks_clear("teens", "Violence"), more("teens", "Violence"))
for nm in ("Fears/anxiety", "Loneliness"):
    g = topic("adults", nm, "2020-03-11")[:"2020-05-31"]
    check(f"adults: {LABEL20[nm].lower()} up after the outbreak (weeks clearly above, of)",
          [int((g.lo > 0).sum()), len(g)], (g.lo > 0).sum() >= len(g) - 1)
fears = topic("adults", "Fears/anxiety", "2020-01-01").coef
check("adults: fears rise again when Russia invades Ukraine (highest week of 2022)",
      fears["2022"].idxmax().strftime("%Y-%m-%d"),
      fears["2022"].idxmax() == pd.Timestamp("2022-02-26")
      and fears["2022"].max() > 3 * fears["2021"].abs().mean())

de = {"months": [m.strftime("%Y-%m") for m in months], "volumes": volumes,
      "weeks": [pd.Timestamp(x).strftime("%Y-%m-%d") for x in weeks],
      "topics": topics, "coef": coef, "n": n_obs,
      "events": {"lockdown": "2020-03-16", "invasion": "2022-02-24"}}

# What was checked above is printed, not shipped with the figures' data
out = {"wave": wave, "shares": shares, "us": us, "de": de}
OUT.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n",
               encoding="utf-8")
print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size:,} bytes")
for k, val in facts.items():
    print(f"  {k}: {val}")
