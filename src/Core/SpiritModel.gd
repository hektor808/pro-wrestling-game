extends RefCounted
class_name SpiritModel


static func adjust(current: float, amount: float) -> float:
	return clampf(current + amount, 0.0, 100.0)


static func kickout_resilience(spirit: float, stamina: float, resilience_stat: float, head_damage: float, torso_damage: float) -> float:
	return clampf(spirit * 0.75 + stamina * 0.15 + resilience_stat * 0.25 - (head_damage + torso_damage) * 0.08, 0.0, 140.0)
