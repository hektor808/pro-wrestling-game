extends RefCounted
class_name CreatorModeController

const WrestlerDraftFactoryScript := preload("res://src/Creator/WrestlerDraftFactory.gd")
const WrestlerDraftValidatorScript := preload("res://src/Creator/WrestlerDraftValidator.gd")
const StatBudgetModelScript := preload("res://src/Creator/StatBudgetModel.gd")
const MoveAssignmentModelScript := preload("res://src/Creator/MoveAssignmentModel.gd")
const CreatorPreviewAdapterScript := preload("res://src/Creator/CreatorPreviewAdapter.gd")
const CustomContentPackWriterScript := preload("res://src/Creator/CustomContentPackWriter.gd")
const WrestlerEditStateScript := preload("res://src/Creator/WrestlerEditState.gd")

var content_database = null
var draft = null
var edit_state = WrestlerEditStateScript.new()
var draft_factory = WrestlerDraftFactoryScript.new()
var validator = WrestlerDraftValidatorScript.new()
var stat_budget = StatBudgetModelScript.new()
var move_assignment = MoveAssignmentModelScript.new()
var preview_adapter = CreatorPreviewAdapterScript.new()
var custom_writer = CustomContentPackWriterScript.new()


func configure(database) -> void:
	content_database = database
	if draft == null:
		create_new()


func create_new(display_name: String = "Ironvale Rook") -> void:
	draft = draft_factory.create_default(content_database, display_name)
	edit_state.last_message = "Created new custom wrestler draft."
	validate()


func clone_first_base() -> void:
	if content_database == null or content_database.wrestlers.is_empty():
		create_new()
		return
	draft = draft_factory.clone_from_wrestler(content_database, str(content_database.wrestlers[0].get("id", "")))
	edit_state.last_message = "Cloned base wrestler into a custom draft."
	validate()


func cycle_identity() -> void:
	var names: Array[String] = ["Ironvale Rook", "Cinder Atlas", "Harbor Flint", "Slate Lumen"]
	var current: String = str(draft.wrestler.get("name", names[0]))
	var index: int = names.find(current)
	index = (index + 1) % names.size()
	draft.wrestler["name"] = names[index]
	draft.wrestler["id"] = draft_factory.normalize_id(names[index])
	draft.wrestler["appearance"] = draft_factory.default_appearance(names[index])
	draft.mark_dirty()
	edit_state.last_message = "Identity changed to %s." % names[index]
	validate()


func bump_stat(stat: String = "strength", delta: int = 5) -> void:
	var stats: Dictionary = draft.wrestler.get("stats", {})
	stats[stat] = clampi(int(stats.get(stat, 55)) + delta, 0, 100)
	draft.wrestler["stats"] = stats
	draft.mark_dirty()
	edit_state.last_message = "%s adjusted to %s." % [stat, stats[stat]]
	validate()


func cycle_move() -> void:
	var move_id: String = _next_move_id()
	var result: Dictionary = move_assignment.assign(content_database, draft, "weak", move_id)
	edit_state.last_message = result.get("reason", "Assigned move %s." % move_id)
	validate()


func bump_personality() -> void:
	var stats: Dictionary = draft.wrestler.get("stats", {})
	stats["aggression"] = clampi(int(stats.get("aggression", 55)) + 5, 0, 100)
	stats["riskTaking"] = clampi(int(stats.get("riskTaking", 55)) + 5, 0, 100)
	draft.wrestler["stats"] = stats
	draft.mark_dirty()
	edit_state.last_message = "Personality pressure raised."
	validate()


func cycle_appearance() -> void:
	var appearance: Dictionary = draft.wrestler.get("appearance", {})
	var colors: Array[String] = ["#5f7fbf", "#b35f5f", "#4e8f72", "#8a72b8"]
	var current: String = str(appearance.get("primaryColor", colors[0]))
	var index: int = colors.find(current)
	index = (index + 1) % colors.size()
	appearance["primaryColor"] = colors[index]
	draft.wrestler["appearance"] = appearance
	draft.mark_dirty()
	edit_state.last_message = "Appearance color changed."


func validate() -> Dictionary:
	var report: Dictionary = validator.validate(content_database, draft, { "autoAddSignatureFinisher": true })
	edit_state.last_message = "Validation passed." if bool(report.get("valid", false)) else "Validation needs fixes."
	return report


func export_json() -> String:
	var payload: Dictionary = { "schemaVersion": 1 }
	for key in draft.wrestler.keys():
		if not ["runtime", "debug", "eventLog"].has(str(key)):
			payload[key] = draft.wrestler[key]
	edit_state.exported_json = JSON.stringify(payload, "\t")
	edit_state.last_message = "Draft JSON exported to preview."
	return edit_state.exported_json


func save() -> Dictionary:
	var result: Dictionary = custom_writer.save(content_database, draft)
	if bool(result.get("ok", false)):
		edit_state.saved_wrestler_id = str(draft.wrestler.get("id", ""))
		edit_state.last_message = "Saved %s to Local Custom." % draft.wrestler.get("name", "")
	else:
		edit_state.last_message = "Save blocked: %s" % "; ".join(result.get("errors", []))
	return result


func preview() -> Dictionary:
	return preview_adapter.build(content_database, draft)


func budget() -> Dictionary:
	return stat_budget.budget_for(draft.wrestler)


func _next_move_id() -> String:
	var moves: Array[Dictionary] = content_database.list_moves() if content_database != null else []
	for move: Dictionary in moves:
		var move_id: String = str(move.get("id", ""))
		if not draft.wrestler.get("moveset", {}).get("weak", []).has(move_id):
			return move_id
	return "snap_hip_toss"
