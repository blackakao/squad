"""Non-persistent developer route planning and player permission checks."""
from navigation import ROOT, Graph, load, player_rows

content = load(ROOT / "data/regions.json")
network = load(ROOT / "data/world-navigation.json")
graph = Graph(content, network)
graph.build()
query = dict(a="RYUK-013", b="RYUK-063", plan=True)
result = graph.search(query)
assert result["permits"] == ["RYUK 군 통행증"] and result["fee"] == 0
assert "error" in graph.search(dict(query, plan=False))
state = dict(hub=query["a"], gold=100, rep={})
assert not any(r["type"] == "route" and r["id"] == "nav:"+result["ids"][0]
               for r in player_rows(content, network, state))

# Exercise a toll, destination reputation and a permit on the same itinerary.
edges = {e["id"]: e for e in network["routes"]}
first, second, third = [edges[i] for i in result["ids"][:3]]
network["routes"] = [first, second, third]
first.update(access="통행료 필요", condition="7", fee=2, overrides=["condition","fee"])
second.update(access="평판 조건 필요", condition="10", fee=4, overrides=["condition","fee"])
third.update(modes=["말"], overrides=["modes","condition"])
graph.build()
trip = graph.search(query)
assert trip["fee"] == 13 and trip["permits"] == ["RYUK 군 통행증"]
assert trip["reputation"][0]["minimum"] == 10 and trip["modes"] == ["말"]
assert "error" in graph.search(dict(query, mode="도보"))
assert graph.search(dict(query, strategy="지정 경로", ids=trip["ids"]))["fee"] == 13
for flags in [dict(review=True), dict(review=False, open=False)]:
    second.update(flags)
    graph.build()
    assert "error" in graph.search(dict(query, review=True))
print("Developer itinerary and player permission checks passed")
