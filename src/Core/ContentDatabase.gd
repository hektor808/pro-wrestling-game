extends RefCounted
class_name ContentDatabase

const ContentValidationReportScript := preload("res://src/Content/ContentValidationReport.gd")
const RosterRepositoryScript := preload("res://src/Content/RosterRepository.gd")
const MoveRepositoryScript := preload("res://src/Content/MoveRepository.gd")
const RulesRepositoryScript := preload("res://src/Content/RulesRepository.gd")
const ArenaRepositoryScript := preload("res://src/Content/ArenaRepository.gd")
const PresentationBindingRepositoryScript := preload("res://src/Content/PresentationBindingRepository.gd")
const CustomContentPackLoaderScript := preload("res://src/Creator/CustomContentPackLoader.gd")

var wrestlers: Array[Dictionary] = []
var moves: Array[Dictionary] = []
var rulesets: Array[Dictionary] = []
var arenas: Array[Dictionary] = []
var manifests: Array[Dictionary] = []
var manifest: Dictionary = {}
var presentation_bindings: Array[Dictionary] = []
var pose_presets: Array[Dictionary] = []
var impact_cues: Array[Dictionary] = []
var custom_wrestlers: Array[Dictionary] = []
var custom_content_result: Dictionary = {}
var errors: Array[String] = []
var warnings: Array[String] = []
var validation_report = null
var roster_repository = null
var move_repository = null
var rules_repository = null
var arena_repository = null
var presentation_binding_repository = null


func load_base_content() -> bool:
	errors.clear()
	warnings.clear()
	wrestlers.clear()
	moves.clear()
	rulesets.clear()
	arenas.clear()
	manifests.clear()
	manifest.clear()
	presentation_bindings.clear()
	pose_presets.clear()
	impact_cues.clear()
	custom_wrestlers.clear()
	custom_content_result.clear()
	validation_report = ContentValidationReportScript.new()
	_load_manifest("res://data/base_manifest.json")
	_load_collection("res://data/wrestlers", "wrestlers", wrestlers)
	_load_collection("res://data/moves", "moves", moves)
	_load_collection("res://data/rules", "rules", rulesets)
	_load_collection("res://data/arenas", "arenas", arenas)
	_load_file_collection("res://data/presentation/move_presentation_bindings.json", "movePresentationBindings", presentation_bindings)
	_load_file_collection("res://data/presentation/pose_presets.json", "posePresets", pose_presets)
	_load_file_collection("res://data/presentation/impact_cues.json", "impactCues", impact_cues)
	_tag_base_wrestlers()
	_load_local_custom_content()
	_build_repositories()
	errors.append_array(validation_report.errors)
	warnings.append_array(validation_report.warnings)
	return errors.is_empty()


func first_wrestler(id: String) -> Dictionary:
	if roster_repository != null:
		return roster_repository.get_wrestler(id)
	for wrestler: Dictionary in wrestlers:
		if str(wrestler.get("id", "")) == id:
			return wrestler
	return wrestlers[0] if not wrestlers.is_empty() else {}


func first_ruleset(id: String = "standard_singles") -> Dictionary:
	if rules_repository != null:
		return rules_repository.get_ruleset(id)
	for ruleset: Dictionary in rulesets:
		if str(ruleset.get("id", "")) == id:
			return ruleset
	return rulesets[0] if not rulesets.is_empty() else {}


func first_arena(id: String = "foundry_hall") -> Dictionary:
	if arena_repository != null:
		return arena_repository.get_arena(id)
	for arena: Dictionary in arenas:
		if str(arena.get("id", "")) == id:
			return arena
	return arenas[0] if not arenas.is_empty() else {}


func find_move(id: String) -> Dictionary:
	if move_repository != null and move_repository.has_move(id):
		return move_repository.get_move(id)
	for move: Dictionary in moves:
		if str(move.get("id", "")) == id:
			return move
	return {}


func list_wrestlers() -> Array[Dictionary]:
	return roster_repository.list_wrestlers() if roster_repository != null else wrestlers.duplicate(true)


func list_moves() -> Array[Dictionary]:
	return move_repository.list_moves() if move_repository != null else moves.duplicate(true)


func list_rulesets() -> Array[Dictionary]:
	return rules_repository.list_rulesets() if rules_repository != null else rulesets.duplicate(true)


func list_arenas() -> Array[Dictionary]:
	return arena_repository.list_arenas() if arena_repository != null else arenas.duplicate(true)


func content_tools_summary() -> Dictionary:
	return {
		"contentPacks": manifests.size(),
		"wrestlers": wrestlers.size(),
		"customWrestlers": custom_wrestlers.size(),
		"moves": moves.size(),
		"arenas": arenas.size(),
		"rulesets": rulesets.size(),
		"presentationBindings": presentation_bindings.size(),
		"posePresets": pose_presets.size(),
		"impactCues": impact_cues.size(),
		"errors": errors.duplicate(),
		"warnings": warnings.duplicate(),
		"valid": errors.is_empty()
	}


func _load_manifest(path: String) -> void:
	var report = ContentValidationReportScript.new()
	var parsed: Dictionary = _load_json_file(path, report)
	if parsed.is_empty():
		errors.append_array(report.errors)
		return
	_validate_manifest(parsed, report)
	manifest = {
		"schemaVersion": int(parsed.get("schemaVersion", 1)),
		"contentPacks": parsed.get("contentPacks", []).duplicate(true)
	}
	for pack: Dictionary in manifest.get("contentPacks", []):
		manifests.append(pack)
	validation_report = report


