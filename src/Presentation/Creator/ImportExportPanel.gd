extends RefCounted
class_name ImportExportPanel


func lines(exported_json: String) -> Array[String]:
	return [
		"Import / Export",
		"Export preview chars: %s" % exported_json.length(),
		"Import paste/path UI is planned; JSON validation path exists in tools and runtime adapters."
	]
