"""The data of the helpline tour, from the papers' published source data.

Run from the repository root, in the site's Python environment (pandas and
openpyxl):

    python research/helplines/_build/make-data.py

Reads the source data files in data/ and writes
research/helplines/tour/helplines.json. It computes every number the page
states and stops if one no longer holds: change a number on the page only
together with its check here.

The files, all public:
  nature_fig1_call_volumes.xlsx        Source Data Fig. 1 \
  nature_fig2_topics.xlsx              Source Data Fig. 2  | Brülhart, Klotzbücher,
  nature_fig4_lifeline_us.xlsx         Source Data Fig. 4  | Lalive & Reich, Nature
  nature_edfig6_disaster_distress.xlsx Source Data ED Fig. 6 / 600 (2021)
  SI_Data.xlsx   Brülhart, Klotzbücher & Lalive, Scientific Reports 13 (2023),
                 doi.org/10.5281/zenodo.7090520
"""
import json
import math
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
    """Keep a number the page states, and stop if it no longer holds."""
    assert test, f"{name}: {value!r} no longer holds"
    facts[name] = value


def r(x, digits=1):
    return None if pd.isna(x) else round(float(x), digits)


# --- 1. The first wave: call volumes around the outbreak (Nature, Fig. 1a) ----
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
check("wave helplines", int(f1.helplines.iloc[0]), f1.helplines.iloc[0] == 21)
check("wave calls", int(f1.calls.iloc[0]), f1.calls.iloc[0] == 1_425_813)
check("wave peak week", int(w.coef.idxmax()), w.coef.idxmax() == 6)
check("wave peak, percent", r(w.coef[6]), round(w.coef[6]) == 35 and w.lo[6] > 20)
check("wave first clear rise, week", 3,
      w.lo[3] > 0 and all(w.lo[k] <= 0 for k in (1, 2)))
check("wave week 11, percent", r(w.coef[11]), round(w.coef[11]) == 6 and w.lo[11] < 0)

