extends RefCounted
class_name ContentPackLoader


static func load_json(path: String, report: ContentValidationReport) -> Dictionary:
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


static func load_collection_file(path: String, key: String, target: Array[Dictionary], report: ContentValidationReport) -> void:
	var parsed: Dictionary = load_json(path, report)
	if parsed.is_empty():
		return
	var values = parsed.get(key, [])
	if typeof(values) != TYPE_ARRAY:
		report.add_error("Missing array '%s' in: %s" % [key, path])
		return
	for value in values:
		if typeof(value) == TYPE_DICTIONARY:
			target.append(value)
		else:
			report.add_error("Non-object entry in %s array: %s" % [key, path])
