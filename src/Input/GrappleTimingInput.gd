extends RefCounted
class_name GrappleTimingInput


static func quality_from_window(window_start_frame: int, perfect_frame: int, window_end_frame: int, input_frame: int) -> float:
	if window_start_frame == perfect_frame and perfect_frame == window_end_frame:
		return 1.0 if input_frame == perfect_frame else 0.0
	if input_frame < mini(window_start_frame, window_end_frame) or input_frame > maxi(window_start_frame, window_end_frame):
		return 0.0
	var early_span: float = maxf(1.0, float(perfect_frame - window_start_frame))
	var late_span: float = maxf(1.0, float(window_end_frame - perfect_frame))
	var distance: float = absf(float(perfect_frame - input_frame)) / early_span if input_frame <= perfect_frame else absf(float(input_frame - perfect_frame)) / late_span
	return snappedf(clampf(1.0 - distance, 0.0, 1.0), 0.001)
