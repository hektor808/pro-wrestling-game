extends RefCounted
class_name AiPersonalityModel


static func style_modifier(action_id: String, style: String) -> float:
	var table: Dictionary = {
		"brawler": { "light_strike": 22.0, "heavy_strike": 18.0, "weak_grapple_move": -8.0 },
		"technician": { "initiate_grapple": 14.0, "weak_grapple_move": 14.0, "medium_grapple_move": 16.0, "attempt_submission": 12.0, "submission_move": 16.0, "heavy_strike": -8.0 },
		"powerhouse": { "strong_grapple_move": 26.0, "medium_grapple_move": 12.0, "initiate_grapple": 10.0, "light_strike": -3.0 },
		"highFlyer": { "approach": 4.0, "circle": 12.0, "light_strike": 8.0, "strong_grapple_move": -8.0 },
		"shooter": { "initiate_grapple": 12.0, "attempt_submission": 22.0, "submission_move": 24.0, "weak_grapple_move": 10.0 },
		"trickster": { "taunt": 12.0, "circle": 10.0, "light_strike": 8.0, "recover_space": 7.0 },
		"underdog": { "recover_space": 10.0, "guard": 8.0, "light_strike": 8.0, "attempt_pin": 10.0 },
		"allRounder": { "medium_grapple_move": 10.0, "signature_move": 8.0, "initiate_grapple": 8.0 }
	}
	var modifiers: Dictionary = table.get(style, {})
	return float(modifiers.get(action_id, 0.0))


static func risk_tolerance(wrestler) -> float:
	return float(wrestler.definition.get("aiPersonality", {}).get("riskTolerance", 50.0))


static func finish_urgency(wrestler) -> float:
	return float(wrestler.definition.get("aiPersonality", {}).get("finishUrgency", 50.0))
