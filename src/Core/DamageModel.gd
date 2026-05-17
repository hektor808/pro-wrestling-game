extends RefCounted
class_name DamageModel


static func apply_move_damage(target: WrestlerState, move_definition: Dictionary) -> Dictionary:
	var combat: Dictionary = move_definition.get("combat", {})
	var damage_delta: Dictionary = combat.get("bodyPartDamage", {})
	var base_damage := float(combat.get("baseDamage", 0.0))
	target.health = clampf(target.health - base_damage, 0.0, 100.0)
	target.body_damage.apply(damage_delta)
	target.consciousness = clampf(target.consciousness - base_damage * 0.35 - target.body_damage.get_part("head") * 0.05, 0.0, 100.0)
	return {
		"baseDamage": base_damage,
		"bodyPartDamage": damage_delta.duplicate(true),
		"healthAfter": target.health,
		"consciousnessAfter": target.consciousness
	}
