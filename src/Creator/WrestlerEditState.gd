extends RefCounted
class_name WrestlerEditState

var current_tab: String = "identity"
var last_message: String = ""
var exported_json: String = ""
var saved_wrestler_id: String = ""


func to_dictionary() -> Dictionary:
	return {
		"currentTab": current_tab,
		"lastMessage": last_message,
		"exportedJson": exported_json,
		"savedWrestlerId": saved_wrestler_id
	}