func _validate_manifest(data: Dictionary, report) -> void:
	if int(data.get("schemaVersion", 0)) != 1:
		report.add_error("Unsupported content manifest schemaVersion")
	var packs: Array = data.get("contentPacks", [])
	if packs.is_empty():
		report.add_error("Content manifest must include at least one content pack")
	var seen: Dictionary = {}
	for pack in packs:
		if typeof(pack) != TYPE_DICTIONARY:
			report.add_error("Content manifest has a non-object pack entry")
			continue
		var pack_id: String = str(pack.get("id", ""))
		if pack_id.is_empty():
			report.add_error("Content pack is missing id")
		elif seen.has(pack_id):
			report.add_error("Duplicate content pack id: %s" % pack_id)
		seen[pack_id] = true
		for required: String in ["displayName", "version", "schemaVersion", "contentType", "files"]:
			if not pack.has(required):
				report.add_error("Content pack %s missing %s" % [pack_id, required])
	report.set_count("contentPacks", packs.size())


func _load_json_file(path: String, report) -> Dictionary:
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null:
		report.add_error("Cannot read content file: %s" % path)
		return {}
	var parsed = JSON.parse_string(file.get_as_text())
	if typeof(parsed) != TYPE_DICTIONARY:
		report.add_error("Invalid JSON object in: %s" % path)
		return {}
	if int(parsed.get("schemaVersion", 0)) != 1:
		report.add_error("Unsupported schemaVersion in: %s" % path)
		return {}
	return parsed


func _load_file_collection(path: String, key: String, target: Array[Dictionary]) -> void:
	var parsed: Dictionary = _load_json_file(path, validation_report)
	if parsed.is_empty():
		return
	var values = parsed.get(key, [])
	if typeof(values) != TYPE_ARRAY:
		validation_report.add_error("Missing array '%s' in: %s" % [key, path])
		return
	for value in values:
		if typeof(value) == TYPE_DICTIONARY:
			target.append(value)
		else:
			validation_report.add_error("Non-object entry in %s array: %s" % [key, path])


func _load_collection(path: String, key: String, target: Array[Dictionary]) -> void:
	var dir := DirAccess.open(path)
	if dir == null:
		errors.append("Cannot open content directory: %s" % path)
		return

	dir.list_dir_begin()
	var file_name := dir.get_next()
	var file_names: Array[String] = []
	while file_name != "":
		if not dir.current_is_dir() and file_name.ends_with(".json"):
			file_names.append(file_name)
		file_name = dir.get_next()
	dir.list_dir_end()
	file_names.sort()

	for json_file: String in file_names:
		var file_path := "%s/%s" % [path, json_file]
		var file := FileAccess.open(file_path, FileAccess.READ)
		if file == null:
			errors.append("Cannot read content file: %s" % file_path)
			continue
		var parsed = JSON.parse_string(file.get_as_text())
		if typeof(parsed) != TYPE_DICTIONARY:
			errors.append("Invalid JSON object in: %s" % file_path)
			continue
		if int(parsed.get("schemaVersion", 0)) != 1:
			errors.append("Unsupported schemaVersion in: %s" % file_path)
			continue
		var values = parsed.get(key, [])
		if typeof(values) != TYPE_ARRAY:
			errors.append("Missing array '%s' in: %s" % [key, file_path])
			continue
		for value in values:
			if typeof(value) == TYPE_DICTIONARY:
				target.append(value)
			else:
				errors.append("Non-object entry in %s array: %s" % [key, file_path])


func _tag_base_wrestlers() -> void:
	for index in range(wrestlers.size()):
		if not wrestlers[index].has("contentSource"):
			wrestlers[index]["contentSource"] = "base"


func _load_local_custom_content() -> void:
	var custom_loader = CustomContentPackLoaderScript.new()
	custom_content_result = custom_loader.load_valid_wrestlers(self)
	for warning: String in custom_content_result.get("warnings", []):
		warnings.append(warning)
	for error: String in custom_content_result.get("errors", []):
		warnings.append(error)
	for wrestler: Dictionary in custom_content_result.get("wrestlers", []):
		if _has_wrestler_id(str(wrestler.get("id", ""))):
			warnings.append("Skipped local custom wrestler with duplicate id: %s" % wrestler.get("id", ""))
			continue
		custom_wrestlers.append(wrestler)
		wrestlers.append(wrestler)


func _has_wrestler_id(wrestler_id: String) -> bool:
	for wrestler: Dictionary in wrestlers:
		if str(wrestler.get("id", "")) == wrestler_id:
			return true
	return false


func _build_repositories() -> void:
	roster_repository = RosterRepositoryScript.new()
	roster_repository.configure(wrestlers)
	move_repository = MoveRepositoryScript.new()
	move_repository.configure(moves)
	rules_repository = RulesRepositoryScript.new()
	rules_repository.configure(rulesets)
	arena_repository = ArenaRepositoryScript.new()
	arena_repository.configure(arenas)
	presentation_binding_repository = PresentationBindingRepositoryScript.new()
	presentation_binding_repository.configure(presentation_bindings, pose_presets, impact_cues)
	if validation_report != null:
		validation_report.set_count("wrestlers", wrestlers.size())
		validation_report.set_count("customWrestlers", custom_wrestlers.size())
		validation_report.set_count("moves", moves.size())
		validation_report.set_count("rulesets", rulesets.size())
		validation_report.set_count("arenas", arenas.size())
		validation_report.set_count("presentationBindings", presentation_bindings.size())
		validation_report.set_count("posePresets", pose_presets.size())
		validation_report.set_count("impactCues", impact_cues.size())
