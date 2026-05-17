extends RefCounted
class_name MoveRequirementChecker


static func check(match_state: MatchState, attacker: WrestlerState, defender: WrestlerState, move_id: String, debug_override: bool = false) -> Dictionary:
	var move_definition := match_state.find_move(move_id)
	var failed: Array[String] = []
	var context := {
		"moveId": move_id,
		"attackerState": attacker.current_state,
		"defenderState": defender.current_state,
		"ringZone": match_state.ring.zone_for(attacker.position),
		"positionContext": _position_context_for(match_state, attacker, defender),
		"matchStage": match_state.match_stage,
		"attackerWeightClass": attacker.definition.get("weightClass", ""),
		"attackerMoves": _all_move_ids_for(attacker.definition)
	}

	if move_definition.is_empty():
		failed.append("move_exists")
		return _result(false, "Unknown move id", failed, context)

	context["category"] = move_definition.get("category", "")
	context["requiredPosition"] = move_definition.get("requiredPosition", "")

	if not debug_override and not _all_move_ids_for(attacker.definition).has(move_id):
		failed.append("moveset_contains_move")
	if not _state_allows_move(attacker, move_definition):
		failed.append("attacker_state")
	if not _defender_allows_move(defender, move_definition):
		failed.append("defender_state")
	if not _position_matches(str(move_definition.get("requiredPosition", "")), str(context["positionContext"])):
		failed.append("required_position")

	var requirements: Dictionary = move_definition.get("requirements", {})
	if attacker.stamina < float(requirements.get("minStamina", 0.0)):
		failed.append("min_stamina")
	if attacker.momentum < float(requirements.get("minMomentum", 0.0)):
		failed.append("min_momentum")
	if defender.health < float(requirements.get("minHealthTarget", 0.0)):
		failed.append("min_health_target")

	var allowed_zones: Array = requirements.get("allowedRingZones", [])
	if not allowed_zones.is_empty() and not allowed_zones.has(context["ringZone"]):
		failed.append("ring_zone")
	var allowed_stages: Array = requirements.get("allowedMatchStage", [])
	if not allowed_stages.is_empty() and not allowed_stages.has(match_state.match_stage):
		failed.append("match_stage")
	var compatible_weights: Array = move_definition.get("weightClassCompatibility", [])
	if not compatible_weights.is_empty() and not compatible_weights.has(attacker.definition.get("weightClass", "")):
		failed.append("weight_class")

	var required_skill_tags: Array = requirements.get("requiredSkillTags", [])
	var attacker_skill_tags: Array = attacker.definition.get("skillTags", [])
	if not required_skill_tags.is_empty() and not attacker_skill_tags.is_empty():
		for tag: String in required_skill_tags:
			if not attacker_skill_tags.has(tag):
				failed.append("skill_tag:%s" % tag)

	var allowed := failed.is_empty()
	return _result(allowed, "allowed" if allowed else "Failed requirements: %s" % ", ".join(failed), failed, context)


static func _result(allowed: bool, reason: String, failed: Array[String], context: Dictionary) -> Dictionary:
	return {
		"allowed": allowed,
		"reason": reason,
		"failed_requirements": failed.duplicate(),
		"failedRequirements": failed.duplicate(),
		"computed_context": context.duplicate(true),
		"computedContext": context.duplicate(true)
	}


static func _state_allows_move(attacker: WrestlerState, move_definition: Dictionary) -> bool:
	var category := str(move_definition.get("category", ""))
	if category.begins_with("strike"):
		return not CombatTypes.is_action_locked(attacker.current_state) or attacker.current_state == "approach"
	if category == "submission":
		return [CombatTypes.STATE_SUBMITTING, CombatTypes.STATE_GRAPPLE_ADVANTAGE, CombatTypes.STATE_MOVE_SELECTION_WINDOW].has(attacker.current_state)
	if category == "finisher":
		return ["finisher_ready", CombatTypes.STATE_GRAPPLE_ADVANTAGE, CombatTypes.STATE_MOVE_SELECTION_WINDOW].has(attacker.current_state)
	return [CombatTypes.STATE_GRAPPLE_ADVANTAGE, CombatTypes.STATE_MOVE_SELECTION_WINDOW, CombatTypes.STATE_NEUTRAL].has(attacker.current_state)


static func _defender_allows_move(defender: WrestlerState, move_definition: Dictionary) -> bool:
	var required_position := str(move_definition.get("requiredPosition", ""))
	if required_position.begins_with("ground"):
		return defender.is_grounded or [CombatTypes.STATE_GROUNDED, CombatTypes.STATE_SELLING, CombatTypes.STATE_GRAPPLE_CONTEST].has(defender.current_state)
	return not [CombatTypes.STATE_SUBMITTED, CombatTypes.STATE_PINNED].has(defender.current_state)


static func _position_context_for(match_state: MatchState, attacker: WrestlerState, defender: WrestlerState) -> String:
	var zone := match_state.ring.zone_for(attacker.position)
	if attacker.is_grounded or defender.is_grounded or defender.current_state == CombatTypes.STATE_GROUNDED:
		return "ground_front"
	if zone.begins_with("corner_"):
		return "corner_front"
	return "standing_front"


static func _position_matches(required_position: String, computed_position: String) -> bool:
	if required_position.is_empty():
		return true
	if required_position == computed_position:
		return true
	if required_position == "standing_front" and computed_position == "corner_front":
		return true
	return false


static func _all_move_ids_for(definition: Dictionary) -> Array[String]:
	var ids: Array[String] = []
	var moveset: Dictionary = definition.get("moveset", {})
	for group in moveset.values():
		if typeof(group) == TYPE_ARRAY:
			for move_id in group:
				ids.append(str(move_id))
	if definition.has("signature"):
		ids.append(str(definition["signature"]))
	if definition.has("finisher"):
		ids.append(str(definition["finisher"]))
	return ids
