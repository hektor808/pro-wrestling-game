extends RefCounted
class_name MovesetEditorPanel


func lines(preview: Dictionary) -> Array[String]:
	var output: Array[String] = ["Moves"]
	var moves: Array = preview.get("moves", [])
	for index in range(mini(moves.size(), 6)):
		var move: Dictionary = moves[index]
		output.append("- %s" % move.get("name", move.get("id", "")))
	return output
