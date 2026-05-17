extends RefCounted
class_name PinSetupResolver


static func calculate(move_definition: Dictionary, attacker: WrestlerState, defender: WrestlerState) -> Dictionary:
	var combat: Dictionary = move_definition.get("combat", {})
	var base := float(combat.get("pinSetupChance", 0.0)) * 100.0
	var grounded_bonus := 6.0 if defender.is_grounded else 0.0
	var pinning_bonus := attacker.stat("pinning") * 0.04
	return {
		"score": snappedf(clampf(base + grounded_bonus + pinning_bonus, 0.0, 100.0), 0.001),
		"base": snappedf(base, 0.001),
		"groundedBonus": grounded_bonus,
		"pinningBonus": snappedf(pinning_bonus, 0.001)
	}
