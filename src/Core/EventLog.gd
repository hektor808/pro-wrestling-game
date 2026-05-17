extends RefCounted
class_name EventLog

var events: Array[Dictionary] = []


func push_event(event: Dictionary) -> void:
	events.append(event.duplicate(true))


func latest(limit: int = 8) -> Array[Dictionary]:
	var start_index: int = max(0, events.size() - limit)
	return events.slice(start_index, events.size())


func event_types() -> Array[String]:
	var types: Array[String] = []
	for event: Dictionary in events:
		types.append(str(event.get("type", "")))
	return types


func clear() -> void:
	events.clear()
