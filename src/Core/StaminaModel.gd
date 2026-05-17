extends RefCounted
class_name StaminaModel


static func spend(current: float, amount: float) -> float:
	return clampf(current - maxf(amount, 0.0), 0.0, 100.0)


static func recover(current: float, recovery_stat: float, multiplier: float = 1.0) -> float:
	var recovery := clampf(recovery_stat, 0.0, 100.0) / 900.0
	return clampf(current + recovery * multiplier, 0.0, 100.0)


static func low_stamina_ratio(current: float) -> float:
	return clampf((30.0 - current) / 30.0, 0.0, 1.0)
