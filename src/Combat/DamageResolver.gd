extends RefCounted
class_name DamageResolver


static func apply_impact_damage(target: WrestlerState, base_damage: float, body_part_damage: Dictionary) -> Dictionary:
	target.health = clampf(target.health - base_damage, 0.0, 100.0)
	target.body_damage.apply(body_part_damage)
	target.consciousness = clampf(target.consciousness - base_damage * 0.35 - float(body_part_damage.get("head", 0.0)) * 0.05, 0.0, 100.0)
	return {
		"baseDamage": base_damage,
		"bodyPartDamage": body_part_damage.duplicate(true),
		"healthAfter": target.health,
		"consciousnessAfter": target.consciousness
	}


static func scaled_body_damage(body_part_damage: Dictionary, scale: float) -> Dictionary:
	var scaled: Dictionary = {}
	for part: String in body_part_damage.keys():
		scaled[part] = snappedf(float(body_part_damage[part]) * scale, 0.001)
	return scaled
