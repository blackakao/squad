"""Signed points: positive work, negative recovery, omitted activities neutral."""
MIN, MAX = 0, 100
BANDS = [(MAX, 0, "탈진", "#ef5350"), (80, 50, "극심한 피로", "#ff922b"),
         (50, 80, "피로", "#e6bc23"), (MIN, 100, "정상", "#37b875")]
BLOCK = True
ESTATE_COST = 0
HOURLY = dict(training=6, physical=9, mental=8, gather=7, patrol=10, commission=12)
FIXED = dict(hunt=3, quest=3, dungeon=2)
OVERRIDES = {}  # row ID -> signed fixed points
TRANSPORT = {"도보": 12, "말": 3}  # points/hour
REST = ("inn", "estate", "lodging")


def migrate(state):
    old = not state.get("fatigueVersion")
    for m in state["members"].values():
        f = m.get("fatigue", MAX if old else MIN)
        m["fatigue"] = clamp(MAX-f if old else f)
    state["fatigueVersion"] = 1


def clamp(value):
    return min(MAX, max(MIN, int(value)))


def band(member):
    return next(b for b in BANDS if member["fatigue"] >= b[0])


def blocked(member):
    return BLOCK and member["fatigue"] >= MAX


def rule(row):
    kind = row["type"]
    if row.get("id") in OVERRIDES:
        return OVERRIDES[row["id"]], 0
    if kind in REST:
        return -row.get("fatigue", 0), 0
    if kind == "transport":
        return 0, TRANSPORT.get(row.get("name"), 0)
    if kind == "hunt":
        return FIXED[kind]+max(0, row.get("level", 1)-1), 0
    return FIXED.get(kind, 0), HOURLY.get(kind, 0)


def points(row, seconds=None):
    fixed, rate = rule(row)
    return fixed or (max(1, int(rate*(row.get("seconds", 0) if seconds is None else seconds)/3600)) if rate else 0)


def apply(members, names, delta):
    changes = {}
    for name in names:
        m = members[name]
        before = m["fatigue"]
        m["fatigue"] = clamp(before+delta)
        changes[name] = m["fatigue"]-before
    return changes
