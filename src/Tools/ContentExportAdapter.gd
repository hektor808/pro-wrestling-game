extends RefCounted
class_name ContentExportAdapter


static func export_wrestler_json(content_database, wrestler_id: String) -> Dictionary:
	if content_database == null:
		return { "ok": false, "reason": "missing_content_database", "json": "" }
	var wrestler: Dictionary = content_database.first_wrestler(wrestler_id)
	if wrestler.is_empty() or str(wrestler.get("id", "")) != wrestler_id:
		return { "ok": false, "reason": "unknown_wrestler", "json": "" }
	var payload: Dictionary = { "schemaVersion": 1 }
	for key in wrestler.keys():
		payload[key] = wrestler[key]
	return {
		"ok": true,
		"reason": "exported",
		"wrestlerId": wrestler_id,
		"json": JSON.stringify(payload, "\t")
	}
