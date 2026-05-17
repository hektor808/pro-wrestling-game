extends RefCounted
class_name WrestlerDraftFactory

const WrestlerDraftScript := preload("res://src/Creator/WrestlerDraft.gd")
const StatBudgetModelScript := preload("res://src/Creator/StatBudgetModel.gd")

var stat_budget = StatBudgetModelScript.new()


func normalize_id(display_name: String, prefix: String = "custom") -> String:
	var lowered: String = display_name.strip_edges().to_lower()
	var output: String = ""
	var last_was_underscore: bool = false
	for index in range(lowered.length()):
		var code: int = lowered.unicode_at(index)
		var is_safe: bool = (code >= 97 and code <= 122) or (code >= 48 and code <= 57)
		if is_safe:
			if output.is_empty() and code >= 48 and code <= 57:
				continue
			output += String.chr(code)
			last_was_underscore = false
		elif not last_was_underscore and not output.is_empty():
			output += "_"
			last_was_underscore = true
	output = output.trim_suffix("_")
	if output.is_empty():
		output = "wrestler"
	return output if output.begins_with("%s_" % prefix) else "%s_%s" % [prefix, output]


func create_default(content_database, display_name: String = "Ironvale Rook"):
	var draft = WrestlerDraftScript.new()
	var wrestler: Dictionary = {
		"schemaVersion": 1,
		"id": normalize_id(display_name),
		"name": display_name,
		"nickname": "The New Standard",
		"heightCm": 180,
		"weightClass": "middle",
		"handedness": "right",
		"stance": "balanced_custom",
		"alignment": "tweener",
		"style": "allRounder",
		"staminaCurve": "steady_drop",
		"preferredRange": "close",
		"preferredPace": "measured",
		"finisherThreshold": 72,
		"signatureThreshold": 46,
		"stats": stat_budget.default_stats(),
		"styleWeights": { "allRounder": 78, "technician": 52, "brawler": 50 },
		"aiPersonality": {
			"strategyBias": "balanced_adaptation",
			"riskTolerance": 45,
			"staminaConservation": 58,
			"tauntSafety": 35,
			"finishUrgency": 55,
			"dirtyTacticsLikelihood": 8,
			"limbTargetPreference": "torso"
		},
		"moveset": {
			"weak": ["snap_hip_toss"],
			"medium": ["atlas_drop"],
			"strong": ["iron_gate_slam", "iron_bridge_driver"],
			"strikes": ["jab_feint_palm"],
			"submissions": ["spiral_clutch"]
		},
		"signature": "atlas_drop",
		"finisher": "iron_bridge_driver",
		"bio": "A fictional custom competitor built from the safe creator template.",
		"appearance": default_appearance(display_name),
		"contentSource": "local_custom"
	}
	_remove_unknown_default_moves(content_database, wrestler)
	draft.set_wrestler(wrestler, "new_custom")
	return draft


func clone_from_wrestler(content_database, wrestler_id: String, keep_id: bool = false):
	var draft = WrestlerDraftScript.new()
	var source: Dictionary = content_database.first_wrestler(wrestler_id)
	var wrestler: Dictionary = source.duplicate(true)
	wrestler["schemaVersion"] = 1
	wrestler["contentSource"] = "local_custom"
	if not wrestler.has("appearance"):
		wrestler["appearance"] = default_appearance(str(wrestler.get("name", "Custom Wrestler")))
	if not keep_id:
		wrestler["name"] = "%s Custom" % wrestler.get("name", "Wrestler")
		wrestler["id"] = normalize_id(str(wrestler["name"]))
	draft.set_wrestler(wrestler, "cloned_base")
	return draft


func from_imported(data: Dictionary):
	var draft = WrestlerDraftScript.new()
	var wrestler: Dictionary = data.duplicate(true)
	wrestler["contentSource"] = "local_custom"
	if not wrestler.has("appearance"):
		wrestler["appearance"] = default_appearance(str(wrestler.get("name", "Custom Wrestler")))
	draft.set_wrestler(wrestler, "imported_json")
	return draft


func default_appearance(display_name: String) -> Dictionary:
	var initials: String = ""
	for part: String in display_name.split(" ", false):
		if part.length() > 0 and initials.length() < 2:
			initials += part[0].to_upper()
	if initials.is_empty():
		initials = "CW"
	return {
		"primaryColor": "#5f7fbf",
		"secondaryColor": "#d8b45f",
		"silhouetteType": "balanced",
		"initials": initials
	}


func _remove_unknown_default_moves(content_database, wrestler: Dictionary) -> void:
	if content_database == null:
		return
	var moveset: Dictionary = wrestler.get("moveset", {})
	for key in moveset.keys():
		var values: Array = moveset.get(key, [])
		var kept: Array[String] = []
		for move_id in values:
			if content_database.find_move(str(move_id)).has("id"):
				kept.append(str(move_id))
		moveset[key] = kept
	wrestler["moveset"] = moveset