# --- 2. What the calls were about (Nature, Fig. 2) ---------------------------
LABEL8 = {"Fears (incl. of infection)": "Fear", "Loneliness": "Loneliness",
          "Suicidality": "Suicidal thoughts", "Addiction": "Addiction",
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
check("topics: helplines with topics", int(f2b.helplines.max()),
      f2b.helplines.max() == 12)
# Relationships and loneliness are the two most frequent. Fear is not the
# third (physical health is, with 15%): the page names the three shares
# without calling them the top three.
check("before: relationships, loneliness, fear (%)",
      [round(before[t]) for t in ("Relationships", "Loneliness",
                                  "Fears (incl. of infection)")],
      [round(before[t]) for t in ("Relationships", "Loneliness",
                                  "Fears (incl. of infection)")] == [37, 20, 13]
      and sorted(before, key=before.get)[-2:] == ["Loneliness", "Relationships"])
check("fear gains (p.p.)", r(b.coef["Fears (incl. of infection)"]),
      r(b.coef["Fears (incl. of infection)"]) == 2.4
      and b.lo["Fears (incl. of infection)"] > 0)
check("loneliness gains (p.p.)", r(b.coef["Loneliness"]),
      r(b.coef["Loneliness"]) == 1.5 and b.lo["Loneliness"] > 0)
check("no other topic gains", True,
      all(b.coef[t] < 0 for t in b.index
          if t not in ("Fears (incl. of infection)", "Loneliness")))
check("relationships, livelihood, violence, addiction lose share",
      [r(b.coef[t]) for t in ("Relationships", "Livelihood", "Violence",
                              "Addiction")],
      all(b.hi[t] < 0 for t in ("Relationships", "Livelihood", "Violence",
                                "Addiction")))
check("suicidal thoughts: no change", r(b.coef["Suicidality"], 2),
      b.lo["Suicidality"] < 0 < b.hi["Suicidality"]
      and abs(b.coef["Suicidality"]) < 0.1)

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


def total(t, end):
    return int(t.set_index("end").calls[pd.Timestamp(end)])


def share(s, end, above):
    g = s[s.end == pd.Timestamp(end)].resid
    return int((g > 0).sum() if above else (g < 0).sum()), int(len(g))


lt = life_t.set_index("end").calls
dt = ddh_t.set_index("end").calls
check("Lifeline, calls a week in 2019", int(round(lt["2019"].mean(), -3)),
      round(lt["2019"].mean(), -3) == 32_000)
# The week to 5 April 2020 against the week of 2019 the file sets beside it
low = lt["2020-03-01":"2020-05-31"]
check("Lifeline, lowest week of spring 2020", low.idxmin().strftime("%Y-%m-%d"),
      low.idxmin() == pd.Timestamp("2020-04-05"))
check("Lifeline, lowest week of spring 2020: calls", total(life_t, "2020-04-05"),
      round(total(life_t, "2020-04-05"), -2) == 29_300)
# The six weeks to 26 April 2020 against the same six weeks a year before
# (52 weeks earlier)
six = lt["2020-03-22":"2020-04-26"]
before = lt.shift(52)["2020-03-22":"2020-04-26"]
assert len(six) == 6 and before.notna().all()
check("Lifeline, six weeks from mid-March 2020 against a year before (%)",
      r((six.mean() / before.mean() - 1) * 100),
      round((six.mean() / before.mean() - 1) * 100) == -7)
check("Lifeline, weeks of those six below a year before", int((six.values < before.values).sum()),
      (six.values < before.values).sum() >= 5)
# No state stands out in the last week of March 2020
top = life_s[life_s.end == pd.Timestamp("2020-03-29")].resid.max()
check("Lifeline, highest state in the week to 29 March 2020 (% above its average)",
      r((math.exp(top / 100) - 1) * 100), round((math.exp(top / 100) - 1) * 100) == 12)
check("Lifeline, over 35,000 a week in late 2020 and early 2021",
      [int(lt["2020-09-01":"2020-12-31"].mean()), int(lt["2021"].mean())],
      lt["2020-09-01":"2020-12-31"].mean() > 35_000 and lt["2021"].mean() > 35_000)

check("DDH, calls a week in 2019", int(round(dt["2019"].mean(), -1)),
      round(dt["2019"].mean(), -1) == 220)
check("DDH, highest week", [dt.idxmax().strftime("%Y-%m-%d"), int(dt.max())],
      dt.idxmax() == pd.Timestamp("2020-03-29") and round(dt.max(), -2) == 3400)
check("DDH, states above their average, week to 22 March 2020",
      share(ddh_s, "2020-03-22", True), share(ddh_s, "2020-03-22", True) == (48, 48))
five = ddh_s[ddh_s.end == pd.Timestamp("2020-03-29")].resid >= math.log(5) * 100
check("DDH, states at five times their average or more, week to 29 March 2020",
      [int(five.sum()), int(len(five))], (int(five.sum()), int(len(five))) == (38, 48))
early = dt["2021"].mean() / dt["2019-01-01":"2019-03-24"].mean()
check("DDH, early 2021 against early 2019 (times)", r(early), 4 <= early < 5)

# Two states that stand out from the rest after the first wave
gap = ddh_s.assign(gap=ddh_s.resid - ddh_s.groupby("end").resid.transform("mean"))
late = gap[gap.end >= "2020-06-01"].sort_values("gap", ascending=False)
check("DDH, state furthest above the others after May 2020",
      [late.state.iloc[0], late.end.iloc[0].strftime("%Y-%m-%d")],
      late.state.iloc[0] == "Louisiana"
      and late.end.iloc[0] == pd.Timestamp("2020-08-30"))
la = ddh_s[ddh_s.state == "Louisiana"].set_index("end").resid
check("DDH, Louisiana's highest week", la.idxmax().strftime("%Y-%m-%d"),
      la.idxmax() == pd.Timestamp("2020-08-30"))
tx = gap[gap.state == "Texas"].set_index("end")
tx21 = tx[tx.index >= "2021-01-01"]
check("DDH, Texas's highest week of 2021", tx21.resid.idxmax().strftime("%Y-%m-%d"),
      tx21.resid.idxmax() == pd.Timestamp("2021-02-21")
      and tx21.gap[pd.Timestamp("2021-02-21")] > 100)

us = {"weeks": us_weeks,
      "stateWeeks": [d.strftime("%Y-%m-%d") for d in state_weeks],
      "lifeline": {"total": [int(v) for v in life_t.calls], **states_block(life_s)},
      "ddh": {"total": [int(v) for v in ddh_t.calls], **states_block(ddh_s)}}

# --- 4. Germany, by age (Scientific Reports, Figs. 1B, 2 and 4) --------------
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
check("adults, April 2020 (%)", r(va.coef["2020-04-01"]),
      round(va.coef["2020-04-01"]) == 20)
check("adults, a year later (%)", [r(va.coef[m]) for m in ("2021-03-01", "2021-04-01")],
      all(round(va.coef[m], -1) == 30 for m in ("2021-01-01", "2021-02-01",
                                                 "2021-03-01", "2021-04-01")))
check("adults, months clearly above February 2020",
      [int((va.lo[after] > 0).sum()), len(after)],
      (va.lo[after] > 0).all() and len(after) == 27)
up = [m.strftime("%Y-%m") for m in after if vt.lo[m] > 0]
check("adolescents, months clearly above", up,
      up == ["2020-04", "2020-05", "2021-01", "2021-02", "2021-03", "2021-04"])
check("children, months clearly above", int((vc.lo[after] > 0).sum()),
      (vc.lo[after] > 0).sum() == 0)
check("children, months below February 2020", [int((vc.coef[after] < 0).sum()), len(after)],
      (vc.coef[after] < 0).sum() >= 20)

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
    "Peers/friends": "Friends and peers",
    "Mental h. (moderate)": "Mental health, moderate",
    "Physical health": "Physical health", "Violence": "Violence",
    "Suicidality": "Suicidal thoughts", "Fears/anxiety": "Fears",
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


def topic(age, name):
    return t[(t.age == age) & (t.name == name)].set_index("week")


def peak(age, name, high=True):
    g = topic(age, name)
    wk = g.coef.idxmax() if high else g.coef.idxmin()
    return [r(g.coef[wk]), wk.strftime("%Y-%m-%d")]


check("conversations by age", n_obs,
      2_600_000 < sum(n_obs.values()) < 3_000_000)
check("children, school: share in 2019 (%)", topic("children", "School/education").base.iloc[0],
      round(topic("children", "School/education").base.iloc[0]) == 22)
check("children, school: lowest week", peak("children", "School/education", False),
      peak("children", "School/education", False) == [-13.7, "2020-04-15"])
fam = topic("children", "Family relations")
check("children, family: week of 25 March 2020", r(fam.coef["2020-03-25"]),
      round(fam.coef["2020-03-25"]) == 12 and fam.lo["2020-03-25"] > 0)
check("children, family: highest week", peak("children", "Family relations"),
      peak("children", "Family relations") == [14.2, "2021-02-05"])
check("children, friends and peers: lowest week", peak("children", "Peers/friends", False),
      peak("children", "Peers/friends", False)[0] <= -8)
check("children, moderate mental health: highest week",
      peak("children", "Mental h. (moderate)"),
      peak("children", "Mental h. (moderate)") == [13.1, "2020-04-01"])
mod = topic("children", "Mental h. (moderate)").coef
check("children, moderate mental health fades", r(mod["2020-09-01":"2020-12-31"].mean()),
      abs(mod["2020-09-01":"2020-12-31"].mean()) < 1)
sev = topic("children", "Mental health (severe)")
check("children, severe mental health: highest week", peak("children", "Mental health (severe)"),
      peak("children", "Mental health (severe)") == [10.9, "2021-12-24"])
check("children, severe mental health: share in 2019 (%)", sev.base.iloc[0],
      round(sev.base.iloc[0]) == 7)
yearly = [sev.coef[str(y)].mean() for y in (2020, 2021)]
check("children, severe mental health climbs", [r(x) for x in yearly],
      yearly[0] < yearly[1])
sui = topic("children", "Suicidality")
check("children, suicidal thoughts: highest week and share in 2019",
      peak("children", "Suicidality") + [float(sui.base.iloc[0])],
      peak("children", "Suicidality")[1] == "2021-12-24" and sui.base.iloc[0] == 4.0
      and sui.coef["2021"].mean() > sui.coef["2020"].mean() > 0)
check("adolescents, family: highest week", peak("teens", "Family relations"),
      peak("teens", "Family relations") == [7.1, "2020-06-24"])
check("adolescents, sexuality: lowest week", peak("teens", "Sexuality", False),
      -8 < peak("teens", "Sexuality", False)[0] <= -7)
check("violence: highest week, children and adolescents",
      [peak("children", "Violence"), peak("teens", "Violence")],
      peak("children", "Violence")[0] >= 5 and peak("teens", "Violence")[0] >= 5
      and (topic("children", "Violence").lo > 0).sum() > 40
      and (topic("teens", "Violence").lo > 0).sum() > 40)
check("adults, fears: highest week", peak("adults", "Fears/anxiety"),
      peak("adults", "Fears/anxiety") == [6.7, "2020-03-18"])
check("adults, loneliness: highest week", peak("adults", "Loneliness"),
      peak("adults", "Loneliness") == [4.4, "2020-04-01"])
fears22 = topic("adults", "Fears/anxiety").coef["2022"]
check("adults, fears: highest week of 2022", [r(fears22.max()), fears22.idxmax().strftime("%Y-%m-%d")],
      fears22.idxmax() == pd.Timestamp("2022-02-26") and fears22.max() > 6)
mad = {a: t[t.age == a].coef.abs().mean() for a in ("children", "teens", "adults")}
check("how far topics move: mean distance from 2019 (p.p.)", {a: r(x, 2) for a, x in mad.items()},
      mad["adults"] < 0.5 * mad["children"] and mad["teens"] < mad["children"])

# 4c. The first month of the pandemic and the first month of the war
c = pd.read_excel(SI, sheet_name="Fig 4").iloc[:, :7]
c.columns = ["coef", "lo", "hi", "n", "age", "crisis", "topic"]
c["age"] = c.age.map(AGES)
c["crisis"] = c.crisis.map(lambda s: "pandemic" if s.startswith("Pandemic") else "war")
assert set(c.topic) == set(LABEL20) and len(c) == 120
ROWS = [("Fears/anxiety", "children"), ("Fears/anxiety", "teens"),
        ("Fears/anxiety", "adults"), ("Loneliness", "adults"),
        ("Family relations", "children"), ("School/education", "children"),
        ("Peers/friends", "children")]


def crisis(topic_, age, which):
    g = c[(c.topic == topic_) & (c.age == age) & (c.crisis == which)].iloc[0]
    return [r(g.coef, 2), r(g.lo, 2), r(g.hi, 2)]


crises = [{"topic": tp, "label": LABEL20[tp], "age": ag,
           "pandemic": crisis(tp, ag, "pandemic"), "war": crisis(tp, ag, "war")}
          for tp, ag in ROWS]
cr = {(d["topic"], d["age"]): d for d in crises}


def clear(x):                       # the interval leaves zero out
    return x[1] > 0 or x[2] < 0


for tp, ag in [("Fears/anxiety", "children"), ("Fears/anxiety", "adults")]:
    d = cr[(tp, ag)]
    check(f"fear after both crises, {ag}", [r(d["pandemic"][0]), r(d["war"][0])],
          d["pandemic"][1] > 0 and d["war"][1] > 0)
d = cr[("Fears/anxiety", "teens")]
check("fear, adolescents: no clear change", [r(d["pandemic"][0]), r(d["war"][0])],
      not clear(d["pandemic"]) and not clear(d["war"]))
for tp, ag in [("Family relations", "children"), ("School/education", "children"),
               ("Peers/friends", "children"), ("Loneliness", "adults")]:
    d = cr[(tp, ag)]
    # After the invasion nothing clear: the interval holds zero, or ends at it
    check(f"{LABEL20[tp].lower()}, {ag}: moves after the pandemic only",
          [r(d["pandemic"][0]), r(d["war"][0])],
          clear(d["pandemic"]) and d["war"][1] < 0 and d["war"][2] > -0.05
          and abs(d["war"][0]) < 0.3 * abs(d["pandemic"][0]))

de = {"months": [m.strftime("%Y-%m") for m in months], "volumes": volumes,
      "weeks": [pd.Timestamp(x).strftime("%Y-%m-%d") for x in weeks],
      "topics": topics, "coef": coef, "n": n_obs, "crises": crises,
      "events": {"lockdown": "2020-03-16", "invasion": "2022-02-24"}}

# The numbers checked above are printed, not shipped with the figures' data
out = {"wave": wave, "shares": shares, "us": us, "de": de}
OUT.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n",
               encoding="utf-8")
print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size:,} bytes")
for k, val in facts.items():
    print(f"  {k}: {val}")
