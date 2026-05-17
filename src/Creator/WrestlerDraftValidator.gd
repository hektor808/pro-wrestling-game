extends RefCounted
class_name WrestlerDraftValidator

const StatBudgetModelScript := preload("res://src/Creator/StatBudgetModel.gd")

const REQUIRED_FIELDS: Array[String] = ["id", "name", "nickname", "heightCm", "weightClass", "alignment", "style", "stats", "aiPersonality", "moveset", "signature", "finisher", "bio"]
const PROTECTED_TERMS: Array[String] = ["wwe", "aew", "wrestlemania", "smackdown", "fire pro", "roman reigns", "john cena", "hulk hogan", "undertaker"]

var stat_budget = StatBudgetModelScript.new()


func validate(content_database, draft, options: Dictionary = {}) -> Dictionary:
	var wrestler: Dictionary = draft.wrestler
	var errors: Array[String] = []
	var warnings: Array[String] = []
	for field: String in REQUIRED_FIELDS:
		if not wrestler.has(field):
			errors.append("%s is required" % field)
	if str(wrestler.get("name", "")).strip_edges().is_empty():
		errors.append("name is required")
	var wrestler_id: String = str(wrestler.get("id", ""))
	if wrestler_id.is_empty():
		errors.append("id is required")
	elif not wrestler_id.begins_with("custom_") and not bool(options.get("allowExistingId", false)):
		errors.append("custom wrestler id must start with custom_: %s" % wrestler_id)
	if content_database != null and _base_id_exists(content_database, wrestler_id) and wrestler_id != str(options.get("editingId", "")):
		errors.append("custom wrestler id collides with base roster id: %s" % wrestler_id)
	_validate_originality(wrestler, errors)
	_validate_stats(wrestler, errors)
	_validate_moves(content_database, wrestler, errors, warnings, bool(options.get("autoAddSignatureFinisher", false)))
	var budget: Dictionary = stat_budget.budget_for(wrestler)
	if bool(budget.get("overBudget", false)):
		warnings.append("Stat budget %s exceeds recommended maximum %s." % [budget.get("total", 0), budget.get("recommendedMax", 0)])
	if str(wrestler.get("style", "")) == "technician" and int(wrestler.get("stats", {}).get("submissions", 0)) < 45:
		warnings.append("Technical styles usually need a stronger submissions stat.")
	var report: Dictionary = { "valid": errors.is_empty(), "errors": errors, "warnings": warnings, "budget": budget }
	draft.validation = report.duplicate(true)
	return report


func _base_id_exists(content_database, wrestler_id: String) -> bool:
	for wrestler: Dictionary in content_database.wrestlers:
		if str(wrestler.get("id", "")) == wrestler_id and str(wrestler.get("contentSource", "base")) != "local_custom":
			return true
	return false


func _validate_originality(wrestler: Dictionary, errors: Array[String]) -> void:
	var joined: String = "%s %s %s %s" % [wrestler.get("id", ""), wrestler.get("name", ""), wrestler.get("nickname", ""), wrestler.get("bio", "")]
	joined = joined.to_lower()
	for term: String in PROTECTED_TERMS:
		if joined.contains(term):
			errors.append("custom wrestler identity matches blocked originality term: %s" % term)


func _validate_stats(wrestler: Dictionary, errors: Array[String]) -> void:
	var stats: Dictionary = wrestler.get("stats", {})
	for stat: String in stat_budget.STAT_FIELDS:
		if not stats.has(stat):
			errors.append("stats.%s must be a number" % stat)
			continue
		var value: int = int(stats.get(stat, 0))
		if value < 0 or value > 100:
			errors.append("stats.%s must be between 0 and 100" % stat)


func _validate_moves(content_database, wrestler: Dictionary, errors: Array[String], warnings: Array[String], auto_add: bool) -> void:
	var moveset: Dictionary = wrestler.get("moveset", {})
	if moveset.get("strikes", []).is_empty():
		errors.append("moveset requires at least one strike")
	if moveset.get("weak", []).is_empty() and moveset.get("medium", []).is_empty():
		errors.append("moveset requires at least one weak or medium grapple")
	for key in moveset.keys():
		for move_id in moveset.get(key, []):
			if content_database != null and content_database.find_move(str(move_id)).is_empty():
				errors.append("moveset references unknown move id: %s" % move_id)
	for role: String in ["signature", "finisher"]:
		var move_id: String = str(wrestler.get(role, ""))
		if content_database != null and content_database.find_move(move_id).is_empty():
			errors.append("%s references unknown move id: %s" % [role, move_id])
			continue
		if not _moveset_contains(moveset, move_id):
			if auto_add:
				var slot: String = _slot_for_move(content_database.find_move(move_id))
				var values: Array = moveset.get(slot, [])
				values.append(move_id)
				moveset[slot] = values
				wrestler["moveset"] = moveset
				warnings.append("auto-added %s move %s to %s" % [role, move_id, slot])
			else:
				warnings.append("%s move %s is not currently assigned in moveset" % [role, move_id])


func _moveset_contains(moveset: Dictionary, move_id: String) -> bool:
	for key in moveset.keys():
		if moveset.get(key, []).has(move_id):
			return true
	return false


func _slot_for_move(move: Dictionary) -> String:
	var category: String = str(move.get("category", ""))
	if category.begins_with("strike"):
		return "strikes"
	if category.contains("weak"):
		return "weak"
	if category.contains("medium"):
		return "medium"
	if category.contains("submission"):
		return "submissions"
	return "strong"
