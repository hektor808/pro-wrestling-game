extends RefCounted
class_name AiAction


static func make(id: String, category: String, base_utility: float, risk: float, stamina_budget: float) -> Dictionary:
	return {
		"id": id,
		"category": category,
		"baseUtility": base_utility,
		"risk": risk,
		"staminaBudget": stamina_budget
	}
