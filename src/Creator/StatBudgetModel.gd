extends RefCounted
class_name StatBudgetModel

const STAT_FIELDS: Array[String] = [
	"strength", "agility", "endurance", "toughness", "recovery", "strikingPower", "grapplePower", "throwPower", "speed", "balance", "flexibility",
	"chainWrestling", "submissions", "reversals", "pinning", "ropeAwareness", "ringAwareness", "counterTiming", "limbTargeting", "matWrestling", "aerialSkill",
	"aggression", "patience", "showmanship", "resilience", "riskTaking", "dirtyTactics", "crowdPlay", "comebackFactor", "focus", "discipline"
]


func default_stats(value: int = 55) -> Dictionary:
	var stats: Dictionary = {}
	for stat: String in STAT_FIELDS:
		stats[stat] = value
	return stats


func budget_for(wrestler: Dictionary, recommended_min: int = 1450, recommended_max: int = 2250) -> Dictionary:
	var stats: Dictionary = wrestler.get("stats", {})
	var total: int = 0
	for stat: String in STAT_FIELDS:
		total += int(stats.get(stat, 0))
	return {
		"total": total,
		"recommendedMin": recommended_min,
		"recommendedMax": recommended_max,
		"overBudget": total > recommended_max,
		"underBudget": total < recommended_min
	}


func set_stat(draft, stat: String, value: int) -> void:
	if not draft.wrestler.has("stats"):
		draft.wrestler["stats"] = default_stats()
	var stats: Dictionary = draft.wrestler.get("stats", {})
	stats[stat] = value
	draft.wrestler["stats"] = stats
	draft.mark_dirty()
