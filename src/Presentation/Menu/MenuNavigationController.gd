extends RefCounted
class_name MenuNavigationController

var cursor_index: int = 0
var fields: Array = []


func configure(field_ids: Array, initial_index: int = 0) -> void:
	fields = field_ids.duplicate()
	cursor_index = clampi(initial_index, 0, maxi(0, fields.size() - 1))


func apply(menu_command: Dictionary) -> Dictionary:
	if fields.is_empty():
		return { "field": "", "changed": false, "confirm": false, "cancel": false, "horizontal": 0 }
	var navigate: Vector2 = menu_command.get("navigate", Vector2.ZERO)
	var changed: bool = false
	if navigate.y > 0.25:
		cursor_index = mini(fields.size() - 1, cursor_index + 1)
		changed = true
	elif navigate.y < -0.25:
		cursor_index = maxi(0, cursor_index - 1)
		changed = true
	var horizontal: int = 0
	if navigate.x > 0.25:
		horizontal = 1
	elif navigate.x < -0.25:
		horizontal = -1
	return {
		"field": fields[cursor_index],
		"changed": changed,
		"confirm": bool(menu_command.get("confirm", false)),
		"cancel": bool(menu_command.get("cancel", false)),
		"horizontal": horizontal
	}
