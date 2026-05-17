extends RefCounted
class_name RosterRepository

var wrestlers: Array[Dictionary] = []
var lookup: Dictionary = {}


func configure(data: Array[Dictionary]) -> void:
	wrestlers = data.duplicate(true)
	lookup.clear()
	for wrestler: Dictionary in wrestlers:
		lookup[str(wrestler.get("id", ""))] = wrestler


func list_wrestlers() -> Array[Dictionary]:
	return wrestlers.duplicate(true)


func get_wrestler(id: String) -> Dictionary:
	return lookup.get(id, get_fallback_wrestler())


func has_wrestler(id: String) -> bool:
	return lookup.has(id)


func get_fallback_wrestler() -> Dictionary:
	return wrestlers[0] if not wrestlers.is_empty() else {}
