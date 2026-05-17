extends Node2D
class_name RingView

var match_state = null
var ring_rect: Rect2 = Rect2(Vector2(96.0, 88.0), Vector2(720.0, 504.0))
var show_debug_zones: bool = false


func configure(state, rect: Rect2) -> void:
	match_state = state
	ring_rect = rect
	queue_redraw()


func _draw() -> void:
	if match_state == null:
		return
	draw_rect(ring_rect, Color("#d8dee5"), true)
	draw_rect(ring_rect, Color("#263947"), false, 5.0)
	draw_rect(ring_rect.grow(-40.0), Color("#627887"), false, 2.0)
	draw_line(Vector2(ring_rect.position.x, ring_rect.position.y + 40.0), Vector2(ring_rect.end.x, ring_rect.position.y + 40.0), Color("#2f5d7c"), 2.0)
	draw_line(Vector2(ring_rect.position.x, ring_rect.end.y - 40.0), Vector2(ring_rect.end.x, ring_rect.end.y - 40.0), Color("#2f5d7c"), 2.0)
	draw_line(Vector2(ring_rect.position.x + 40.0, ring_rect.position.y), Vector2(ring_rect.position.x + 40.0, ring_rect.end.y), Color("#2f5d7c"), 2.0)
	draw_line(Vector2(ring_rect.end.x - 40.0, ring_rect.position.y), Vector2(ring_rect.end.x - 40.0, ring_rect.end.y), Color("#2f5d7c"), 2.0)
	draw_circle(ring_rect.get_center(), 4.0, Color("#52616b"))
	if show_debug_zones:
		draw_rect(ring_rect.grow(-float(match_state.ring.rope_break_margin) * 7.0), Color(0.2, 0.55, 0.65, 0.15), true)


func ring_to_screen(ring_position: Vector2) -> Vector2:
	if match_state == null:
		return ring_rect.get_center()
	var ring_width: float = float(match_state.ring.width)
	var ring_depth: float = float(match_state.ring.depth)
	var x: float = ring_rect.position.x + ring_rect.size.x * (ring_position.x / ring_width)
	var y: float = ring_rect.position.y + ring_rect.size.y * (ring_position.y / ring_depth)
	return Vector2(x, y)
