extends RefCounted
class_name AppearancePlaceholderPanel


func lines(preview: Dictionary) -> Array[String]:
	var appearance: Dictionary = preview.get("appearance", {})
	return [
		"Appearance Placeholder",
		"Primary %s  Secondary %s" % [appearance.get("primaryColor", ""), appearance.get("secondaryColor", "")],
		"Silhouette %s  Initials %s" % [appearance.get("silhouetteType", "balanced"), appearance.get("initials", "CW")]
	]
