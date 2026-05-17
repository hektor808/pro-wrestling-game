extends RefCounted
class_name AiPersonalityPanel


func lines(draft) -> Array[String]:
	var stats: Dictionary = draft.wrestler.get("stats", {})
	var ai: Dictionary = draft.wrestler.get("aiPersonality", {})
	return [
		"AI / Personality",
		"AGG %s  PAT %s  RISK %s  SHOW %s  DISC %s" % [stats.get("aggression", 0), stats.get("patience", 0), stats.get("riskTaking", 0), stats.get("showmanship", 0), stats.get("discipline", 0)],
		"Bias %s  Pace %s  Finish urgency %s" % [ai.get("strategyBias", ""), draft.wrestler.get("preferredPace", ""), ai.get("finishUrgency", 0)]
	]
