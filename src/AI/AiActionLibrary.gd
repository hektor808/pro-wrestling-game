extends RefCounted
class_name AiActionLibrary

const AiActionScript := preload("res://src/AI/AiAction.gd")


static func all_actions() -> Array[Dictionary]:
	var actions: Array[Dictionary] = []
	actions.append(AiActionScript.make("no_op", "system", -999.0, 0.0, 0.0))
	actions.append(AiActionScript.make("approach", "movement", 14.0, 2.0, 1.2))
	actions.append(AiActionScript.make("back_away", "movement", 10.0, 2.0, 1.0))
	actions.append(AiActionScript.make("circle", "movement", 8.0, 3.0, 1.2))
	actions.append(AiActionScript.make("reposition_center", "movement", 9.0, 2.0, 1.0))
	actions.append(AiActionScript.make("move_toward_rope", "movement", 6.0, 2.0, 1.0))
	actions.append(AiActionScript.make("recover_space", "psychology", 8.0, 1.0, -3.0))
	actions.append(AiActionScript.make("light_strike", "combat", 28.0, 10.0, 7.0))
	actions.append(AiActionScript.make("heavy_strike", "combat", 28.0, 18.0, 13.0))
	actions.append(AiActionScript.make("initiate_grapple", "combat", 9.0, 12.0, 8.0))
	actions.append(AiActionScript.make("weak_grapple_move", "combat", 29.0, 12.0, 10.0))
	actions.append(AiActionScript.make("medium_grapple_move", "combat", 30.0, 20.0, 18.0))
	actions.append(AiActionScript.make("strong_grapple_move", "combat", 21.0, 32.0, 28.0))
	actions.append(AiActionScript.make("signature_move", "combat", 18.0, 28.0, 26.0))
	actions.append(AiActionScript.make("finisher_move", "combat", 10.0, 38.0, 34.0))
	actions.append(AiActionScript.make("submission_move", "combat", 18.0, 24.0, 20.0))
	actions.append(AiActionScript.make("attempt_pin", "referee", 6.0, 4.0, 2.0))
	actions.append(AiActionScript.make("attempt_submission", "referee", 10.0, 18.0, 16.0))
	actions.append(AiActionScript.make("taunt", "psychology", 6.0, 18.0, 1.0))
	actions.append(AiActionScript.make("recover_stamina", "psychology", 8.0, 1.0, -4.0))
	actions.append(AiActionScript.make("guard", "defensive", 7.0, 1.0, -1.0))
	return actions
