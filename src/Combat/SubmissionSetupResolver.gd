extends RefCounted
class_name SubmissionSetupResolver


static func calculate(move_definition: Dictionary, attacker: WrestlerState, defender: WrestlerState) -> Dictionary:
	var combat: Dictionary = move_definition.get("combat", {})
	var base := float(combat.get("submissionSetupChance", 0.0)) * 100.0
	var max_damage := 0.0
	var damage_values := defender.body_damage.to_dictionary()
	for value in damage_values.values():
		max_damage = maxf(max_damage, float(value))
	var body_damage_bonus := max_damage * 0.06
	var submission_bonus := attacker.stat("submissions") * 0.035
	return {
		"score": snappedf(clampf(base + body_damage_bonus + submission_bonus, 0.0, 100.0), 0.001),
		"base": snappedf(base, 0.001),
		"bodyDamageBonus": snappedf(body_damage_bonus, 0.001),
		"submissionBonus": snappedf(submission_bonus, 0.001)
	}
