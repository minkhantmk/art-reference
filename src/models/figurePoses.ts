import { REST_POSE, decodePose, type Pose } from './figurePose'

/**
 * Starter poses for the figure. Angles are degrees about each joint's own
 * axes (see figurePose.ts); left sides were made from the right with the
 * figure's own mirror, so they match exactly.
 */
export const FIGURE_POSES: { name: string; pose: Pose }[] = [
  { name: 'Rest (A-pose)', pose: REST_POSE },
  { name: 'Standing', pose: decodePose('upperarm_r:-4,0,36;lowerarm_r:12,0,0;upperarm_l:-4,0,-36;lowerarm_l:12,0,0') },
  { name: 'Contrapposto', pose: decodePose('pelvis:0,0,-6;thigh_r:0,0,6;spine_01:0,0,6;spine_02:0,0,4;neck_01:0,0,-3;head:0,-8,-3;upperarm_r:-4,0,36;lowerarm_r:10,0,0;thigh_l:-12,0,4;calf_l:22,0,0;foot_l:10,0,0;upperarm_l:8,0,-33;lowerarm_l:25,0,0') },
  { name: 'Walking', pose: decodePose('thigh_r:15,0,0;calf_r:25,0,0;foot_r:15,0,0;upperarm_r:20,0,36;lowerarm_r:20,0,0;spine_01:5,0,0;spine_02:0,-6,0;thigh_l:-25,0,0;calf_l:10,0,0;upperarm_l:-20,0,-36;lowerarm_l:10,0,0') },
  { name: 'Reaching up', pose: decodePose('upperarm_r:0,0,-115;lowerarm_r:10,0,0;spine_02:0,0,-6;head:-15,0,0;upperarm_l:-4,0,-36;lowerarm_l:12,0,0') },
  { name: 'Looking back', pose: decodePose('spine_01:0,15,0;spine_02:0,15,0;neck_01:0,20,0;head:0,25,-5;upperarm_r:-4,0,36;lowerarm_r:12,0,0;upperarm_l:-4,0,-36;lowerarm_l:12,0,0') },
  { name: 'Crouching', pose: decodePose('thigh_r:-115,0,-8;calf_r:135,0,0;foot_r:-15,0,0;spine_01:30,0,0;spine_02:10,0,0;upperarm_r:50,0,30;lowerarm_r:40,0,0;head:-25,0,0;thigh_l:-115,0,8;calf_l:135,0,0;foot_l:-15,0,0;upperarm_l:50,0,-30;lowerarm_l:40,0,0') },
  { name: 'Kneeling', pose: decodePose('thigh_r:5,0,0;calf_r:95,0,0;foot_r:40,0,0;upperarm_r:-4,0,36;lowerarm_r:12,0,0;thigh_l:-85,0,0;calf_l:90,0,0;upperarm_l:30,0,-30;lowerarm_l:50,0,0') },
  { name: 'Seated, leaning back', pose: decodePose('thigh_r:-115,0,4;calf_r:120,0,0;spine_01:-10,0,0;spine_02:10,0,0;upperarm_r:-30,0,30;lowerarm_r:10,0,0;thigh_l:-100,0,-10;calf_l:90,0,0;upperarm_l:-30,0,-30;lowerarm_l:10,0,0') },
]
