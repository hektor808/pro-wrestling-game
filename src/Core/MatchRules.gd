extends RefCounted
class_name MatchRules

var id: String = "standard_singles"
var display_name: String = "Standard Singles"
var win_by_pinfall: bool = true
var win_by_submission: bool = true
var win_by_count_out: bool = true
var rope_breaks: bool = true
var disqualifications: bool = true
var time_limit_seconds: int = 1200
var ring_out_count: int = 20
var referee_strictness: int = 65
var allow_dirty_tactics: bool = false
var allow_weapons: bool = false
var match_type: String = "standard_singles"


static func from_dictionary(data: Dictionary) -> MatchRules:
	var rules := MatchRules.new()
	rules.id = str(data.get("id", rules.id))
	rules.display_name = str(data.get("displayName", rules.display_name))
	rules.match_type = str(data.get("matchType", rules.match_type))
	rules.win_by_pinfall = bool(data.get("winByPinfall", rules.win_by_pinfall))
	rules.win_by_submission = bool(data.get("winBySubmission", rules.win_by_submission))
	rules.win_by_count_out = bool(data.get("winByCountOut", rules.win_by_count_out))
	rules.rope_breaks = bool(data.get("ropeBreaks", rules.rope_breaks))
	rules.disqualifications = bool(data.get("disqualifications", rules.disqualifications))
	rules.time_limit_seconds = int(data.get("timeLimitSeconds", rules.time_limit_seconds))
	rules.ring_out_count = int(data.get("ringOutCount", rules.ring_out_count))
	rules.referee_strictness = int(data.get("refereeStrictness", rules.referee_strictness))
	rules.allow_dirty_tactics = bool(data.get("allowDirtyTactics", rules.allow_dirty_tactics))
	rules.allow_weapons = bool(data.get("allowWeapons", rules.allow_weapons))
	return rules


func to_dictionary() -> Dictionary:
	return {
		"id": id,
		"displayName": display_name,
		"matchType": match_type,
		"winByPinfall": win_by_pinfall,
		"winBySubmission": win_by_submission,
		"winByCountOut": win_by_count_out,
		"ropeBreaks": rope_breaks,
		"disqualifications": disqualifications,
		"timeLimitSeconds": time_limit_seconds,
		"ringOutCount": ring_out_count,
		"refereeStrictness": referee_strictness,
		"allowDirtyTactics": allow_dirty_tactics,
		"allowWeapons": allow_weapons
	}
