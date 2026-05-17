extends RefCounted
class_name GrappleResolver

const TIMING_WEIGHT: float = 55.0
const GRAPPLE_POWER_WEIGHT: float = 0.34
const CHAIN_WEIGHT: float = 0.22
const COUNTER_WEIGHT: float = 0.3
const REVERSAL_WEIGHT: float = 0.24
const BALANCE_WEIGHT: float = 0.18
const MOMENTUM_WEIGHT: float = 0.1
const STAMINA_WEIGHT: float = 18.0
const STYLE_AFFINITY_BONUS: float = 4.0
const WEIGHT_CLASS_STEP: float = 1.2
const RANDOM_NOISE: float = 3.0


static func resolve_contest(match_state: MatchState, attacker: WrestlerState, defender: WrestlerState, attacker_timing_quality: float, defender_timing_quality: float, move_definition: Dictionary = {}) -> Dictionary:
	var geometry := _action_geometry(match_state, attacker, defender, 7.5)
	if not match_state.match_active:
		var inactive_debug := geometry.duplicate(true)
		inactive_debug["rejected"] = true
		match_state.record_combat_event({
			"type": "grapple_break",
			"actorId": attacker.id,
			"targetId": defender.id,
			"result": "match_inactive",
			"stateBefore": attacker.current_state,
			"stateAfter": attacker.current_state,
			"message": "%s cannot grapple after the match has ended" % attacker.definition.get("name", attacker.id),
			"debugPayload": inactive_debug
		})
		return { "resultType": "match_inactive", "debug": inactive_debug }
	match_state.record_combat_event({
		"type": "grapple_start",
		"actorId": attacker.id,
		"targetId": defender.id,
		"stateBefore": attacker.current_state,
		"stateAfter": CombatTypes.STATE_GRAPPLE_CONTEST,
		"message": "%s initiates a lockup" % attacker.definition.get("name", attacker.id),
		"debugPayload": geometry
	})

	attacker.current_state = CombatTypes.STATE_GRAPPLE_CONTEST
	defender.current_state = CombatTypes.STATE_GRAPPLE_CONTEST

	var attacker_random := match_state.rng.range_float(-RANDOM_NOISE, RANDOM_NOISE)
	var defender_random := match_state.rng.range_float(-RANDOM_NOISE, RANDOM_NOISE)
	var attacker_stamina_modifier := clampf(attacker.stamina / 100.0, 0.0, 1.0) * STAMINA_WEIGHT
	var defender_stamina_modifier := clampf(defender.stamina / 100.0, 0.0, 1.0) * STAMINA_WEIGHT
	var attacker_momentum_modifier := attacker.momentum * MOMENTUM_WEIGHT
	var defender_momentum_modifier := defender.momentum * MOMENTUM_WEIGHT
	var style_affinity_bonus := _style_affinity(attacker, move_definition)
	var weight_modifier := _weight_class_modifier(str(attacker.definition.get("weightClass", "middle")), str(defender.definition.get("weightClass", "middle")))
	var attacker_timing_score := clampf(attacker_timing_quality, 0.0, 1.0) * TIMING_WEIGHT
	var defender_timing_score := clampf(defender_timing_quality, 0.0, 1.0) * TIMING_WEIGHT
	var attacker_score := snappedf(
		attacker_timing_score
		+ attacker.stat("grapplePower") * GRAPPLE_POWER_WEIGHT
		+ attacker.stat("chainWrestling") * CHAIN_WEIGHT
		+ attacker_momentum_modifier
		+ attacker_stamina_modifier
		+ style_affinity_bonus
		+ weight_modifier
		+ attacker_random,
		0.001
	)
	var defender_score := snappedf(
		defender_timing_score
		+ defender.stat("counterTiming") * COUNTER_WEIGHT
		+ defender.stat("reversals") * REVERSAL_WEIGHT
		+ defender.stat("balance") * BALANCE_WEIGHT
		+ defender_momentum_modifier
		+ defender_stamina_modifier
		+ defender_random,
		0.001
	)
	var margin := snappedf(attacker_score - defender_score, 0.001)
	var result_type := CombatTypes.GRAPPLE_STALEMATE
	var event_type := "grapple_stalemate"
	if margin >= 12.0:
		result_type = CombatTypes.GRAPPLE_ATTACKER_CLEAR
		event_type = "grapple_win"
	elif margin >= 3.0:
		result_type = CombatTypes.GRAPPLE_ATTACKER_NARROW
		event_type = "grapple_win"
	elif margin <= -10.0:
		result_type = CombatTypes.GRAPPLE_DEFENDER_REVERSAL
		event_type = "grapple_reversal"
	elif absf(margin) <= 2.0:
		result_type = CombatTypes.GRAPPLE_NEUTRAL_BREAK
		event_type = "grapple_break"

	if event_type == "grapple_win":
		attacker.current_state = CombatTypes.STATE_GRAPPLE_ADVANTAGE
		defender.current_state = CombatTypes.STATE_MOVE_SELECTION_WINDOW
	elif event_type == "grapple_reversal":
		attacker.current_state = CombatTypes.STATE_REVERSED
		defender.current_state = CombatTypes.STATE_GRAPPLE_ADVANTAGE
	else:
		attacker.current_state = CombatTypes.STATE_NEUTRAL
		defender.current_state = CombatTypes.STATE_NEUTRAL

	var debug := {
		"rangeCheck": geometry.get("rangeCheck", false),
		"facingCheck": geometry.get("facingCheck", false),
		"attackerTimingScore": snappedf(attacker_timing_score, 0.001),
		"defenderTimingScore": snappedf(defender_timing_score, 0.001),
		"attackerStaminaModifier": snappedf(attacker_stamina_modifier, 0.001),
		"defenderStaminaModifier": snappedf(defender_stamina_modifier, 0.001),
		"attackerMomentumModifier": snappedf(attacker_momentum_modifier, 0.001),
		"defenderMomentumModifier": snappedf(defender_momentum_modifier, 0.001),
		"styleAffinityBonus": snappedf(style_affinity_bonus, 0.001),
		"weightClassModifier": snappedf(weight_modifier, 0.001),
		"attackerRandom": snappedf(attacker_random, 0.001),
		"defenderRandom": snappedf(defender_random, 0.001),
		"attackerScore": attacker_score,
		"defenderScore": defender_score,
		"margin": margin
	}
	match_state.record_combat_event({
		"type": event_type,
		"actorId": attacker.id,
		"targetId": defender.id,
		"result": result_type,
		"stateBefore": CombatTypes.STATE_GRAPPLE_CONTEST,
		"stateAfter": attacker.current_state,
		"message": "%s grapple result: %s" % [attacker.definition.get("name", attacker.id), result_type],
		"debugPayload": debug
	})

	return { "resultType": result_type, "debug": debug }


