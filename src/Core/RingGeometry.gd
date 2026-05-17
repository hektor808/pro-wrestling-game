extends RefCounted
class_name RingGeometry

var width: float = 100.0
var depth: float = 70.0
var rope_break_margin: float = 8.0
var corner_margin: float = 12.0
var apron_margin: float = 6.0
var outside_margin: float = 18.0


func _init(config: Dictionary = {}) -> void:
	width = float(config.get("width", width))
	depth = float(config.get("depth", depth))
	rope_break_margin = float(config.get("ropeBreakMargin", rope_break_margin))
	corner_margin = float(config.get("cornerMargin", corner_margin))
	apron_margin = float(config.get("apronMargin", apron_margin))
	outside_margin = float(config.get("outsideMargin", outside_margin))


func clamp_position(position: Vector2) -> Vector2:
	return Vector2(clampf(position.x, 0.0, width), clampf(position.y, 0.0, depth))


func zone_for(position: Vector2) -> String:
	var p := clamp_position(position)
	var west := p.x <= corner_margin
	var east := p.x >= width - corner_margin
	var north := p.y <= corner_margin
	var south := p.y >= depth - corner_margin

	if north and west:
		return "corner_nw"
	if north and east:
		return "corner_ne"
	if south and west:
		return "corner_sw"
	if south and east:
		return "corner_se"
	if p.y <= rope_break_margin:
		return "ropes_north"
	if p.y >= depth - rope_break_margin:
		return "ropes_south"
	if p.x <= rope_break_margin:
		return "ropes_west"
	if p.x >= width - rope_break_margin:
		return "ropes_east"
	return "center"


func is_rope_break_available(position: Vector2) -> bool:
	var zone := zone_for(position)
	return zone.begins_with("ropes_") or zone.begins_with("corner_")
