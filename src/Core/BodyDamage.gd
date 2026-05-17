extends RefCounted
class_name BodyDamage

var values: Dictionary = {
	"head": 0.0,
	"torso": 0.0,
	"leftArm": 0.0,
	"rightArm": 0.0,
	"leftLeg": 0.0,
	"rightLeg": 0.0
}


func apply(delta_by_part: Dictionary) -> void:
	for part: String in delta_by_part.keys():
		if not values.has(part):
			push_error("Unknown body damage part: %s" % part)
			continue
		values[part] = clampf(float(values[part]) + float(delta_by_part[part]), 0.0, 100.0)


func get_part(part: String) -> float:
	return float(values.get(part, 0.0))


func leg_average() -> float:
	return (get_part("leftLeg") + get_part("rightLeg")) * 0.5


func arm_average() -> float:
	return (get_part("leftArm") + get_part("rightArm")) * 0.5


func to_dictionary() -> Dictionary:
	return values.duplicate(true)
