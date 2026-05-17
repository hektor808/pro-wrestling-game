extends Camera2D
class_name CameraController

var match_state = null
var ring_rect: Rect2 = Rect2(Vector2(96.0, 88.0), Vector2(720.0, 504.0))


func configure(state, rect: Rect2) -> void:
	match_state = state
	ring_rect = rect
	enabled = true
	position = ring_rect.get_center()
	zoom = Vector2.ONE


func refresh(shake_offset: Vector2 = Vector2.ZERO) -> void:
	if match_state == null or match_state.wrestlers.size() < 2:
		return
	position = ring_rect.get_center() + shake_offset
	var distance: float = match_state.wrestlers[0].position.distance_to(match_state.wrestlers[1].position)
	var zoom_value: float = clampf(1.04 - distance / 260.0, 0.92, 1.04)
	zoom = Vector2(zoom_value, zoom_value)
