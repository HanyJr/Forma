// Plain-language muscle guide for beginners: where it is, what it does, why it matters.
import type { Group } from './exercises';

export interface MuscleInfo { where: string; job: string; look: string }

export const MUSCLE_INFO: Record<Group, MuscleInfo> = {
  chest: { where: 'Front of your upper body, under the collarbones.', job: 'Pushes your arms forward and together — like pushing a door open.', look: 'A fuller, broader chest that fills out a T-shirt.' },
  back: { where: 'The big muscles across your back, from the armpits down to the middle (lats) and between the shoulder blades.', job: 'Pulls your arms down and back — like climbing or rowing a boat.', look: 'A wider back (the V-shape) and better, straighter posture.' },
  frontDelts: { where: 'The front of your shoulders.', job: 'Lifts your arms forward and overhead.', look: 'Rounder shoulders from the front. Pressing exercises already train them a lot.' },
  sideDelts: { where: 'The outside of your shoulders.', job: 'Lifts your arms out to the sides.', look: 'Wider shoulders — the biggest single change for a broad-looking upper body.' },
  rearDelts: { where: 'The back of your shoulders.', job: 'Pulls your arms back and out — like pulling a rope apart.', look: 'Pulls rounded shoulders back and makes the shoulder look full from every side.' },
  biceps: { where: 'The front of your upper arm.', job: 'Bends your elbow — lifting a bag towards you.', look: 'Bigger-looking arms from the front.' },
  triceps: { where: 'The back of your upper arm — about two thirds of your arm size.', job: 'Straightens your elbow — pushing yourself up off the floor.', look: 'The main way to make your arms look bigger.' },
  quads: { where: 'The front of your thighs.', job: 'Straightens your knee — standing up from a chair or a squat.', look: 'Stronger, fuller legs from the front.' },
  hamstrings: { where: 'The back of your thighs.', job: 'Bends your knee and pulls your hips forward when you stand up from bending over.', look: 'Thicker legs from the side and healthier knees.' },
  glutes: { where: 'Your bum — the biggest muscle in the body.', job: 'Pushes your hips forward and powers standing, climbing stairs and jumping.', look: 'A stronger lower body and a healthier lower back.' },
  calves: { where: 'The back of your lower legs.', job: 'Push you up onto your toes — every step you walk.', look: 'Lower legs that match the rest of your body.' },
  abs: { where: 'The front of your belly (your core).', job: 'Keeps your middle stiff so your spine stays safe when you lift.', look: 'A stronger core; visible abs come later from lower body fat.' },
};