static func _action_geometry(_match_state: MatchState, attacker: WrestlerState, defender: WrestlerState, action_range: float) -> Dictionary:
	var distance := attacker.position.distance_to(defender.position)
	return {
		"distance": snappedf(distance, 0.001),
		"range": action_range,
		"rangeCheck": distance <= action_range,
		"facingCheck": _is_facing(attacker, defender)
	}


static func _is_facing(attacker: WrestlerState, defender: WrestlerState) -> bool:
	if attacker.facing >= 0:
		return defender.position.x >= attacker.position.x - 0.2
	return defender.position.x <= attacker.position.x + 0.2


static func _style_affinity(attacker: WrestlerState, move_definition: Dictionary) -> float:
	var affinities: Array = move_definition.get("styleAffinity", [])
	return STYLE_AFFINITY_BONUS if affinities.has(attacker.definition.get("style", "")) else 0.0


static func _weight_class_modifier(attacker_class: String, defender_class: String) -> float:
	return float(_weight_rank(attacker_class) - _weight_rank(defender_class)) * WEIGHT_CLASS_STEP


static func _weight_rank(weight_class: String) -> int:
	match weight_class:
		"light":
			return 1
		"middle":
			return 2
		"heavy":
			return 3
		"super_heavy":
			return 4
	return 2
