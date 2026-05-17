extends RefCounted
class_name WrestlerDraft

var source: String = "new_custom"
var dirty: bool = false
var wrestler: Dictionary = {}
var validation: Dictionary = { "valid": false, "errors": [], "warnings": [] }


func to_dictionary() -> Dictionary:
	return {
		"source": source,
		"dirty": dirty,
		"wrestler": wrestler.duplicate(true),
		"validation": validation.duplicate(true)
	}


func mark_dirty() -> void:
	dirty = true


func set_wrestler(data: Dictionary, draft_source: String) -> void:
	wrestler = data.duplicate(true)
	source = draft_source
	dirty = false
