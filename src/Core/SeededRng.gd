extends RefCounted
class_name SeededRng

const UINT32_MASK: int = 0xffffffff
const UINT32_SIZE: float = 4294967296.0

var _state: int = 1


func _init(seed_value: int = 1) -> void:
	_state = seed_value & UINT32_MASK


func next_uint32() -> int:
	_state = (1664525 * _state + 1013904223) & UINT32_MASK
	return _state


func next_float() -> float:
	return float(next_uint32()) / UINT32_SIZE


func range_float(minimum: float, maximum: float) -> float:
	return minimum + (maximum - minimum) * next_float()


func pick_index(size: int) -> int:
	if size <= 0:
		push_error("SeededRng.pick_index requires a positive size.")
		return 0
	return int(floor(next_float() * float(size)))


func get_state() -> int:
	return _state
