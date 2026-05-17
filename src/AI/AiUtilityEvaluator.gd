extends RefCounted
class_name AiUtilityEvaluator

const AiActionLibraryScript := preload("res://src/AI/AiActionLibrary.gd")
const AiMoveSelectorScript := preload("res://src/AI/AiMoveSelector.gd")
const AiPersonalityModelScript := preload("res://src/AI/AiPersonalityModel.gd")

const CLOSE_RANGE: float = 6.5
const GRAPPLE_RANGE: float = 7.5


static func evaluate(match_state, blackboard: Dictionary) -> Dictionary:
	if not match_state.match_active or match_state.match_status == "ended" or match_state.match_status == "draw":
		return {
			"chosenAction": { "id": "no_op", "utility": 1000.0, "category": "system" },
			"actions": [{ "id": "no_op", "utility": 1000.0, "category": "system", "reason": "No action because match is ended." }],
			"topAlternatives": [],
			"reason": "No action because match is ended.",
			"context": blackboard
		}

	var self_wrestler = match_state.find_wrestler(str(blackboard.get("selfId", "")))
	var actions: Array[Dictionary] = []
	for action: Dictionary in AiActionLibraryScript.all_actions():
		var scored_action: Dictionary = _score_action(match_state, blackboard, self_wrestler, action)
		if blackboard.get("lastAction", "") == scored_action.get("id", ""):
			scored_action["utility"] = float(scored_action.get("utility", 0.0)) - float(blackboard.get("repeatedActionPenalty", 0.0))
		scored_action["utility"] = snappedf(clampf(float(scored_action.get("utility", 0.0)) + _deterministic_jitter(match_state, str(blackboard.get("selfId", "")), str(scored_action.get("id", ""))), -999.0, 150.0), 0.001)
		actions.append(scored_action)
	actions.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.get("utility", 0.0)) > float(b.get("utility", 0.0)))
	var chosen: Dictionary = actions[0] if not actions.is_empty() else { "id": "no_op", "utility": 0.0, "reason": "No valid AI actions available." }
	return {
		"chosenAction": chosen,
		"actions": actions,
		"topAlternatives": actions.slice(1, mini(6, actions.size())),
		"reason": chosen.get("reason", ""),
		"context": blackboard
	}


