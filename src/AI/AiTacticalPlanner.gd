extends RefCounted
class_name AiTacticalPlanner

const AiBlackboardScript := preload("res://src/AI/AiBlackboard.gd")
const AiUtilityEvaluatorScript := preload("res://src/AI/AiUtilityEvaluator.gd")


static func plan(match_state, self_id: String, opponent_id: String) -> Dictionary:
	var blackboard: Dictionary = AiBlackboardScript.build(match_state, self_id, opponent_id)
	if blackboard.is_empty():
		return {
			"chosenAction": { "id": "no_op", "utility": 0.0 },
			"actions": [],
			"topAlternatives": [],
			"reason": "Missing AI blackboard context.",
			"context": {}
		}
	return AiUtilityEvaluatorScript.evaluate(match_state, blackboard)
