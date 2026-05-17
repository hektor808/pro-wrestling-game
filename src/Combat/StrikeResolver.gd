extends RefCounted
class_name StrikeResolver


static func resolve(match_state: MatchState, attacker: WrestlerState, defender: WrestlerState, move_definition: Dictionary) -> Dictionary:
	var move_data := move_definition if not move_definition.is_empty() else _default_strike_move()
	var combat: Dictionary = move_data.get("combat", {})
	var stamina_before := attacker.stamina
	var momentum_before := attacker.momentum
	var stamina_cost := float(combat.get("staminaCost", 5.0))
	var geometry := _action_geometry(attacker, defender, _strike_range(move_data))
	var debug_base := {
		"moveId": move_data.get("id", "default_strike"),
		"distance": geometry["distance"],
		"range": geometry["range"],
		"rangeCheck": geometry["rangeCheck"],
		"facingCheck": geometry["facingCheck"]
	}

	if not match_state.match_active:
		var inactive_debug := debug_base.duplicate(true)
		inactive_debug["hitChance"] = 0.0
		inactive_debug["rngRoll"] = null
		inactive_debug["rejected"] = true
		match_state.record_combat_event({
			"type": "strike_miss",
			"actorId": attacker.id,
			"targetId": defender.id,
			"moveId": move_data.get("id", ""),
			"result": "match_inactive",
			"stateBefore": attacker.current_state,
			"stateAfter": attacker.current_state,
			"message": "%s cannot strike after the match has ended" % attacker.definition.get("name", attacker.id),
			"debugPayload": inactive_debug
		})
		return { "result": "match_inactive", "debug": inactive_debug }

	if CombatTypes.is_action_locked(attacker.current_state) or attacker.stamina < maxf(2.0, stamina_cost * 0.35) or not bool(geometry["rangeCheck"]) or not bool(geometry["facingCheck"]) or defender.invulnerability_frames > 0:
		attacker.stamina = StaminaModel.spend(attacker.stamina, stamina_cost * 0.35)
		attacker.current_state = CombatTypes.STATE_STRIKING_RECOVERY
		var miss_debug := debug_base.duplicate(true)
		miss_debug["hitChance"] = 0.0
		miss_debug["rngRoll"] = null
		_log_strike(match_state, "strike_miss", attacker, defender, move_data, "miss", stamina_before, momentum_before, {}, miss_debug)
		return { "result": "miss", "debug": miss_debug }

	var hit_chance := clampf(
		0.48
		+ attacker.stat("strikingPower") * 0.0032
		+ attacker.momentum * 0.0012
		- defender.stat("balance") * 0.0012
		- defender.stat("toughness") * 0.0008
		- defender.stat("counterTiming") * 0.0008
		+ clampf(attacker.stamina / 100.0, 0.0, 1.0) * 0.08,
		0.12,
		0.92
	)
	var rng_roll := match_state.rng.next_float()
	var result := "miss"
	if rng_roll <= hit_chance * 0.72:
		result = "hit"
	elif rng_roll <= hit_chance:
		result = "glancing_hit"

	attacker.stamina = StaminaModel.spend(attacker.stamina, stamina_cost)
	attacker.current_state = CombatTypes.STATE_STRIKING_RECOVERY

	var debug := debug_base.duplicate(true)
	debug["hitChance"] = snappedf(hit_chance, 0.001)
	debug["rngRoll"] = snappedf(rng_roll, 0.00001)
	debug["staminaBefore"] = stamina_before
	debug["staminaAfter"] = attacker.stamina
	debug["momentumBefore"] = momentum_before

	if result == "miss":
		debug["momentumAfter"] = attacker.momentum
		_log_strike(match_state, "strike_miss", attacker, defender, move_data, result, stamina_before, momentum_before, {}, debug)
		return { "result": result, "debug": debug }

	var damage_scale := 0.45 if result == "glancing_hit" else 1.0
	var body_damage := DamageResolver.scaled_body_damage(combat.get("bodyPartDamage", { "head": 1.0 }), damage_scale)
	DamageResolver.apply_impact_damage(defender, float(combat.get("baseDamage", 2.0)) * damage_scale, body_damage)
	attacker.momentum = MomentumModel.gain(attacker.momentum, float(combat.get("momentumGain", 2.0)) * damage_scale)
	attacker.spirit = SpiritModel.adjust(attacker.spirit, float(combat.get("spiritEffect", 0.0)) * maxf(0.0, damage_scale))
	defender.current_state = CombatTypes.STATE_SELLING if result == "hit" else CombatTypes.STATE_STUNNED
	match_state.crowd_heat = clampf(match_state.crowd_heat + float(combat.get("crowdHeatGain", 0.0)) * damage_scale, 0.0, 100.0)
	debug["momentumAfter"] = attacker.momentum
	debug["damageApplied"] = body_damage
	_log_strike(match_state, "strike_hit", attacker, defender, move_data, result, stamina_before, momentum_before, body_damage, debug)
	if attacker.stamina <= 20.0:
		match_state.log_stamina_low(attacker)
	return { "result": result, "debug": debug }


static func _log_strike(match_state: MatchState, event_type: String, attacker: WrestlerState, defender: WrestlerState, move_definition: Dictionary, result: String, stamina_before: float, momentum_before: float, damage_delta: Dictionary, debug: Dictionary) -> void:
	match_state.record_combat_event({
		"type": event_type,
		"actorId": attacker.id,
		"targetId": defender.id,
		"moveId": move_definition.get("id", ""),
		"staminaBefore": stamina_before,
		"staminaAfter": attacker.stamina,
		"momentumBefore": momentum_before,
		"momentumAfter": attacker.momentum,
		"damageDelta": damage_delta,
		"result": result,
		"stateBefore": CombatTypes.STATE_STRIKING_ACTIVE,
		"stateAfter": attacker.current_state,
		"message": "%s %s %s" % [attacker.definition.get("name", attacker.id), "lands" if event_type == "strike_hit" else "misses", move_definition.get("displayName", "strike")],
		"debugPayload": debug
	})


static func _action_geometry(attacker: WrestlerState, defender: WrestlerState, action_range: float) -> Dictionary:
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


static func _strike_range(move_definition: Dictionary) -> float:
	if move_definition.get("category", "") == "strike_heavy":
		return 6.5
	if move_definition.get("requiredPosition", "") == "corner_front":
		return 10.0
	return 5.5


static func _default_strike_move() -> Dictionary:
	return {
		"id": "default_strike",
		"displayName": "Default Strike",
		"category": "strike_light",
		"combat": {
			"baseDamage": 2.0,
			"bodyPartDamage": { "head": 1.0 },
			"staminaCost": 5.0,
			"momentumGain": 2.0,
			"spiritEffect": 0.0,
			"crowdHeatGain": 1.0
		}
	}
