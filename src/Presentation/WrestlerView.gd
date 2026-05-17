extends Node2D
class_name WrestlerView

const CombatTypesScript := preload("res://src/Combat/CombatTypes.gd")
const AnimationStateBridgeScript := preload("res://src/Presentation/Animation/AnimationStateBridge.gd")

var match_state = null
var wrestler_index: int = 0
var ring_view = null
var is_player: bool = false
var body_color: Color = Color("#3f6fa6")
var name_label: Label = null


func _ready() -> void:
	name_label = Label.new()
	name_label.add_theme_font_size_override("font_size", 14)
	name_label.add_theme_color_override("font_color", Color("#101820"))
	add_child(name_label)


func configure(state, index: int, view, player_controlled: bool) -> void:
	match_state = state
	wrestler_index = index
	ring_view = view
	is_player = player_controlled
	body_color = Color("#b84c4c") if index == 0 else Color("#3f6fa6")
	_update_label()
	queue_redraw()


func refresh() -> void:
	_update_label()
	queue_redraw()


func _draw() -> void:
	if match_state == null or ring_view == null or wrestler_index >= match_state.wrestlers.size():
		return
	var wrestler = match_state.wrestlers[wrestler_index]
	var pose: Dictionary = AnimationStateBridgeScript.pose_for(match_state, wrestler)
	var screen_position: Vector2 = ring_view.ring_to_screen(wrestler.position) + pose.get("offset", Vector2.ZERO)
	var pose_scale: float = float(pose.get("scale", 1.0))
	var radius: float = (25.0 if not wrestler.is_grounded else 18.0) * pose_scale
	var color: Color = body_color
	if wrestler.current_state == CombatTypesScript.STATE_SELLING or wrestler.current_state == CombatTypesScript.STATE_STUNNED:
		color = color.darkened(0.25)
	if wrestler.current_state == CombatTypesScript.STATE_PINNED or wrestler.current_state == CombatTypesScript.STATE_SUBMITTING:
		color = Color("#6b5a86")
	match str(pose.get("tint", "normal")):
		"impact":
			color = color.lightened(0.28)
		"hurt":
			color = color.darkened(0.28)
		"pin":
			color = Color("#6b5a86")
		"submission":
			color = Color("#386f61")
	draw_circle(screen_position, radius, color)
	draw_circle(screen_position + Vector2(0.0, -8.0 * pose_scale), 9.0 * pose_scale, Color("#f2d2bd"))
	draw_line(screen_position, screen_position + Vector2(22.0 * float(wrestler.facing), 0.0), Color.WHITE, 3.0)
	draw_string(ThemeDB.fallback_font, screen_position + Vector2(-30.0, -34.0), str(pose.get("poseKey", "idle")), HORIZONTAL_ALIGNMENT_CENTER, 60.0, 12, Color("#101820"))
	if is_player:
		draw_arc(screen_position, 34.0, 0.0, TAU, 36, Color("#f5c542"), 3.0)
	if wrestler.is_in_rope_break_zone:
		draw_arc(screen_position, 40.0, 0.0, TAU, 36, Color("#36a3c7"), 2.0)


func _update_label() -> void:
	if name_label == null or match_state == null or ring_view == null or wrestler_index >= match_state.wrestlers.size():
		return
	var wrestler = match_state.wrestlers[wrestler_index]
	var screen_position: Vector2 = ring_view.ring_to_screen(wrestler.position)
	name_label.text = str(wrestler.definition.get("name", wrestler.id))
	name_label.position = screen_position + Vector2(-52.0, 28.0)
	name_label.size = Vector2(112.0, 24.0)
