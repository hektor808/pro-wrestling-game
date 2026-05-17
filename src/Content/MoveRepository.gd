extends RefCounted
class_name MoveRepository

var moves: Array[Dictionary] = []
var lookup: Dictionary = {}


func configure(data: Array[Dictionary]) -> void:
	moves = data.duplicate(true)
	lookup.clear()
	for move: Dictionary in moves:
		lookup[str(move.get("id", ""))] = move


func list_moves() -> Array[Dictionary]:
	return moves.duplicate(true)


func get_move(id: String) -> Dictionary:
	return lookup.get(id, get_fallback_move())


func has_move(id: String) -> bool:
	return lookup.has(id)


func get_fallback_move() -> Dictionary:
	return moves[0] if not moves.is_empty() else {}
