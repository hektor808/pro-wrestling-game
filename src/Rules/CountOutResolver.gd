extends RefCounted
class_name CountOutResolver


static func check_count_out(match_state: MatchState) -> Dictionary:
	if not match_state.match_active:
		return { "active": false, "reason": "match_not_active" }
	if not match_state.rules.win_by_count_out:
		return { "active": false, "reason": "count_out_disabled" }
	if match_state.outside_ring_state.is_empty():
		return { "active": false, "reason": "no_outside_ring_state" }
	return { "active": false, "reason": "outside_ring_not_implemented", "debug": match_state.outside_ring_state.duplicate(true) }
