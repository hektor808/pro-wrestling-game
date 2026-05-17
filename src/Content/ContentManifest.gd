extends RefCounted
class_name ContentManifest

const EXPECTED_SCHEMA_VERSION: int = 1


static func from_dictionary(data: Dictionary) -> Dictionary:
	var packs: Array = data.get("contentPacks", [])
	return {
		"schemaVersion": int(data.get("schemaVersion", EXPECTED_SCHEMA_VERSION)),
		"contentPacks": packs.duplicate(true)
	}


static func validate(data: Dictionary, report: ContentValidationReport) -> void:
	if int(data.get("schemaVersion", 0)) != EXPECTED_SCHEMA_VERSION:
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


static func pack_names(data: Dictionary) -> Array[String]:
	var names: Array[String] = []
	for pack: Dictionary in data.get("contentPacks", []):
		names.append(str(pack.get("displayName", pack.get("id", ""))))
	return names
