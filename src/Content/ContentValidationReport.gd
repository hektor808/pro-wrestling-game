extends RefCounted
class_name ContentValidationReport

var errors: Array[String] = []
var warnings: Array[String] = []
var counts: Dictionary = {}


func add_error(message: String) -> void:
	errors.append(message)


func add_warning(message: String) -> void:
	warnings.append(message)


func set_count(key: String, value: int) -> void:
	counts[key] = value


func is_valid() -> bool:
	return errors.is_empty()


func to_dictionary() -> Dictionary:
	return {
		"valid": is_valid(),
		"errors": errors.duplicate(),
		"warnings": warnings.duplicate(),
		"counts": counts.duplicate(true)
	}


func summary_line() -> String:
	return "Content valid: %s | errors %d | warnings %d" % ["yes" if is_valid() else "no", errors.size(), warnings.size()]
