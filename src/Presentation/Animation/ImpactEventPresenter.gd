extends RefCounted
class_name ImpactEventPresenter


static func important_impacts(match_state, limit: int = 4) -> Array[Dictionary]:
	var events: Array[Dictionary] = []
	if match_state == null:
		return events
	for event: Dictionary in match_state.event_log.latest(16):
		if ["strike_hit", "move_impact", "submission_tap", "match_end"].has(str(event.get("type", ""))):
			events.append(event)
	events.reverse()
	return events.slice(0, mini(limit, events.size()))
