extends RefCounted
class_name BalanceReportBuilder


static func digest_from_events(match_state) -> Dictionary:
	if match_state == null:
		return {}
	var event_types: Array[String] = match_state.event_types()
	return {
		"seed": match_state.seed,
		"winner": match_state.winner_id,
		"finishType": match_state.finish_type,
		"durationSeconds": match_state.clock.elapsed_seconds,
		"pins": event_types.count("pin_start"),
		"submissions": event_types.count("submission_start"),
		"nearFalls": event_types.count("near_fall"),
		"ropeBreaks": event_types.count("rope_break"),
		"reversals": event_types.count("grapple_reversal") + event_types.count("reversal"),
		"topMoves": _top_moves(match_state)
	}


static func _top_moves(match_state) -> Array[Dictionary]:
	var counts: Dictionary = {}
	for event: Dictionary in match_state.event_log.events:
		var move_id: String = str(event.get("moveId", ""))
		if move_id.is_empty():
			continue
		counts[move_id] = int(counts.get(move_id, 0)) + 1
	var rows: Array[Dictionary] = []
	for move_id in counts.keys():
		rows.append({ "moveId": str(move_id), "count": int(counts[move_id]) })
	rows.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return int(a.get("count", 0)) > int(b.get("count", 0))
	)
	return rows.slice(0, 5)
