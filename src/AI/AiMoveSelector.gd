extends RefCounted
class_name AiMoveSelector


static func select_move_for_action(match_state, blackboard: Dictionary, action_id: String) -> Dictionary:
	var attacker = match_state.find_wrestler(str(blackboard.get("selfId", "")))
	var defender = match_state.find_wrestler(str(blackboard.get("opponentId", "")))
	if attacker == null or defender == null:
		return { "selectedMoveId": "", "score": 0.0, "reason": "Missing wrestler.", "topCandidates": [], "rejected": [] }

	var ids: Array = _move_ids_for_action(attacker.definition, action_id)
	var candidates: Array[Dictionary] = []
	var rejected: Array[Dictionary] = []
	for move_id: String in ids:
		var move: Dictionary = match_state.find_move(move_id)
		if move.is_empty():
			rejected.append({ "moveId": move_id, "reason": "unknown move id" })
			continue
		var requirement: Dictionary = _check_planned_requirement(match_state, attacker, defender, move_id, action_id)
		if not bool(requirement.get("allowed", false)):
			rejected.append({ "moveId": move_id, "reason": ",".join(requirement.get("failedRequirements", [])) })
			continue
		candidates.append(_score_candidate(match_state, blackboard, attacker, defender, move, action_id))

	candidates.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.get("score", 0.0)) > float(b.get("score", 0.0)))
	var selected: Dictionary = candidates[0] if not candidates.is_empty() else {}
	return {
		"selectedMoveId": str(selected.get("moveId", "")),
		"score": float(selected.get("score", 0.0)),
		"reason": str(selected.get("reason", "No valid move candidate.")),
		"topCandidates": candidates.slice(0, mini(5, candidates.size())),
		"rejected": rejected
	}


static func _score_candidate(match_state, blackboard: Dictionary, attacker, defender, move: Dictionary, action_id: String) -> Dictionary:
	var combat: Dictionary = move.get("combat", {})
	var ai: Dictionary = move.get("ai", {})
	var score: float = float(ai.get("aiUtilityBase", 35.0))
	var target_damage: float = _targeted_damage(defender, move)
	score += float(combat.get("baseDamage", 0.0)) * 1.8
	score += float(combat.get("momentumGain", 0.0)) * 0.9
	score += float(combat.get("pinSetupChance", 0.0)) * 42.0
	score += float(combat.get("submissionSetupChance", 0.0)) * 45.0
	score += target_damage * (0.22 if str(move.get("category", "")) == "submission" or action_id.contains("submission") else 0.08)
	var style_affinity: Array = move.get("styleAffinity", [])
	var preferred: Array = ai.get("aiPreferredByStyles", [])
	if style_affinity.has(attacker.definition.get("style", "")):
		score += 12.0
	if preferred.has(attacker.definition.get("style", "")):
		score += 10.0
	var stage: String = str(blackboard.get("matchStage", "early"))
	if stage == "opening" and str(move.get("category", "")).contains("weak"):
		score += 10.0
	if stage == "mid" and str(move.get("category", "")).contains("medium"):
		score += 10.0
	if ["late", "finish_window"].has(stage) and (str(move.get("category", "")).contains("strong") or str(move.get("category", "")) == "finisher"):
		score += 14.0
	score -= float(combat.get("staminaCost", 0.0)) * (1.2 if attacker.stamina < 35.0 else 0.28)
	score -= float(ai.get("aiRiskLevel", 0.0)) * (1.0 - attacker.stamina / 100.0) * 0.7
	if match_state.ai_memory.get(attacker.id, {}).get("lastMoveId", "") == move.get("id", ""):
		score -= 18.0
	return {
		"moveId": str(move.get("id", "")),
		"score": snappedf(score, 0.001),
		"reason": "%s scored from damage %.1f, stamina cost %.1f, target damage %.1f" % [move.get("displayName", move.get("id", "")), float(combat.get("baseDamage", 0.0)), float(combat.get("staminaCost", 0.0)), target_damage]
	}


static func _check_planned_requirement(match_state, attacker, defender, move_id: String, action_id: String) -> Dictionary:
	var old_attacker_state: String = attacker.current_state
	var old_defender_state: String = defender.current_state
	if ["weak_grapple_move", "medium_grapple_move", "strong_grapple_move", "signature_move", "finisher_move", "submission_move"].has(action_id):
		attacker.current_state = CombatTypes.STATE_GRAPPLE_ADVANTAGE
		if not defender.is_grounded:
			defender.current_state = CombatTypes.STATE_GRAPPLE_CONTEST
	if action_id == "submission_move" or action_id == "attempt_submission":
		attacker.current_state = CombatTypes.STATE_GRAPPLE_ADVANTAGE
		if defender.is_grounded:
			defender.current_state = CombatTypes.STATE_GROUNDED
	var requirement: Dictionary = MoveRequirementChecker.check(match_state, attacker, defender, move_id, false)
	attacker.current_state = old_attacker_state
	defender.current_state = old_defender_state
	return requirement


static func _move_ids_for_action(definition: Dictionary, action_id: String) -> Array:
	var moveset: Dictionary = definition.get("moveset", {})
	match action_id:
		"light_strike", "heavy_strike":
			return _string_array(moveset.get("strikes", []))
		"weak_grapple_move":
			return _string_array(moveset.get("weak", []))
		"medium_grapple_move":
			return _string_array(moveset.get("medium", []))
		"strong_grapple_move":
			return _string_array(moveset.get("strong", []))
		"submission_move", "attempt_submission":
			return _string_array(moveset.get("submissions", []))
		"signature_move":
			return [str(definition.get("signature", ""))] if definition.has("signature") else []
		"finisher_move":
			return [str(definition.get("finisher", ""))] if definition.has("finisher") else []
	return []


static func _string_array(values: Array) -> Array:
	var result: Array = []
	for value in values:
		result.append(str(value))
	return result


static func _targeted_damage(defender, move: Dictionary) -> float:
	var tags: Array = move.get("tags", [])
	var body_damage: Dictionary = move.get("combat", {}).get("bodyPartDamage", {})
	if tags.has("leg") or body_damage.has("leftLeg") or body_damage.has("rightLeg"):
		return defender.body_damage.leg_average()
	if tags.has("arm") or body_damage.has("leftArm") or body_damage.has("rightArm"):
		return defender.body_damage.arm_average()
	if tags.has("head") or body_damage.has("head"):
		return defender.body_damage.get_part("head")
	return defender.body_damage.get_part("torso")
