extends CanvasLayer
class_name HudController

var label: Label = null


func _ready() -> void:
	var panel: ColorRect = ColorRect.new()
	panel.color = Color(0.94, 0.96, 0.97, 0.88)
	panel.position = Vector2(16.0, 12.0)
	panel.size = Vector2(928.0, 142.0)
	add_child(panel)
	label = Label.new()
	label.position = Vector2(26.0, 18.0)
	label.size = Vector2(908.0, 132.0)
	label.add_theme_color_override("font_color", Color("#0f1720"))
	label.add_theme_font_size_override("font_size", 14)
	add_child(label)


func update_from(match_state, mode: String, paused: bool) -> void:
	if label == null or match_state == null or match_state.wrestlers.size() < 2:
		return
	var debug: Dictionary = match_state.to_debug_dictionary()
	var lines: Array = []
	var last_major: Dictionary = _last_major_event(match_state)
	lines.append("Ringcraft Legends | %s | Seed %s | %s | %s | Stage %s%s" % [mode, debug.get("seed", 0), _time_text(float(debug.get("elapsedSeconds", 0.0))), debug.get("matchStatus", "active"), debug.get("stage", "early"), " | PAUSED" if paused else ""])
	for wrestler in match_state.wrestlers:
		var style_label: String = "%s/%s" % [wrestler.definition.get("style", ""), wrestler.definition.get("alignment", "")]
		var danger: String = "EXHAUSTED" if wrestler.stamina <= 20.0 else ""
		lines.append("%s  %-16s %-18s STA %s  MOM %s  SPI %s" % [
			"P1" if wrestler.slot == 0 and mode == "player_vs_cpu" else "CPU",
			wrestler.definition.get("name", wrestler.id),
			style_label,
			_bar(wrestler.stamina),
			_bar(wrestler.momentum),
			_bar(wrestler.spirit)
		])
		lines.append("    State %-18s DMG H%.0f T%.0f A%.0f L%.0f  Pin %.0f Sub %.0f %s" % [
			wrestler.current_state,
			wrestler.body_damage.get_part("head"),
			wrestler.body_damage.get_part("torso"),
			wrestler.body_damage.arm_average(),
			wrestler.body_damage.leg_average(),
			wrestler.pin_setup_score,
			wrestler.submission_setup_score,
			danger
		])
	var result: Dictionary = debug.get("matchResult", {})
	if not result.is_empty():
		lines.append("Result: %s" % result.get("finishMessage", ""))
	else:
		lines.append("Referee: %s | Near falls: %s | Crowd heat %.1f | Last: %s" % [debug.get("matchStatus", "active"), debug.get("referee", {}).get("lastNearFallCount", 0), debug.get("crowdHeat", 0.0), _event_text(last_major)])
	label.text = "\n".join(lines)


func _bar(value: float) -> String:
	var clamped: float = clampf(value, 0.0, 100.0)
	var filled: int = int(round(clamped / 10.0))
	return "[%s%s] %03d" % ["#".repeat(filled), ".".repeat(10 - filled), int(round(clamped))]


func _time_text(seconds: float) -> String:
	var minutes: int = floori(seconds / 60.0)
	var remainder: int = int(seconds) % 60
	return "%02d:%02d" % [minutes, remainder]


func _last_major_event(match_state) -> Dictionary:
	var latest: Array = match_state.event_log.latest(12)
	for index in range(latest.size() - 1, -1, -1):
		var event: Dictionary = latest[index]
		if not ["movement", "ai_decision"].has(str(event.get("type", ""))):
			return event
	return latest[latest.size() - 1] if not latest.is_empty() else {}


func _event_text(event: Dictionary) -> String:
	if event.is_empty():
		return "none"
	var message: String = str(event.get("message", ""))
	if not message.is_empty():
		return message.left(44)
	return str(event.get("type", "")).replace("_", " ")
