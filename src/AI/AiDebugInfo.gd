extends RefCounted
class_name AiDebugInfo


static func build(decision: Dictionary, execution: Dictionary, blackboard: Dictionary) -> Dictionary:
	var chosen: Dictionary = decision.get("chosenAction", {})
	return {
		"chosenAction": chosen,
		"utility": chosen.get("utility", 0.0),
		"reason": decision.get("reason", ""),
		"topAlternatives": decision.get("topAlternatives", []),
		"matchStage": blackboard.get("matchStage", ""),
		"context": {
			"stamina": blackboard.get("selfStaminaPercent", 0.0),
			"momentum": blackboard.get("selfMomentum", 0.0),
			"distance": blackboard.get("distance", 0.0),
			"refereeState": blackboard.get("refereeState", "")
		},
		"execution": execution
	}
