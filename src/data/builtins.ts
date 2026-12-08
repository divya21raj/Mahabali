import type { MuscleGroup } from '../types/models.ts';

export interface BuiltinExercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: string;
}

function exercise(id: string, name: string, muscleGroup: MuscleGroup, equipment: string): BuiltinExercise {
  return { id: `builtin_${id}`, name, muscleGroup, equipment };
}

export const BUILTIN_EXERCISES: readonly BuiltinExercise[] = [
  exercise('bench_press', 'Bench Press', 'chest', 'Barbell'),
  exercise('incline_bench_press', 'Incline Bench Press', 'chest', 'Barbell'),
  exercise('decline_bench_press', 'Decline Bench Press', 'chest', 'Barbell'),
  exercise('dumbbell_bench_press', 'Dumbbell Bench Press', 'chest', 'Dumbbell'),
  exercise('incline_dumbbell_press', 'Incline Dumbbell Press', 'chest', 'Dumbbell'),
  exercise('dumbbell_fly', 'Dumbbell Fly', 'chest', 'Dumbbell'),
  exercise('cable_fly', 'Cable Fly', 'chest', 'Cable'),
  exercise('push_up', 'Push-Up', 'chest', 'Bodyweight'),
  exercise('machine_chest_press', 'Machine Chest Press', 'chest', 'Machine'),
  exercise('chest_dip', 'Chest Dip', 'chest', 'Bodyweight'),

  exercise('deadlift', 'Deadlift', 'back', 'Barbell'),
  exercise('pull_up', 'Pull-Up', 'back', 'Bodyweight'),
  exercise('chin_up', 'Chin-Up', 'back', 'Bodyweight'),
  exercise('lat_pulldown', 'Lat Pulldown', 'back', 'Cable'),
  exercise('barbell_row', 'Barbell Row', 'back', 'Barbell'),
  exercise('dumbbell_row', 'Dumbbell Row', 'back', 'Dumbbell'),
  exercise('seated_cable_row', 'Seated Cable Row', 'back', 'Cable'),
  exercise('tbar_row', 'T-Bar Row', 'back', 'Barbell'),
  exercise('face_pull', 'Face Pull', 'back', 'Cable'),
  exercise('straight_arm_pulldown', 'Straight-Arm Pulldown', 'back', 'Cable'),
  exercise('chest_supported_row', 'Chest-Supported Row', 'back', 'Dumbbell'),

  exercise('overhead_press', 'Overhead Press', 'shoulders', 'Barbell'),
  exercise('seated_dumbbell_press', 'Seated Dumbbell Press', 'shoulders', 'Dumbbell'),
  exercise('arnold_press', 'Arnold Press', 'shoulders', 'Dumbbell'),
  exercise('lateral_raise', 'Lateral Raise', 'shoulders', 'Dumbbell'),
  exercise('front_raise', 'Front Raise', 'shoulders', 'Dumbbell'),
  exercise('rear_delt_fly', 'Rear Delt Fly', 'shoulders', 'Dumbbell'),
  exercise('upright_row', 'Upright Row', 'shoulders', 'Barbell'),
  exercise('machine_shoulder_press', 'Machine Shoulder Press', 'shoulders', 'Machine'),

  exercise('barbell_curl', 'Barbell Curl', 'biceps', 'Barbell'),
  exercise('dumbbell_curl', 'Dumbbell Curl', 'biceps', 'Dumbbell'),
  exercise('hammer_curl', 'Hammer Curl', 'biceps', 'Dumbbell'),
  exercise('incline_dumbbell_curl', 'Incline Dumbbell Curl', 'biceps', 'Dumbbell'),
  exercise('preacher_curl', 'Preacher Curl', 'biceps', 'Barbell'),
  exercise('cable_curl', 'Cable Curl', 'biceps', 'Cable'),
  exercise('concentration_curl', 'Concentration Curl', 'biceps', 'Dumbbell'),

  exercise('triceps_pushdown', 'Triceps Pushdown', 'triceps', 'Cable'),
  exercise('overhead_triceps_extension', 'Overhead Triceps Extension', 'triceps', 'Dumbbell'),
  exercise('skull_crusher', 'Skull Crusher', 'triceps', 'Barbell'),
  exercise('close_grip_bench', 'Close-Grip Bench Press', 'triceps', 'Barbell'),
  exercise('bench_dip', 'Bench Dip', 'triceps', 'Bodyweight'),
  exercise('triceps_kickback', 'Triceps Kickback', 'triceps', 'Dumbbell'),

  exercise('back_squat', 'Back Squat', 'legs', 'Barbell'),
  exercise('front_squat', 'Front Squat', 'legs', 'Barbell'),
  exercise('goblet_squat', 'Goblet Squat', 'legs', 'Dumbbell'),
  exercise('leg_press', 'Leg Press', 'legs', 'Machine'),
  exercise('walking_lunge', 'Walking Lunge', 'legs', 'Dumbbell'),
  exercise('bulgarian_split_squat', 'Bulgarian Split Squat', 'legs', 'Dumbbell'),
  exercise('leg_extension', 'Leg Extension', 'legs', 'Machine'),
  exercise('leg_curl', 'Leg Curl', 'legs', 'Machine'),
  exercise('standing_calf_raise', 'Standing Calf Raise', 'legs', 'Machine'),
  exercise('seated_calf_raise', 'Seated Calf Raise', 'legs', 'Machine'),
  exercise('romanian_deadlift', 'Romanian Deadlift', 'legs', 'Barbell'),
  exercise('hack_squat', 'Hack Squat', 'legs', 'Machine'),

  exercise('hip_thrust', 'Hip Thrust', 'glutes', 'Barbell'),
  exercise('glute_bridge', 'Glute Bridge', 'glutes', 'Bodyweight'),
  exercise('cable_pull_through', 'Cable Pull-Through', 'glutes', 'Cable'),
  exercise('step_up', 'Step-Up', 'glutes', 'Dumbbell'),
  exercise('hip_abduction', 'Hip Abduction', 'glutes', 'Machine'),

  exercise('plank', 'Plank', 'core', 'Bodyweight'),
  exercise('hanging_leg_raise', 'Hanging Leg Raise', 'core', 'Bodyweight'),
  exercise('cable_crunch', 'Cable Crunch', 'core', 'Cable'),
  exercise('ab_wheel', 'Ab Wheel Rollout', 'core', 'Bodyweight'),
  exercise('dead_bug', 'Dead Bug', 'core', 'Bodyweight'),
  exercise('russian_twist', 'Russian Twist', 'core', 'Bodyweight'),
  exercise('pallof_press', 'Pallof Press', 'core', 'Cable'),

  exercise('farmers_carry', "Farmer's Carry", 'other', 'Dumbbell'),
  exercise('barbell_shrug', 'Barbell Shrug', 'other', 'Barbell'),
  exercise('wrist_curl', 'Wrist Curl', 'other', 'Dumbbell'),
  exercise('back_extension', 'Back Extension', 'other', 'Bodyweight'),
];
