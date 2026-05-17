extends RefCounted
class_name CustomContentPackWriter

const WrestlerDraftValidatorScript := preload("res://src/Creator/WrestlerDraftValidator.gd")

const PACK_DIR: String = "user://content_packs/local_custom"
const WRESTLER_FILE: String = "user://content_packs/local_custom/wrestlers/custom_wrestlers.json"
const MANIFEST_FILE: String = "user://content_packs/local_custom/manifest.json"

var validator = WrestlerDraftValidatorScript.new()


func ensure_pack() -> Dictionary:
	var user_dir: DirAccess = DirAccess.open("user://")
	if user_dir != null:
		user_dir.make_dir_recursive("content_packs/local_custom/wrestlers")
	if not FileAccess.file_exists(MANIFEST_FILE):
		_write_json(MANIFEST_FILE, _manifest())
	if not FileAccess.file_exists(WRESTLER_FILE):
		_write_json(WRESTLER_FILE, { "schemaVersion": 1, "wrestlers": [] })
	return { "packDir": PACK_DIR, "manifestPath": MANIFEST_FILE, "wrestlersPath": WRESTLER_FILE }


func save(content_database, draft, editing_id: String = "") -> Dictionary:
	ensure_pack()
	var report: Dictionary = validator.validate(content_database, draft, { "editingId": editing_id })
	if not bool(report.get("valid", false)):
		return { "ok": false, "errors": report.get("errors", []), "warnings": report.get("warnings", []) }
	var file_data: Dictionary = _read_wrestlers()
	var wrestlers: Array = file_data.get("wrestlers", [])
	var wrestler_id: String = str(draft.wrestler.get("id", ""))
	for index in range(wrestlers.size()):
		if str(wrestlers[index].get("id", "")) == wrestler_id and editing_id != wrestler_id:
			return { "ok": false, "errors": ["custom wrestler id already exists: %s" % wrestler_id], "warnings": report.get("warnings", []) }
	var saved: Dictionary = draft.wrestler.duplicate(true)
	saved["contentSource"] = "local_custom"
	var replaced: bool = false
	for index in range(wrestlers.size()):
		if str(wrestlers[index].get("id", "")) == wrestler_id:
			wrestlers[index] = saved
			replaced = true
	if not replaced:
		wrestlers.append(saved)
	file_data["wrestlers"] = wrestlers
	_write_json(WRESTLER_FILE, file_data)
	draft.dirty = false
	draft.source = "editing_custom"
	return { "ok": true, "errors": [], "warnings": report.get("warnings", []), "wrestler": saved }


func _read_wrestlers() -> Dictionary:
	if not FileAccess.file_exists(WRESTLER_FILE):
		return { "schemaVersion": 1, "wrestlers": [] }
	var file: FileAccess = FileAccess.open(WRESTLER_FILE, FileAccess.READ)
	var parsed = JSON.parse_string(file.get_as_text())
	if typeof(parsed) != TYPE_DICTIONARY:
		return { "schemaVersion": 1, "wrestlers": [] }
	if typeof(parsed.get("wrestlers", [])) != TYPE_ARRAY:
		return { "schemaVersion": 1, "wrestlers": [] }
	return parsed


func _write_json(path: String, data: Dictionary) -> void:
	var temp_path: String = "%s.tmp" % path
	var file: FileAccess = FileAccess.open(temp_path, FileAccess.WRITE)
	file.store_string(JSON.stringify(data, "\t"))
	file = null
	if FileAccess.file_exists(path):
		DirAccess.remove_absolute(path)
	DirAccess.rename_absolute(temp_path, path)


func _manifest() -> Dictionary:
	return {
		"id": "local_custom",
		"displayName": "Local Custom Content",
		"version": "0.1.0",
		"schemaVersion": 1,
		"author": "Local Player",
		"description": "User-created fictional wrestlers saved outside base content.",
		"contentType": "local_custom",
		"dependencies": ["ringcraft_base"],
		"loadOrder": 100,
		"files": { "wrestlers": ["wrestlers/custom_wrestlers.json"] }
	}