static func _score_action(match_state, blackboard: Dictionary, self_wrestler, action: Dictionary) -> Dictionary:
	if self_wrestler.is_action_locked() and not ["no_op", "recover_stamina", "guard"].has(action.get("id", "")):
		return _scored(action, -50.0, "Action locked by current combat state.")
	var action_id: String = str(action.get("id", ""))
	var style: String = str(self_wrestler.definition.get("style", "allRounder"))
	var stats: Dictionary = self_wrestler.definition.get("stats", {})
	var personality: Dictionary = self_wrestler.definition.get("aiPersonality", {})
	var distance: float = float(blackboard.get("distance", 0.0))
	var close: bool = distance <= CLOSE_RANGE
	var grapple_close: bool = distance <= GRAPPLE_RANGE
	var low_stamina: bool = self_wrestler.stamina <= 24.0
	var stage: String = str(blackboard.get("matchStage", "early"))
	var utility: float = float(action.get("baseUtility", 0.0))
	var reasons: Array[String] = []
	utility += AiPersonalityModelScript.style_modifier(action_id, style)
	utility += (float(stats.get("aggression", 50.0)) - 50.0) * (0.08 if action.get("category", "") == "combat" else -0.02)
	utility += (float(personality.get("riskTolerance", 50.0)) - 50.0) * (0.08 if float(action.get("risk", 0.0)) >= 24.0 else 0.015)
	utility -= float(action.get("risk", 0.0)) * (1.0 - float(blackboard.get("selfStaminaPercent", 1.0))) * 0.85

	if action_id == "approach":
		utility += distance * 1.25 if distance > GRAPPLE_RANGE else -18.0
		reasons.append("opponent is outside useful combat range")
	elif action_id == "back_away" or action_id == "recover_space":
		utility += (100.0 - self_wrestler.stamina) * 0.55 + float(blackboard.get("selfPinDanger", 0.0)) * 0.12
		utility += 10.0 if distance < 10.0 else -8.0
		reasons.append("stamina and danger make space valuable")
	elif action_id == "reposition_center":
		utility += 18.0 if float(blackboard.get("nearestRopeDistance", 0.0)) < 10.0 else -5.0
		reasons.append("center ring improves control")
	elif action_id == "light_strike" or action_id == "heavy_strike":
		utility += 22.0 if close else -24.0
		utility += self_wrestler.stat("strikingPower") * (0.15 if action_id == "heavy_strike" else 0.12)
		utility += self_wrestler.momentum * 0.06
		if low_stamina and action_id == "heavy_strike":
			utility -= 24.0
		var strike_pick: Dictionary = AiMoveSelectorScript.select_move_for_action(match_state, blackboard, action_id)
		utility += float(strike_pick.get("score", 0.0)) * 0.12
		return _scored(action, utility, "close range and striking profile support a strike; move: %s" % strike_pick.get("reason", ""), strike_pick)
	elif action_id == "initiate_grapple":
		utility += 24.0 if grapple_close else -70.0
		utility += self_wrestler.stat("grapplePower") * 0.12 + self_wrestler.stat("chainWrestling") * 0.08
		if ["technician", "powerhouse", "shooter", "allRounder"].has(style):
			utility += 10.0
		reasons.append("distance and grappling stats favor a lockup")
	elif ["weak_grapple_move", "medium_grapple_move", "strong_grapple_move", "signature_move", "finisher_move", "submission_move"].has(action_id):
		utility += 18.0 if grapple_close or str(blackboard.get("opponentState", "")) == "grounded" else -80.0
		utility += _stage_modifier_for_move(action_id, stage)
		utility += self_wrestler.momentum * (0.3 if action_id == "finisher_move" else 0.12)
		utility -= _stamina_penalty(self_wrestler.stamina, action_id)
		var move_pick: Dictionary = AiMoveSelectorScript.select_move_for_action(match_state, blackboard, action_id)
		utility += float(move_pick.get("score", 0.0)) * 0.18
		return _scored(action, utility, "%s stage and move candidate %s shape utility; move: %s" % [stage, move_pick.get("selectedMoveId", ""), move_pick.get("reason", "")], move_pick)
	elif action_id == "attempt_pin":
		var opponent = match_state.find_wrestler(str(blackboard.get("opponentId", "")))
		utility += 34.0 if opponent != null and opponent.is_grounded else -30.0
		utility += float(blackboard.get("opponentPinVulnerability", 0.0)) * 0.45
		utility += 18.0 if stage == "finish_window" else 0.0
		utility += 10.0 if match_state.last_near_fall_count >= 2 else 0.0
		reasons.append("grounded opponent and pin vulnerability invite a cover")
	elif action_id == "attempt_submission":
		var sub_pick: Dictionary = AiMoveSelectorScript.select_move_for_action(match_state, blackboard, "submission_move")
		var sub_opponent = match_state.find_wrestler(str(blackboard.get("opponentId", "")))
		utility += 25.0 if sub_opponent != null and sub_opponent.is_grounded else -20.0
		utility += float(blackboard.get("opponentSubmissionVulnerability", 0.0)) * 0.38
		utility += self_wrestler.stat("submissions") * 0.12
		utility += float(sub_pick.get("score", 0.0)) * 0.16
		utility -= 12.0 if low_stamina else 0.0
		return _scored(action, utility, "submission setup and target damage make a hold useful; move: %s" % sub_pick.get("reason", ""), sub_pick)
	elif action_id == "taunt":
		utility += self_wrestler.stat("showmanship") * 0.16 if distance > 14.0 else -18.0
		utility += 8.0 if self_wrestler.momentum < 45.0 else -5.0
		utility -= 20.0 if low_stamina else 0.0
		reasons.append("taunt is useful only when spacing is safe")
	elif action_id == "recover_stamina" or action_id == "guard":
		utility += (100.0 - self_wrestler.stamina) * 0.42
		utility += float(blackboard.get("selfPinDanger", 0.0)) * 0.1
		reasons.append("defensive pacing protects stamina")
	return _scored(action, utility, ", ".join(reasons) if not reasons.is_empty() else "baseline utility from context")


static func _scored(action: Dictionary, utility: float, reason: String, move_pick: Dictionary = {}) -> Dictionary:
	return {
		"id": action.get("id", ""),
		"category": action.get("category", ""),
		"utility": snappedf(utility, 0.001),
		"risk": action.get("risk", 0.0),
		"staminaBudget": action.get("staminaBudget", 0.0),
		"selectedMoveId": move_pick.get("selectedMoveId", ""),
		"reason": reason
	}


static func _stage_modifier_for_move(action_id: String, stage: String) -> float:
	if action_id == "weak_grapple_move":
		return 16.0 if ["opening", "early"].has(stage) else 2.0
	if action_id == "medium_grapple_move":
		return 15.0 if ["mid", "late"].has(stage) else -3.0
	if action_id == "strong_grapple_move":
		return 20.0 if ["mid", "late", "finish_window"].has(stage) else -18.0
	if action_id == "signature_move":
		return 22.0 if ["late", "finish_window"].has(stage) else -15.0
	if action_id == "finisher_move":
		return 45.0 if stage == "finish_window" else (18.0 if stage == "late" else -30.0)
	if action_id == "submission_move":
		return 15.0 if ["mid", "late", "finish_window"].has(stage) else -5.0
	return 0.0


static func _stamina_penalty(stamina: float, action_id: String) -> float:
	var severity: float = 0.2
	if action_id == "finisher_move":
		severity = 1.25
	elif action_id == "strong_grapple_move":
		severity = 1.05
	elif action_id == "medium_grapple_move":
		severity = 0.45
	return (35.0 - stamina) * severity if stamina < 35.0 else 0.0


static func _deterministic_jitter(match_state, self_id: String, action_id: String) -> float:
	var text: String = "%s:%s:%s:%s" % [match_state.seed, match_state.clock.frame, self_id, action_id]
	var hash_value: int = 2166136261
	for index in range(text.length()):
		hash_value = int(hash_value ^ text.unicode_at(index))
		hash_value = int(hash_value * 16777619) & 0xffffffff
	return ((float(hash_value) / 4294967295.0) - 0.5) * 1.5
