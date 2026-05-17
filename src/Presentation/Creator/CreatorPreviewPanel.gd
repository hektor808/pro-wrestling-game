extends RefCounted
class_name CreatorPreviewPanel


func lines(preview: Dictionary) -> Array[String]:
	return [
		"Preview",
		"%s \"%s\"" % [preview.get("name", ""), preview.get("nickname", "")],
		"%s | %s | %s" % [preview.get("style", ""), preview.get("alignment", ""), preview.get("id", "")],
		"Poses: %s" % ", ".join(preview.get("poses", []))
	]
