extends RefCounted
class_name InputBuffer

var window_frames: int = 8
var retain_invalid_frames: int = 3
var _entries: Dictionary = {}


func _init(buffer_window_frames: int = 8, invalid_retain_frames: int = 3) -> void:
	window_frames = buffer_window_frames
	retain_invalid_frames = invalid_retain_frames


func push(action_id: String, frame: int) -> void:
	_entries[action_id] = {
		"pushedFrame": frame,
		"retainedUntil": frame + window_frames
	}


func consume(action_id: String, frame: int) -> bool:
	if not _entries.has(action_id):
		return false
	var entry: Dictionary = _entries[action_id]
	var pushed_frame: int = int(entry.get("pushedFrame", frame))
	if frame - pushed_frame > window_frames or frame > int(entry.get("retainedUntil", pushed_frame + window_frames)):
		_entries.erase(action_id)
		return false
	_entries.erase(action_id)
	return true


func consume_or_retain(action_id: String, frame: int, valid: bool, may_become_valid: bool = false) -> bool:
	if not _entries.has(action_id):
		return false
	var entry: Dictionary = _entries[action_id]
	var pushed_frame: int = int(entry.get("pushedFrame", frame))
	if frame - pushed_frame > window_frames or frame > int(entry.get("retainedUntil", pushed_frame + window_frames)):
		_entries.erase(action_id)
		return false
	if valid:
		_entries.erase(action_id)
		return true
	if may_become_valid:
		entry["retainedUntil"] = mini(pushed_frame + window_frames, frame + retain_invalid_frames)
		_entries[action_id] = entry
	else:
		_entries.erase(action_id)
	return false


func peek(action_id: String, frame: int) -> bool:
	if not _entries.has(action_id):
		return false
	var entry: Dictionary = _entries[action_id]
	var pushed_frame: int = int(entry.get("pushedFrame", frame))
	if frame - pushed_frame > window_frames or frame > int(entry.get("retainedUntil", pushed_frame + window_frames)):
		_entries.erase(action_id)
		return false
	return true


func clear_expired(frame: int) -> void:
	for action_id: String in _entries.keys():
		var entry: Dictionary = _entries[action_id]
		var pushed_frame: int = int(entry.get("pushedFrame", frame))
		if frame - pushed_frame > window_frames or frame > int(entry.get("retainedUntil", pushed_frame + window_frames)):
			_entries.erase(action_id)


func snapshot() -> Dictionary:
	var result: Dictionary = {}
	for action_id: String in _entries.keys():
		result[action_id] = int(_entries[action_id].get("pushedFrame", 0))
	return result
