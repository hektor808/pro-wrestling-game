extends RefCounted
class_name ValidationReportPanel


func lines(report: Dictionary) -> Array[String]:
	var output: Array[String] = ["Validation: %s" % ("PASS" if bool(report.get("valid", false)) else "NEEDS WORK")]
	var errors: Array = report.get("errors", [])
	var warnings: Array = report.get("warnings", [])
	output.append("Errors %s  Warnings %s" % [errors.size(), warnings.size()])
	for index in range(mini(errors.size(), 3)):
		output.append("E: %s" % errors[index])
	for index in range(mini(warnings.size(), 3)):
		output.append("W: %s" % warnings[index])
	return output
