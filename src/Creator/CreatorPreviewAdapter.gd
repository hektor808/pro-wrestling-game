extends RefCounted
class_name CreatorPreviewAdapter

const WrestlerDraftValidatorScript := preload("res://src/Creator/WrestlerDraftValidator.gd")
const WrestlerDraftFactoryScript := preload("res://src/Creator/WrestlerDraftFactory.gd")

var validator = WrestlerDraftValidatorScript.new()
var factory = WrestlerDraftFactoryScript.new()


func build(content_database, draft) -> Dictionary:
	var report: Dictionary = validator.validate(content_database, draft)
	var wrestler: Dictionary = draft.wrestler
	return {
		"id": wrestler.get("id", ""),
		"name": wrestler.get("name", ""),
		"nickname": wrestler.get("nickname", ""),
		"style": wrestler.get("style", ""),
		"alignment": wrestler.get("alignment", ""),
		"stats": _key_stats(wrestler.get("stats", {})),
		"moves": _move_summaries(content_database, wrestler),
		"appearance": _appearance(wrestler),
		"validation": report,
		"poses": ["idle", "strike_startup", "grapple_start", "move_impact", "victory"]
	}


func _key_stats(stats: Dictionary) -> Dictionary:
	return {
		"strength": stats.get("strength", 0),
		"endurance": stats.get("endurance", 0),
		"grapplePower": stats.get("grapplePower", 0),
		"strikingPower": stats.get("strikingPower", 0),
		"submissions": stats.get("submissions", 0),
		"recovery": stats.get("recovery", 0)
	}


func _move_summaries(content_database, wrestler: Dictionary) -> Array[Dictionary]:
	var result: Array[Dictionary] = []
	var seen: Dictionary = {}
	var moveset: Dictionary = wrestler.get("moveset", {})
	for key in moveset.keys():
		for move_id in moveset.get(key, []):
			_add_move(content_database, result, seen, str(move_id))
	_add_move(content_database, result, seen, str(wrestler.get("signature", "")))
	_add_move(content_database, result, seen, str(wrestler.get("finisher", "")))
	return result


func _add_move(content_database, result: Array[Dictionary], seen: Dictionary, move_id: String) -> void:
	if move_id.is_empty() or seen.has(move_id):
		return
	seen[move_id] = true
	var move: Dictionary = content_database.find_move(move_id) if content_database != null else {}
	result.append({ "id": move_id, "name": move.get("displayName", move_id) })


func _appearance(wrestler: Dictionary) -> Dictionary:
	if wrestler.has("appearance"):
		return wrestler.get("appearance", {}).duplicate(true)
	return factory.default_appearance(str(wrestler.get("name", "Custom Wrestler")))
