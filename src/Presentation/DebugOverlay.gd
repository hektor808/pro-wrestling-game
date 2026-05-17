extends CanvasLayer
class_name DebugOverlay

const AnimationDebugAdapterScript := preload("res://src/Presentation/Animation/AnimationDebugAdapter.gd")

var label: Label = null
var show_events: bool = true
var show_ai: bool = true
var show_animation: bool = true


func _ready() -> void:
	var panel: ColorRect = ColorRect.new()
	panel.color = Color(0.06, 0.08, 0.1, 0.82)
	panel.position = Vector2(600.0, 146.0)
	panel.size = Vector2(340.0, 470.0)
	add_child(panel)
	label = Label.new()
	label.position = Vector2(612.0, 156.0)
	label.size = Vector2(316.0, 450.0)
	label.add_theme_color_override("font_color", Color("#e8eef2"))
	label.add_theme_font_size_override("font_size", 13)
	add_child(label)
	visible = false


func update_from(match_state, last_player_command: Dictionary, mode: String) -> void:
	if label == null or match_state == null:
		return
	var debug: Dictionary = match_state.to_debug_dictionary()
	var lines: Array = [
		"DEBUG",
		"Mode %s | Seed %s | Frame %s" % [mode, debug.get("seed", 0), debug.get("frame", 0)],
		"Stage %s | Status %s" % [debug.get("stage", ""), debug.get("matchStatus", "")],
		"Last player: %s" % str(last_player_command.get("actions", []))
	]
	var referee: Dictionary = debug.get("referee", {})
	lines.append("Pin: %s" % _pin_text(referee.get("activePin", {})))
	lines.append("Submission: %s" % _submission_text(referee.get("activeSubmission", {})))
	for wrestler: Dictionary in debug.get("wrestlers", []):
		lines.append("%s pos %.1f,%.1f zone %s state %s" % [
			wrestler.get("id", ""),
			wrestler.get("position", {}).get("x", 0.0),
			wrestler.get("position", {}).get("y", 0.0),
			_zone_for(match_state, wrestler),
			wrestler.get("combatState", "")
		])
	if show_ai:
		lines.append("")
		lines.append("AI")
		var ai_debug: Dictionary = debug.get("ai", {})
		for wrestler_id in ai_debug.keys():
			var item: Dictionary = ai_debug[wrestler_id]
			lines.append("%s: %s %.1f" % [wrestler_id, item.get("chosenAction", {}).get("id", "none"), item.get("utility", 0.0)])
			lines.append(str(item.get("reason", "")).left(44))
	if show_animation:
		lines.append("")
		lines.append("Pose")
		for pose: Dictionary in AnimationDebugAdapterScript.build(match_state):
			lines.append("%s %s %s %s" % [pose.get("wrestlerId", ""), pose.get("poseKey", ""), pose.get("phase", ""), pose.get("animationKey", "")])
	if show_events:
		lines.append("")
		lines.append("Events")
		for event: Dictionary in match_state.event_log.latest(9):
			lines.append("%05d %-18s %s" % [int(event.get("frame", 0)), event.get("type", ""), event.get("moveId", "")])
	label.text = "\n".join(lines)


func _pin_text(active_pin: Dictionary) -> String:
	if active_pin.is_empty():
		return "none"
	return "count %s pin %.1f kick %.1f" % [active_pin.get("currentCount", 0), active_pin.get("pinScore", 0.0), active_pin.get("kickoutScore", 0.0)]


func _submission_text(active_submission: Dictionary) -> String:
	if active_submission.is_empty():
		return "none"
	return "pressure %.1f resist %.1f" % [active_submission.get("pressure", 0.0), active_submission.get("defenderResistance", 0.0)]


func _zone_for(match_state, wrestler_debug: Dictionary) -> String:
	var position: Dictionary = wrestler_debug.get("position", {})
	return match_state.ring.zone_for(Vector2(float(position.get("x", 0.0)), float(position.get("y", 0.0))))
