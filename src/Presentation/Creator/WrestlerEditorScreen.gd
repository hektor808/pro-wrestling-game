extends RefCounted
class_name WrestlerEditorScreen


func header_lines(preview: Dictionary, message: String) -> Array[String]:
	return [
		"Creator Mode",
		"Wrestler Editor",
		"",
		"%s \"%s\"  [%s]" % [preview.get("name", ""), preview.get("nickname", ""), preview.get("id", "")],
		message
	]
