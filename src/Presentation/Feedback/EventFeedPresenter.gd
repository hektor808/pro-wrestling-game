extends CanvasLayer
class_name EventFeedPresenter

var label: Label = null
var compact: bool = true


func _ready() -> void:
	var panel: ColorRect = ColorRect.new()
	panel.color = Color(0.06, 0.08, 0.1, 0.48)
	panel.position = Vector2(18.0, 612.0)
	panel.size = Vector2(520.0, 96.0)
	add_child(panel)
	label = Label.new()
	label.position = Vector2(28.0, 620.0)
	label.size = Vector2(500.0, 84.0)
	label.add_theme_color_override("font_color", Color("#edf3f6"))
	label.add_theme_font_size_override("font_size", 14)
	add_child(label)


func update_from(match_state) -> void:
	if label == null or match_state == null:
		return
	var lines: Array[String] = []
	for event: Dictionary in _prioritized(match_state.event_log.latest(10)).slice(0, 4 if compact else 7):
		lines.append(_text_for(event))
	label.text = "\n".join(lines)


static func _prioritized(events: Array) -> Array[Dictionary]:
	var items: Array[Dictionary] = []
	for event in events:
		if typeof(event) == TYPE_DICTIONARY:
			items.append(event)
	items.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		var aw: int = _priority(str(a.get("type", "")))
		var bw: int = _priority(str(b.get("type", "")))
		if aw == bw:
			return int(a.get("frame", 0)) > int(b.get("frame", 0))
		return aw > bw
	)
	return items


static func _priority(type: String) -> int:
	match type:
		"match_end":
			return 100
		"submission_tap":
			return 94
		"near_fall":
			return 90
		"rope_break":
			return 84
		"pin_count":
			return 76
		"move_impact":
			return 72
		"grapple_reversal", "reversal":
			return 68
		"grapple_win":
			return 60
		"strike_hit":
			return 56
		"submission_pressure":
			return 48
		"player_command":
			return 42
		"strike_miss":
			return 32
		"taunt":
			return 28
		"movement":
			return 5
	return 20


static func _text_for(event: Dictionary) -> String:
	var message: String = str(event.get("message", ""))
	if not message.is_empty():
		return message.left(64)
	return str(event.get("type", "event")).replace("_", " ").capitalize()
