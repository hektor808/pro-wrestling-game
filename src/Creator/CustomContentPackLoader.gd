extends RefCounted
class_name CustomContentPackLoader

const WrestlerDraftScript := preload("res://src/Creator/WrestlerDraft.gd")
const WrestlerDraftValidatorScript := preload("res://src/Creator/WrestlerDraftValidator.gd")
const CustomContentPackWriterScript := preload("res://src/Creator/CustomContentPackWriter.gd")

const WRESTLER_FILE: String = "user://content_packs/local_custom/wrestlers/custom_wrestlers.json"

var validator = WrestlerDraftValidatorScript.new()
var writer = CustomContentPackWriterScript.new()


func load_valid_wrestlers(content_database) -> Dictionary:
	writer.ensure_pack()
	var file: FileAccess = FileAccess.open(WRESTLER_FILE, FileAccess.READ)
	var parsed = JSON.parse_string(file.get_as_text()) if file != null else {}
	var warnings: Array[String] = []
	var errors: Array[String] = []
	var valid: Array[Dictionary] = []
	if typeof(parsed) != TYPE_DICTIONARY:
		return { "valid": false, "wrestlers": [], "warnings": [], "errors": ["Invalid local custom wrestler file"] }
	var seen: Dictionary = {}
	for wrestler in parsed.get("wrestlers", []):
		if typeof(wrestler) != TYPE_DICTIONARY:
			warnings.append("Skipped non-object local custom wrestler entry")
			continue
		var draft = WrestlerDraftScript.new()
		var imported: Dictionary = wrestler.duplicate(true)
		imported["contentSource"] = "local_custom"
		draft.set_wrestler(imported, "editing_custom")
		var report: Dictionary = validator.validate(content_database, draft, { "editingId": wrestler.get("id", "") })
		var wrestler_id: String = str(wrestler.get("id", "<missing id>"))
		if seen.has(wrestler_id):
			report["valid"] = false
			var report_errors: Array = report.get("errors", [])
			report_errors.append("duplicate custom wrestler id: %s" % wrestler_id)
			report["errors"] = report_errors
		seen[wrestler_id] = true
		if bool(report.get("valid", false)):
			var saved: Dictionary = wrestler.duplicate(true)
			saved["contentSource"] = "local_custom"
			valid.append(saved)
		else:
			warnings.append("Skipped invalid custom wrestler %s: %s" % [wrestler_id, "; ".join(report.get("errors", []))])
	return { "valid": errors.is_empty(), "wrestlers": valid, "warnings": warnings, "errors": errors }
