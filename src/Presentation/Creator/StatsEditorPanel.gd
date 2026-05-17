extends RefCounted
class_name StatsEditorPanel


func lines(preview: Dictionary, budget: Dictionary) -> Array[String]:
	var stats: Dictionary = preview.get("stats", {})
	return [
		"Stats",
		"STR %s  END %s  GRP %s  HIT %s  SUB %s  REC %s" % [stats.get("strength", 0), stats.get("endurance", 0), stats.get("grapplePower", 0), stats.get("strikingPower", 0), stats.get("submissions", 0), stats.get("recovery", 0)],
		"Budget %s / recommended %s-%s%s" % [budget.get("total", 0), budget.get("recommendedMin", 0), budget.get("recommendedMax", 0), "  WARNING" if bool(budget.get("overBudget", false)) else ""]
	]
