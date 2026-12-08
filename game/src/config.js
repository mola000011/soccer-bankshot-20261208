// Bank Shot FC tuning: arena geometry, teams, kits and match rules in one place.
export const VIEW = { w: 1280, h: 720 };
export const PITCH = { x: 96, y: 128, w: 1088, h: 500 };
export const GOAL = { mouthTop: 318, mouthBottom: 438, depth: 46 };
export const MATCH_SECONDS = 120;
export const PLAYER_R = 16;
export const BALL_R = 11;

export const TEAMS = [
  {
    name: 'YOU', short: 'YOU', attack: 1,
    kit: '#12d6c3', kitDark: '#078a7d', trim: '#eafffb', keeper: '#ffd23f',
    // 5v5 formation anchors as pitch fractions: keeper, two backs, pivot, striker.
    formation: [[0.045, 0.5], [0.24, 0.24], [0.24, 0.76], [0.42, 0.5], [0.62, 0.5]],
    numbers: [1, 4, 5, 8, 9],
  },
  {
    name: 'CPU', short: 'CPU', attack: -1,
    kit: '#ff4f8b', kitDark: '#b81e55', trim: '#fff0f6', keeper: '#7c5cff',
    formation: [[0.955, 0.5], [0.76, 0.76], [0.76, 0.24], [0.58, 0.5], [0.38, 0.5]],
    numbers: [1, 3, 6, 10, 7],
  },
];

export const RULES = {
  bankGoalPoints: 2,      // a goal after a side-wall bounce since the last kick counts double
  normalGoalPoints: 1,
  sprintStaminaDrain: 0.34,
  staminaRegen: 0.16,
  shotMinSpeed: 540,
  shotMaxSpeed: 1180,
  passSpeed: 620,
  ballFriction: 0.55,     // exponential decay per second while rolling free
  wallRestitution: 0.82,
};
