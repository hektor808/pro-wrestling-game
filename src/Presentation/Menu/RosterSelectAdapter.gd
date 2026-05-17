extends RefCounted
class_name RosterSelectAdapter


static func options(wrestlers: Array[Dictionary]) -> Array[Dictionary]:
	var result: Array[Dictionary] = []
	for wrestler: Dictionary in wrestlers:
		result.append({
			"id": wrestler.get("id", ""),
			"name": wrestler.get("name", wrestler.get("id", "")),
			"nickname": wrestler.get("nickname", ""),
			"style": wrestler.get("style", "allRounder"),
			"alignment": wrestler.get("alignment", "tweener"),
			"stats": wrestler.get("stats", {}),
			"moveset": wrestler.get("moveset", {}),
			"bio": wrestler.get("bio", ""),
			"contentSource": wrestler.get("contentSource", "base")
		})
	return result


static func cycle(roster: Array[Dictionary], current_id: String, blocked_id: String, direction: int) -> String:
	if roster.is_empty():
		return current_id
	var ids: Array[String] = []
	for wrestler: Dictionary in roster:
		ids.append(str(wrestler.get("id", "")))
	var index: int = maxi(0, ids.find(current_id))
	var delta: int = 1 if direction >= 0 else -1
	for attempt in range(ids.size()):
		index = (index + delta + ids.size()) % ids.size()
		if ids[index] != blocked_id or ids.size() <= 1:
			return ids[index]
	return current_id


static func summary_for(roster: Array[Dictionary], wrestler_id: String) -> String:
	for wrestler: Dictionary in roster:
		if str(wrestler.get("id", "")) == wrestler_id:
			var stats: Dictionary = wrestler.get("stats", {})
			return "%s [%s] | %s | STA %s GRP %s STR %s" % [
				wrestler.get("name", wrestler_id),
				"Custom" if str(wrestler.get("contentSource", "base")) == "local_custom" else "Base",
				wrestler.get("style", "style"),
				stats.get("endurance", 50),
				stats.get("grapplePower", 50),
				stats.get("strikingPower", 50)
			]
	return wrestler_id


static func detail_for(roster: Array[Dictionary], wrestler_id: String, moves: Array[Dictionary] = []) -> Array[String]:
	for wrestler: Dictionary in roster:
		if str(wrestler.get("id", "")) == wrestler_id:
			var stats: Dictionary = wrestler.get("stats", {})
			var signature: String = _move_name(moves, str(wrestler.get("signature", "")))
			var finisher: String = _move_name(moves, str(wrestler.get("finisher", "")))
			return [
				"%s \"%s\"" % [wrestler.get("name", wrestler_id), wrestler.get("nickname", "")],
				"%s | %s | %s" % [wrestler.get("style", "style"), wrestler.get("alignment", "tweener"), "Local Custom" if str(wrestler.get("contentSource", "base")) == "local_custom" else "Base"],
				"Stats STA %s GRP %s STR %s REC %s" % [stats.get("endurance", 50), stats.get("grapplePower", 50), stats.get("strikingPower", 50), stats.get("recovery", 50)],
				"Signature: %s" % (signature if not signature.is_empty() else "unassigned"),
				"Finisher: %s" % (finisher if not finisher.is_empty() else "unassigned"),
				str(wrestler.get("bio", "")).left(96)
			]
	return [wrestler_id]


static func _move_name(moves: Array[Dictionary], move_id: String) -> String:
	for move: Dictionary in moves:
		if str(move.get("id", "")) == move_id:
			return str(move.get("displayName", move_id))
	return move_id
