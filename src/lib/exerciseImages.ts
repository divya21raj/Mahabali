import type { MuscleGroup } from '../types/models.ts';

/**
 * Each built-in exercise has its own illustration so a barbell lift is not
 * shown with dumbbells, and a different movement is not reused.
 * Custom exercises fall back to a picture for their muscle group.
 */
const BY_ID: Record<string, string> = {
  builtin_bench_press: 'exercise-bench-press.png',
  builtin_incline_bench_press: 'exercise-incline-press.png',
  builtin_decline_bench_press: 'exercise-decline-bench.png',
  builtin_dumbbell_bench_press: 'exercise-dumbbell-press.png',
  builtin_incline_dumbbell_press: 'exercise-incline-dumbbell.png',
  builtin_dumbbell_fly: 'exercise-fly.png',
  builtin_cable_fly: 'exercise-cable-fly.png',
  builtin_push_up: 'exercise-push-up.png',
  builtin_machine_chest_press: 'exercise-machine-chest.png',
  builtin_chest_dip: 'exercise-dip.png',

  builtin_deadlift: 'exercise-deadlift.png',
  builtin_pull_up: 'exercise-pull-up.png',
  builtin_chin_up: 'exercise-chin-up.png',
  builtin_lat_pulldown: 'exercise-lat-pulldown.png',
  builtin_barbell_row: 'exercise-row.png',
  builtin_dumbbell_row: 'exercise-dumbbell-row.png',
  builtin_seated_cable_row: 'exercise-cable-row.png',
  builtin_tbar_row: 'exercise-tbar-row.png',
  builtin_face_pull: 'exercise-face-pull.png',
  builtin_straight_arm_pulldown: 'exercise-straight-arm-pulldown.png',
  builtin_chest_supported_row: 'exercise-chest-supported-row.png',

  builtin_overhead_press: 'exercise-overhead-press.png',
  builtin_seated_dumbbell_press: 'exercise-seated-dumbbell-press.png',
  builtin_arnold_press: 'exercise-arnold-press.png',
  builtin_lateral_raise: 'exercise-lateral-raise.png',
  builtin_front_raise: 'exercise-front-raise.png',
  builtin_rear_delt_fly: 'exercise-rear-delt.png',
  builtin_upright_row: 'exercise-upright-row.png',
  builtin_machine_shoulder_press: 'exercise-machine-shoulder.png',

  builtin_barbell_curl: 'exercise-barbell-curl.png',
  builtin_dumbbell_curl: 'exercise-curl.png',
  builtin_hammer_curl: 'exercise-hammer-curl.png',
  builtin_incline_dumbbell_curl: 'exercise-incline-curl.png',
  builtin_preacher_curl: 'exercise-preacher-curl.png',
  builtin_cable_curl: 'exercise-cable-curl.png',
  builtin_concentration_curl: 'exercise-concentration-curl.png',

  builtin_triceps_pushdown: 'exercise-triceps.png',
  builtin_overhead_triceps_extension: 'exercise-overhead-triceps.png',
  builtin_skull_crusher: 'exercise-skull-crusher.png',
  builtin_close_grip_bench: 'exercise-close-grip-bench.png',
  builtin_bench_dip: 'exercise-bench-dip.png',
  builtin_triceps_kickback: 'exercise-kickback.png',

  builtin_back_squat: 'exercise-squat.png',
  builtin_front_squat: 'exercise-front-squat.png',
  builtin_goblet_squat: 'exercise-goblet-squat.png',
  builtin_leg_press: 'exercise-leg-press.png',
  builtin_walking_lunge: 'exercise-lunge.png',
  builtin_bulgarian_split_squat: 'exercise-bulgarian-split.png',
  builtin_leg_extension: 'exercise-leg-extension.png',
  builtin_leg_curl: 'exercise-leg-curl.png',
  builtin_standing_calf_raise: 'exercise-calf-raise.png',
  builtin_seated_calf_raise: 'exercise-seated-calf.png',
  builtin_romanian_deadlift: 'exercise-romanian-deadlift.png',
  builtin_hack_squat: 'exercise-hack-squat.png',

  builtin_hip_thrust: 'exercise-hip-thrust.png',
  builtin_glute_bridge: 'exercise-glute-bridge.png',
  builtin_cable_pull_through: 'exercise-pull-through.png',
  builtin_step_up: 'exercise-step-up.png',
  builtin_hip_abduction: 'exercise-hip-abduction.png',

  builtin_plank: 'exercise-plank.png',
  builtin_hanging_leg_raise: 'exercise-hanging-leg-raise.png',
  builtin_cable_crunch: 'exercise-crunch.png',
  builtin_ab_wheel: 'exercise-ab-wheel.png',
  builtin_dead_bug: 'exercise-dead-bug.png',
  builtin_russian_twist: 'exercise-russian-twist.png',
  builtin_pallof_press: 'exercise-pallof-press.png',

  builtin_farmers_carry: 'exercise-farmers-carry.png',
  builtin_barbell_shrug: 'exercise-shrug.png',
  builtin_wrist_curl: 'exercise-wrist-curl.png',
  builtin_back_extension: 'exercise-back-extension.png',
};

const BY_MUSCLE: Record<MuscleGroup, string> = {
  chest: 'exercise-bench-press.png',
  back: 'exercise-row.png',
  shoulders: 'exercise-overhead-press.png',
  biceps: 'exercise-curl.png',
  triceps: 'exercise-triceps.png',
  legs: 'exercise-squat.png',
  glutes: 'exercise-hip-thrust.png',
  core: 'exercise-plank.png',
  other: 'exercise-shrug.png',
};

export function exerciseImageSrc(exercise: { id: string; muscleGroup: MuscleGroup }): string {
  const file = BY_ID[exercise.id] ?? BY_MUSCLE[exercise.muscleGroup];
  return `${import.meta.env.BASE_URL}exercises/${file}`;
}
