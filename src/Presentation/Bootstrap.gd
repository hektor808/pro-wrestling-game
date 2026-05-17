extends Node2D

const MatchSceneControllerScript := preload("res://src/Presentation/MatchSceneController.gd")

var controller = null


func _ring_to_screen(ring_position: Vector2, ring_rect: Rect2) -> Vector2:
	var ring_width: float = 100.0
	var ring_depth: float = 70.0
	var x: float = ring_rect.position.x + ring_rect.size.x * (ring_position.x / ring_width)
	var y: float = ring_rect.position.y + ring_rect.size.y * (ring_position.y / ring_depth)
	return Vector2(x, y)


func _ready() -> void:
	if has_node("CanvasLayer"):
		$CanvasLayer.visible = false
	controller = MatchSceneControllerScript.new()
	add_child(controller)
