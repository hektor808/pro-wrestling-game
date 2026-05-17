extends RefCounted
class_name MomentumModel


static func gain(current: float, amount: float) -> float:
	return clampf(current + amount, 0.0, 100.0)


static func lose(current: float, amount: float) -> float:
	return clampf(current - maxf(amount, 0.0), 0.0, 100.0)


static func finisher_ready(current: float, threshold: float) -> bool:
	return current >= threshold
