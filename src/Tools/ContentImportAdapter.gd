extends RefCounted
class_name ContentImportAdapter

const REQUIRED_FIELDS: Array[String] = ["id", "name", "nickname", "weightClass", "alignment", "style", "stats", "moveset", "signature", "finisher", "bio"]
const STAT_FIELDS: Array[String] = [
	"strength", "agility", "endurance", "toughness", "recovery", "strikingPower", "grapplePower", "throwPower", "speed", "balance", "flexibility",
	"chainWrestling", "submissions", "reversals", "pinning", "ropeAwareness", "ringAwareness", "counterTiming", "limbTargeting", "matWrestling", "aerialSkill",
	"aggression", "patience", "showmanship", "resilience", "riskTaking", "dirtyTactics", "crowdPlay", "comebackFactor", "focus", "discipline"
]


static func validate_wrestler_json(json_text: String, content_database) -> Dictionary:
	var parsed = JSON.parse_string(json_text)
	if typeof(parsed) != TYPE_DICTIONARY:
		return { "ok": false, "errors": ["Wrestler import must be a JSON object"], "warnings": [] }
	return validate_wrestler(parsed, content_database)


static func validate_wrestler(wrestler: Dictionary, content_database) -> Dictionary:
	var errors: Array[String] = []
	var warnings: Array[String] = []
	for field: String in REQUIRED_FIELDS:
		if not wrestler.has(field):
			errors.append("Missing required wrestler field: %s" % field)
	if content_database != null and content_database.roster_repository != null and content_database.roster_repository.has_wrestler(str(wrestler.get("id", ""))):
		errors.append("Duplicate wrestler id: %s" % wrestler.get("id", ""))
	var stats: Dictionary = wrestler.get("stats", {})
	for stat: String in STAT_FIELDS:
		if not stats.has(stat):
			warnings.append("Missing stat defaults to tuning baseline: %s" % stat)
			continue
		var value: int = int(stats.get(stat, 0))
		if value < 0 or value > 100:
			errors.append("Stat out of range 0-100: %s" % stat)
	_validate_move_refs(wrestler, content_database, errors)
	return { "ok": errors.is_empty(), "errors": errors, "warnings": warnings }


static func _validate_move_refs(wrestler: Dictionary, content_database, errors: Array[String]) -> void:
	if content_database == null or content_database.move_repository == null:
		return
	var referenced: Array[String] = []
	var moveset: Dictionary = wrestler.get("moveset", {})
	for key in moveset.keys():
		var values = moveset[key]
		if typeof(values) == TYPE_ARRAY:
			for move_id in values:
				referenced.append(str(move_id))
	referenced.append(str(wrestler.get("signature", "")))
	referenced.append(str(wrestler.get("finisher", "")))
	for move_id: String in referenced:
		if move_id.is_empty():
			continue
		if not content_database.move_repository.has_move(move_id):
			errors.append("Unknown move id referenced by wrestler: %s" % move_id)
