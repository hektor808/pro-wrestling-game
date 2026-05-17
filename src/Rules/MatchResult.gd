extends RefCounted
class_name MatchResult

var winner_id: String = ""
var loser_id: String = ""
var is_draw: bool = false
var finish_type: String = ""
var finish_move_id: String = ""
var finish_frame: int = 0
var finish_time_seconds: float = 0.0
var finish_message: String = ""
var event_log_digest: Array[String] = []
var stats_snapshot: Array[Dictionary] = []


func to_dictionary() -> Dictionary:
	return {
		"winnerId": winner_id,
		"loserId": loser_id,
		"isDraw": is_draw,
		"finishType": finish_type,
		"finishMoveId": finish_move_id,
		"finishFrame": finish_frame,
		"finishTimeSeconds": finish_time_seconds,
		"finishMessage": finish_message,
		"eventLogDigest": event_log_digest.duplicate(),
		"statsSnapshot": stats_snapshot.duplicate(true)
	}
