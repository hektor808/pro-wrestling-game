extends RefCounted
class_name ReversalResolver


static func can_attempt_reversal(defender: WrestlerState, move_definition: Dictionary) -> bool:
	if move_definition.is_empty():
		return false
	if defender.reversal_window_frames > 0:
		return true
	var windows: Array = move_definition.get("timing", {}).get("reversalWindows", [])
	return not windows.is_empty()


static func calculate_reversal_chance(defender: WrestlerState, move_definition: Dictionary, match_state: MatchState) -> Dictionary:
	if move_definition.is_empty():
		return { "chance": 0.0, "result": "no_window", "debug": { "reason": "missing_move" } }

	var combat: Dictionary = move_definition.get("combat", {})
	var difficulty := float(combat.get("reversalDifficulty", 35.0))
	var damage_penalty := (
		defender.body_damage.get_part("head")
		+ defender.body_damage.get_part("torso")
		+ defender.body_damage.get_part("leftArm")
		+ defender.body_damage.get_part("rightArm")
	) * 0.0008
	var stage_bonus := 0.0
	if match_state.match_stage == "late":
		stage_bonus = 0.035
	elif match_state.match_stage == "mid":
		stage_bonus = 0.015
	var chance := clampf(
		0.05
		+ defender.stat("reversals") * 0.003
		+ defender.stat("counterTiming") * 0.0022
		+ defender.stamina * 0.001
		+ defender.momentum * 0.0008
		+ stage_bonus
		- difficulty * 0.0032
		- damage_penalty,
		0.02,
		0.75
	)
	return {
		"chance": snappedf(chance, 0.001),
		"result": "window_available",
		"debug": {
			"difficulty": difficulty,
			"damagePenalty": snappedf(damage_penalty, 0.001),
			"stageBonus": snappedf(stage_bonus, 0.001),
			"reversals": defender.stat("reversals"),
			"counterTiming": defender.stat("counterTiming")
		}
	}


static func try_reversal(match_state: MatchState, defender: WrestlerState, move_definition: Dictionary) -> Dictionary:
	var chance_result := calculate_reversal_chance(defender, move_definition, match_state)
	if chance_result.get("result", "") == "no_window":
		return { "result": "no_window", "debug": chance_result.get("debug", {}) }
	var rng_roll := match_state.rng.next_float()
	var result := "success" if rng_roll <= float(chance_result.get("chance", 0.0)) else "failed"
	if result == "success":
		defender.current_state = CombatTypes.STATE_REVERSED
	var debug: Dictionary = chance_result.get("debug", {}).duplicate(true)
	debug["chance"] = chance_result.get("chance", 0.0)
	debug["rngRoll"] = snappedf(rng_roll, 0.00001)
	return {
		"result": result,
		"debug": debug
	}
