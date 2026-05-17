extends RefCounted
class_name MoveAssignmentModel


func assign(content_database, draft, slot: String, move_id: String) -> Dictionary:
	if content_database == null or content_database.find_move(move_id).is_empty():
		return { "ok": false, "reason": "unknown move id: %s" % move_id }
	var normalized_slot: String = _normalize_slot(slot)
	if normalized_slot.is_empty():
		return { "ok": false, "reason": "unknown move slot: %s" % slot }
	var moveset: Dictionary = draft.wrestler.get("moveset", {})
	if not moveset.has(normalized_slot):
		moveset[normalized_slot] = []
	var values: Array = moveset.get(normalized_slot, [])
	if not values.has(move_id):
		values.append(move_id)
	moveset[normalized_slot] = values
	draft.wrestler["moveset"] = moveset
	draft.mark_dirty()
	return { "ok": true, "slot": normalized_slot, "moveId": move_id }


func _normalize_slot(slot: String) -> String:
	match slot:
		"strike", "strikes":
			return "strikes"
		"weak", "medium", "strong", "submissions":
			return slot
		"submission":
			return "submissions"
	return ""
