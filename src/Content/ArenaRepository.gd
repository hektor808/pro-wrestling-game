extends RefCounted
class_name ArenaRepository

var arenas: Array[Dictionary] = []
var lookup: Dictionary = {}


func configure(data: Array[Dictionary]) -> void:
	arenas = data.duplicate(true)
	lookup.clear()
	for arena: Dictionary in arenas:
		lookup[str(arena.get("id", ""))] = arena


func list_arenas() -> Array[Dictionary]:
	return arenas.duplicate(true)


func get_arena(id: String) -> Dictionary:
	return lookup.get(id, get_fallback_arena())


func has_arena(id: String) -> bool:
	return lookup.has(id)


func get_fallback_arena() -> Dictionary:
	return arenas[0] if not arenas.is_empty() else {}
