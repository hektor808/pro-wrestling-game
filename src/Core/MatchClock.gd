extends RefCounted
class_name MatchClock

const FIXED_DELTA: float = 1.0 / 60.0

var frame: int = 0
var elapsed_seconds: float = 0.0
var paused: bool = false


func step(frames: int = 1) -> void:
	if paused:
		return
	frame += frames
	elapsed_seconds = float(frame) * FIXED_DELTA


func reset() -> void:
	frame = 0
	elapsed_seconds = 0.0
	paused = false


func match_stage() -> String:
	if elapsed_seconds >= 600.0:
		return "late"
	if elapsed_seconds >= 240.0:
		return "mid"
	return "early"
