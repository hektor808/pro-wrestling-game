extends RefCounted
class_name RulesRepository

var rulesets: Array[Dictionary] = []
var lookup: Dictionary = {}


func configure(data: Array[Dictionary]) -> void:
	rulesets = data.duplicate(true)
	lookup.clear()
	for ruleset: Dictionary in rulesets:
		lookup[str(ruleset.get("id", ""))] = ruleset


func list_rulesets() -> Array[Dictionary]:
	return rulesets.duplicate(true)


func get_ruleset(id: String) -> Dictionary:
	return lookup.get(id, get_fallback_ruleset())


func has_ruleset(id: String) -> bool:
	return lookup.has(id)


func get_fallback_ruleset() -> Dictionary:
	return rulesets[0] if not rulesets.is_empty() else {}
