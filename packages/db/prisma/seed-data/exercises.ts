/**
 * The shared exercise library.
 *
 * These rows carry a null organizationId, which row-level security treats
 * as a shared library: readable by every gym, writable by none. A squat is
 * a squat, and making each gym type three hundred of them in before the
 * workout module does anything is how a feature ends up unused.
 *
 * The instructions are written here rather than borrowed. Technique cues
 * are plain fact — where the bar sits, which joint moves first — and a gym
 * can overwrite any of it with its own coaching notes, or add its own
 * entries alongside. What is deliberately absent is demonstration media:
 * the photographs and animations other apps ship are their property, not
 * ours, so each entry carries a field for a gym's own video instead.
 *
 * `cautions` is the field a trainer reads before handing an exercise to a
 * sixty-year-old with a bad shoulder. It is left null where there is
 * nothing specific worth saying; a caution on every row trains people to
 * skip all of them.
 */

import { COACHING } from './coaching.js';

export type Difficulty = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

export interface SeedExercise {
  name: string;
  muscleGroup: string;
  secondaryMuscles: string[];
  equipment: string;
  difficulty: Difficulty;
  /** Compound, Isolation, Cardio or Mobility — what it is for, not where. */
  category: string;
  instructions: string;
  cautions: string | null;
  /** What to get right, in the order it matters. From coaching.ts. */
  dos: string[];
  /** The mistakes that actually hurt people. From coaching.ts. */
  donts: string[];
}

/** Everything but the coaching lists, which coaching.ts holds by name. */
type SeedExerciseBase = Omit<SeedExercise, 'dos' | 'donts'>;

const EXERCISES: SeedExerciseBase[] = [
  // ------------------------------------------------------------- chest ---
  {
    name: 'Barbell Bench Press',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Triceps', 'Shoulders'],
    equipment: 'Barbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Lie flat with eyes under the bar and feet planted. Grip a little wider than the shoulders, unrack, and lower the bar to the lower chest with the elbows at roughly 45 degrees to the body. Press back up until the arms are straight without letting the shoulders roll forward.',
    cautions:
      'Always use a spotter or safety pins when working near a limit. Flaring the elbows straight out loads the shoulder joint rather than the chest.',
  },
  {
    name: 'Incline Barbell Press',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Shoulders', 'Triceps'],
    equipment: 'Barbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Set the bench to about 30 degrees. Lower the bar to the upper chest just below the collarbone and press up and slightly back. A steeper bench shifts the work to the front shoulder rather than the chest.',
    cautions: null,
  },
  {
    name: 'Dumbbell Bench Press',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Triceps', 'Shoulders'],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Lie flat holding a dumbbell in each hand at chest level, palms facing forward. Press up until the arms are straight, then lower under control until the elbows are level with the torso.',
    cautions:
      'Bring the dumbbells to the chest before lying back, and sit up with them on the thighs — heaving them overhead from the floor is how shoulders get hurt.',
  },
  {
    name: 'Incline Dumbbell Press',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Shoulders', 'Triceps'],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'On a bench set to about 30 degrees, press two dumbbells from upper-chest level to straight arms. Allowing the hands to travel slightly together at the top adds range the barbell version does not have.',
    cautions: null,
  },
  {
    name: 'Decline Barbell Press',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Triceps'],
    equipment: 'Barbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'With the bench declined and the legs secured, lower the bar to the lower chest and press to straight arms. The shorter range suits people whose shoulders complain on flat pressing.',
    cautions: 'Come up slowly afterwards — sitting up fast from a decline can leave people light-headed.',
  },
  {
    name: 'Push-up',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Triceps', 'Core'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Hands under the shoulders, body in one line from head to heels. Lower until the chest is a fist above the floor and press back up, keeping the hips from sagging or piking.',
    cautions: null,
  },
  {
    name: 'Incline Push-up',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Triceps', 'Core'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Hands on a bench or bar at hip height, body straight, and press as in a floor push-up. The higher the hands, the easier it is — the honest starting point for most beginners.',
    cautions: null,
  },
  {
    name: 'Decline Push-up',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Shoulders', 'Core'],
    equipment: 'Bodyweight',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Feet raised on a bench, hands on the floor. The raised feet shift load onto the upper chest and front shoulders.',
    cautions: null,
  },
  {
    name: 'Chest Dip',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Triceps', 'Shoulders'],
    equipment: 'Parallel bars',
    difficulty: 'ADVANCED',
    category: 'Compound',
    instructions:
      'Support on parallel bars, lean the torso forward and let the elbows travel back as you descend. Stop when the upper arms are parallel to the floor and press back up.',
    cautions:
      'Stop at parallel. Going deeper puts the shoulder in its weakest position under full bodyweight.',
  },
  {
    name: 'Machine Chest Press',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Triceps'],
    equipment: 'Machine',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Set the seat so the handles sit at mid-chest. Press to straight arms and return under control. The fixed path makes this the safest way for a beginner to train heavy.',
    cautions: null,
  },
  {
    name: 'Cable Fly',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Shoulders'],
    equipment: 'Cable machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Stand between two high pulleys with a slight forward lean. With a soft, fixed elbow angle, bring the handles together in front of the chest and return slowly.',
    cautions: 'Keep the elbows slightly bent throughout — straight arms turn this into a shoulder strain.',
  },
  {
    name: 'Dumbbell Fly',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Shoulders'],
    equipment: 'Dumbbell',
    difficulty: 'INTERMEDIATE',
    category: 'Isolation',
    instructions:
      'Lying flat with a soft elbow bend, open the arms out to the sides until the chest stretches, then bring them back over the chest as if hugging a barrel.',
    cautions: 'Use a weight well below what you press. The stretched position is where shoulders tear.',
  },
  {
    name: 'Pec Deck',
    muscleGroup: 'Chest',
    secondaryMuscles: [],
    equipment: 'Machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Seat set so the handles are level with the chest. Bring the pads together in front, pause, and let them open back out under control.',
    cautions: null,
  },
  {
    name: 'Svend Press',
    muscleGroup: 'Chest',
    secondaryMuscles: [],
    equipment: 'Weight plate',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Press a plate hard between the palms at chest height and push it straight out in front, keeping the squeeze on the whole time. Useful where there is no cable station free.',
    cautions: null,
  },
  {
    name: 'Landmine Press',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Shoulders', 'Core'],
    equipment: 'Landmine',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'With one end of a barbell anchored, hold the other at shoulder height and press up and forward along the arc the bar wants to travel. Kind to shoulders that dislike overhead work.',
    cautions: null,
  },
  {
    name: 'Smith Machine Bench Press',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Triceps'],
    equipment: 'Smith machine',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Position the bench so the bar lowers to the lower chest. Press to straight arms. The guided bar lets someone train close to failure without a spotter.',
    cautions: null,
  },
  {
    name: 'Floor Press',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Triceps'],
    equipment: 'Barbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Lying on the floor, lower the bar until the upper arms touch down, pause, then press. The floor caps the range and spares the shoulder.',
    cautions: null,
  },
  {
    name: 'Resistance Band Chest Press',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Triceps'],
    equipment: 'Resistance band',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Anchor a band behind you at chest height, hold an end in each hand and press forward until the arms are straight. Resistance rises as the arms extend.',
    cautions: 'Check the anchor and the band for wear before loading it — a band that lets go snaps back hard.',
  },

  // -------------------------------------------------------------- back ---
  {
    name: 'Deadlift',
    muscleGroup: 'Back',
    secondaryMuscles: ['Glutes', 'Hamstrings', 'Core'],
    equipment: 'Barbell',
    difficulty: 'ADVANCED',
    category: 'Compound',
    instructions:
      'Bar over mid-foot, shins close. Hinge down and grip just outside the knees, flatten the back and take the slack out of the bar before it moves. Push the floor away and stand, keeping the bar touching the legs the whole way.',
    cautions:
      'The back must stay flat. Once it rounds under load, stop the set — this is the lift that puts people out for months.',
  },
  {
    name: 'Romanian Deadlift',
    muscleGroup: 'Back',
    secondaryMuscles: ['Hamstrings', 'Glutes'],
    equipment: 'Barbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Start standing. Push the hips back and let the bar slide down the thighs with only a slight knee bend, until the hamstrings stop the movement. Drive the hips forward to stand.',
    cautions: 'Depth is decided by the hamstrings, not by the floor. Chasing the floor rounds the back.',
  },
  {
    name: 'Pull-up',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps', 'Core'],
    equipment: 'Pull-up bar',
    difficulty: 'ADVANCED',
    category: 'Compound',
    instructions:
      'Hang from an overhand grip a little wider than the shoulders. Pull the elbows down and back until the chin clears the bar, then lower all the way under control.',
    cautions: null,
  },
  {
    name: 'Chin-up',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps'],
    equipment: 'Pull-up bar',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'As a pull-up but with the palms facing you and the hands about shoulder width. The underhand grip brings the biceps in, so most people manage more of these than pull-ups.',
    cautions: null,
  },
  {
    name: 'Assisted Pull-up',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps'],
    equipment: 'Machine',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Kneel or stand on the pad and pull as in a normal pull-up. More counterweight makes it easier, so reduce it over the weeks rather than adding reps forever.',
    cautions: null,
  },
  {
    name: 'Lat Pulldown',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps'],
    equipment: 'Cable machine',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Thighs locked under the pad, grip wider than the shoulders. Pull the bar to the collarbone, leading with the elbows, and let it rise under control.',
    cautions: 'Pull in front of the head, never behind the neck — that version stresses the shoulder for no extra benefit.',
  },
  {
    name: 'Close-grip Lat Pulldown',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps'],
    equipment: 'Cable machine',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Use a V-handle and pull it to the upper chest, elbows tracking close to the body. The narrower grip gives a longer pull and more mid-back work.',
    cautions: null,
  },
  {
    name: 'Barbell Bent-over Row',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps', 'Core'],
    equipment: 'Barbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Hinge forward to about 45 degrees with a flat back and soft knees. Row the bar to the lower ribs and lower it under control without letting the torso rise to meet it.',
    cautions: 'Heaving with the lower back is the usual failure. If the torso bounces, the weight is too heavy.',
  },
  {
    name: 'Pendlay Row',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps'],
    equipment: 'Barbell',
    difficulty: 'ADVANCED',
    category: 'Compound',
    instructions:
      'Torso parallel to the floor, bar resting on the ground between reps. Row explosively to the lower chest and return the bar to the floor each time.',
    cautions: null,
  },
  {
    name: 'Dumbbell Row',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps'],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'One hand and one knee on a bench, the other foot on the floor. Row the dumbbell to the hip, keeping the shoulders square to the ground.',
    cautions: null,
  },
  {
    name: 'Seated Cable Row',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps'],
    equipment: 'Cable machine',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Sit tall with a slight knee bend. Pull the handle to the navel, squeeze the shoulder blades together, and let the arms straighten fully on the return.',
    cautions: null,
  },
  {
    name: 'Chest-supported Row',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps'],
    equipment: 'Machine',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Chest against the pad, row the handles back until the elbows pass the torso. Because the bench holds the position, the lower back does none of the work.',
    cautions: null,
  },
  {
    name: 'T-bar Row',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps'],
    equipment: 'Landmine',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Straddle the loaded bar, hinge forward with a flat back and row the handle to the stomach. Heavier than a dumbbell row and easier on the back than a bent-over row.',
    cautions: null,
  },
  {
    name: 'Inverted Row',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps', 'Core'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Hang under a waist-high bar with the body straight and heels on the floor. Pull the chest to the bar. Walking the feet further out makes it harder.',
    cautions: null,
  },
  {
    name: 'Straight-arm Pulldown',
    muscleGroup: 'Back',
    secondaryMuscles: [],
    equipment: 'Cable machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Stand facing a high pulley, arms straight and elbows barely bent. Sweep the bar down to the thighs using the lats alone, then let it rise.',
    cautions: null,
  },
  {
    name: 'Face Pull',
    muscleGroup: 'Back',
    secondaryMuscles: ['Shoulders'],
    equipment: 'Cable machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Rope at face height. Pull it towards the forehead, splitting the hands apart and rotating the knuckles up at the end. One of the few exercises that directly counters a day at a desk.',
    cautions: null,
  },
  {
    name: 'Shrug',
    muscleGroup: 'Back',
    secondaryMuscles: ['Shoulders'],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Stand holding a dumbbell in each hand. Lift the shoulders straight up towards the ears, pause, and lower fully.',
    cautions: 'Rolling the shoulders adds nothing and grinds the joint. Straight up and down.',
  },
  {
    name: 'Back Extension',
    muscleGroup: 'Back',
    secondaryMuscles: ['Glutes', 'Hamstrings'],
    equipment: 'Machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Hips on the pad, ankles secured. Hinge down until a stretch is felt in the hamstrings, then raise until the body is in a straight line.',
    cautions: 'Stop at straight. Arching past that compresses the lower back.',
  },
  {
    name: 'Rack Pull',
    muscleGroup: 'Back',
    secondaryMuscles: ['Glutes'],
    equipment: 'Barbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'A deadlift starting from pins at knee height. The shorter range lets heavier weight be used and suits people who cannot yet reach the floor with a flat back.',
    cautions: null,
  },
  {
    name: 'Single-arm Cable Row',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps', 'Core'],
    equipment: 'Cable machine',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Row one handle at a time, allowing the shoulder to reach forward at the start and pull right back at the end. Useful where one side is clearly weaker.',
    cautions: null,
  },

  // --------------------------------------------------------- shoulders ---
  {
    name: 'Overhead Press',
    muscleGroup: 'Shoulders',
    secondaryMuscles: ['Triceps', 'Core'],
    equipment: 'Barbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Bar on the front shoulders, hands just outside them, elbows slightly in front. Move the head back out of the way, press straight up, and finish with the bar over the mid-foot and the head through the arms.',
    cautions: 'Keep the ribs down. Leaning back to finish the rep turns a shoulder press into a lower-back strain.',
  },
  {
    name: 'Seated Dumbbell Shoulder Press',
    muscleGroup: 'Shoulders',
    secondaryMuscles: ['Triceps'],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Sit with back support, dumbbells at ear height, palms forward. Press until the arms are straight and lower under control to the start.',
    cautions: null,
  },
  {
    name: 'Arnold Press',
    muscleGroup: 'Shoulders',
    secondaryMuscles: ['Triceps'],
    equipment: 'Dumbbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Start with the palms facing you at chest height. Rotate the hands outward as you press overhead, and reverse the rotation coming down.',
    cautions: null,
  },
  {
    name: 'Machine Shoulder Press',
    muscleGroup: 'Shoulders',
    secondaryMuscles: ['Triceps'],
    equipment: 'Machine',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Seat set so the handles start at shoulder height. Press to straight arms and return. A safe first overhead press for someone new.',
    cautions: null,
  },
  {
    name: 'Lateral Raise',
    muscleGroup: 'Shoulders',
    secondaryMuscles: [],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Stand with a dumbbell in each hand and a slight elbow bend. Raise the arms out to the sides to shoulder height, leading with the elbows, then lower slowly.',
    cautions: 'Going above shoulder height brings the traps in and the side shoulder out. Stop level.',
  },
  {
    name: 'Cable Lateral Raise',
    muscleGroup: 'Shoulders',
    secondaryMuscles: [],
    equipment: 'Cable machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Low pulley, handle in the far hand, raise across and out to shoulder height. The cable keeps tension on at the bottom where dumbbells give it up.',
    cautions: null,
  },
  {
    name: 'Front Raise',
    muscleGroup: 'Shoulders',
    secondaryMuscles: [],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Raise the dumbbells straight out in front to shoulder height with straight-ish arms, then lower under control.',
    cautions: null,
  },
  {
    name: 'Rear Delt Fly',
    muscleGroup: 'Shoulders',
    secondaryMuscles: ['Back'],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Hinge forward until the torso is near parallel. With a soft elbow bend, open the arms out to the sides, leading with the elbows, and squeeze the rear shoulders.',
    cautions: null,
  },
  {
    name: 'Reverse Pec Deck',
    muscleGroup: 'Shoulders',
    secondaryMuscles: ['Back'],
    equipment: 'Machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Chest against the pad facing the machine. Open the arms back and out, pause at the end, and return slowly.',
    cautions: null,
  },
  {
    name: 'Upright Row',
    muscleGroup: 'Shoulders',
    secondaryMuscles: ['Back'],
    equipment: 'Barbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Pull the bar up the front of the body to chest height, elbows leading and staying above the wrists. A wider grip is kinder than a narrow one.',
    cautions:
      'Stop at chest height. Pulling to the chin with a narrow grip pinches the shoulder tendon; skip this one entirely if it is sore.',
  },
  {
    name: 'Push Press',
    muscleGroup: 'Shoulders',
    secondaryMuscles: ['Triceps', 'Legs'],
    equipment: 'Barbell',
    difficulty: 'ADVANCED',
    category: 'Compound',
    instructions:
      'From a front rack, dip a few inches at the knees and drive the bar overhead with the legs, finishing with the arms. Lets a heavier weight be moved than a strict press.',
    cautions: null,
  },
  {
    name: 'Pike Push-up',
    muscleGroup: 'Shoulders',
    secondaryMuscles: ['Triceps'],
    equipment: 'Bodyweight',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'From a push-up position walk the feet in and raise the hips so the body makes an inverted V. Lower the crown of the head towards the floor and press back up.',
    cautions: null,
  },
  {
    name: 'Band Pull-apart',
    muscleGroup: 'Shoulders',
    secondaryMuscles: ['Back'],
    equipment: 'Resistance band',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Hold a band at shoulder width and height with straight arms. Pull it apart until it touches the chest, squeezing the shoulder blades, and return slowly.',
    cautions: null,
  },
  {
    name: 'Landmine Lateral Raise',
    muscleGroup: 'Shoulders',
    secondaryMuscles: [],
    equipment: 'Landmine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Hold the end of an anchored bar in one hand across the body and raise it out to shoulder height. The arc suits shoulders that find dumbbells uncomfortable.',
    cautions: null,
  },
  {
    name: 'Cable External Rotation',
    muscleGroup: 'Shoulders',
    secondaryMuscles: [],
    equipment: 'Cable machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Elbow tucked to the side at 90 degrees, rotate the forearm outward against the cable and return slowly. Rotator-cuff work, done light.',
    cautions: 'Keep it light. This is prehab, not a strength lift.',
  },
  {
    name: 'Dumbbell Shrug to Upright Row',
    muscleGroup: 'Shoulders',
    secondaryMuscles: ['Back'],
    equipment: 'Dumbbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Shrug the dumbbells up, then pull the elbows out and up to chest height before reversing both movements.',
    cautions: null,
  },

  // -------------------------------------------------------------- arms ---
  {
    name: 'Barbell Curl',
    muscleGroup: 'Arms',
    secondaryMuscles: [],
    equipment: 'Barbell',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Stand with the bar at arm length, elbows at the sides. Curl to chest height without letting the elbows drift forward, then lower all the way.',
    cautions: 'Swinging the hips to start the rep moves the work to the lower back. Lighten it.',
  },
  {
    name: 'Dumbbell Curl',
    muscleGroup: 'Arms',
    secondaryMuscles: [],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Curl one or both dumbbells from arm length to the shoulder, turning the palm up as you go, and lower under control.',
    cautions: null,
  },
  {
    name: 'Hammer Curl',
    muscleGroup: 'Arms',
    secondaryMuscles: ['Forearms'],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Curl with the palms facing each other throughout. Hits the outer arm and the forearm more than a normal curl.',
    cautions: null,
  },
  {
    name: 'Incline Dumbbell Curl',
    muscleGroup: 'Arms',
    secondaryMuscles: [],
    equipment: 'Dumbbell',
    difficulty: 'INTERMEDIATE',
    category: 'Isolation',
    instructions:
      'Sit back on an incline bench and let the arms hang behind the body. Curl from that stretched position — harder than it looks, so drop the weight.',
    cautions: null,
  },
  {
    name: 'Preacher Curl',
    muscleGroup: 'Arms',
    secondaryMuscles: [],
    equipment: 'Barbell',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Upper arms flat on the pad. Curl up to just short of vertical and lower until the arms are nearly straight.',
    cautions: 'Do not drop into the bottom. Letting the weight yank a straight arm is how biceps tear.',
  },
  {
    name: 'Cable Curl',
    muscleGroup: 'Arms',
    secondaryMuscles: [],
    equipment: 'Cable machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Low pulley with a straight or EZ bar. Curl with the elbows pinned at the sides. Tension stays constant through the whole range.',
    cautions: null,
  },
  {
    name: 'Concentration Curl',
    muscleGroup: 'Arms',
    secondaryMuscles: [],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Seated, elbow braced against the inner thigh. Curl the dumbbell to the shoulder and lower slowly. Hard to cheat, which is the point.',
    cautions: null,
  },
  {
    name: 'Tricep Pushdown',
    muscleGroup: 'Arms',
    secondaryMuscles: [],
    equipment: 'Cable machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'High pulley, elbows at the sides. Straighten the arms fully, pause, and let the forearms rise back to parallel without the elbows moving.',
    cautions: null,
  },
  {
    name: 'Rope Pushdown',
    muscleGroup: 'Arms',
    secondaryMuscles: [],
    equipment: 'Cable machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'As a pushdown, but spread the rope apart at the bottom to finish the contraction.',
    cautions: null,
  },
  {
    name: 'Overhead Tricep Extension',
    muscleGroup: 'Arms',
    secondaryMuscles: [],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Hold one dumbbell overhead in both hands. Lower it behind the head by bending only the elbows, then press back up.',
    cautions: 'Keep the elbows pointing forward, not flaring out — flared elbows take the load off the triceps and put it on the joint.',
  },
  {
    name: 'Skull Crusher',
    muscleGroup: 'Arms',
    secondaryMuscles: [],
    equipment: 'Barbell',
    difficulty: 'INTERMEDIATE',
    category: 'Isolation',
    instructions:
      'Lying down, bar held over the chest. Bend the elbows to lower it towards the forehead, keeping the upper arms still, then extend.',
    cautions: 'Use an EZ bar if the wrists complain, and never do these without the bar fully under control.',
  },
  {
    name: 'Close-grip Bench Press',
    muscleGroup: 'Arms',
    secondaryMuscles: ['Chest', 'Shoulders'],
    equipment: 'Barbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Bench press with the hands about shoulder width and the elbows tucked close to the body. The heaviest way to train triceps.',
    cautions: 'Shoulder width, not narrower. A very narrow grip strains the wrists for no extra tricep work.',
  },
  {
    name: 'Tricep Dip',
    muscleGroup: 'Arms',
    secondaryMuscles: ['Chest'],
    equipment: 'Parallel bars',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Support on parallel bars with the torso upright. Lower until the upper arms are parallel to the floor and press back up.',
    cautions: 'Upright torso keeps the work on the triceps. Stop at parallel.',
  },
  {
    name: 'Bench Dip',
    muscleGroup: 'Arms',
    secondaryMuscles: ['Shoulders'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Hands on a bench behind you, legs out in front. Lower by bending the elbows and press back up.',
    cautions: 'Hard on the front of the shoulder. Stop if it pinches, and do not add a plate on the lap to make it harder.',
  },
  {
    name: 'Diamond Push-up',
    muscleGroup: 'Arms',
    secondaryMuscles: ['Chest'],
    equipment: 'Bodyweight',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Push-up with the hands close together under the chest, thumbs and index fingers touching. Elbows stay close to the ribs.',
    cautions: null,
  },
  {
    name: 'Wrist Curl',
    muscleGroup: 'Arms',
    secondaryMuscles: ['Forearms'],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Forearms resting on the thighs, palms up, wrists past the knees. Curl the weight up using the wrists alone and lower fully.',
    cautions: null,
  },
  {
    name: 'Reverse Curl',
    muscleGroup: 'Arms',
    secondaryMuscles: ['Forearms'],
    equipment: 'Barbell',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Curl with the palms facing down. Expect to use noticeably less weight than a normal curl.',
    cautions: null,
  },
  {
    name: "Farmer's Walk",
    muscleGroup: 'Arms',
    secondaryMuscles: ['Forearms', 'Core', 'Back'],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Pick up a heavy dumbbell in each hand, stand tall and walk a set distance. Grip and posture do the work.',
    cautions: 'Set them down under control rather than dropping them, especially on a tiled floor.',
  },

  // -------------------------------------------------------------- legs ---
  {
    name: 'Barbell Back Squat',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Glutes', 'Core'],
    equipment: 'Barbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Bar across the upper back, feet about shoulder width with the toes turned slightly out. Break at the hips and knees together and descend until the hip crease passes the knee, then drive up through the whole foot.',
    cautions:
      'Set the safety pins at depth before loading up. Knees should track over the toes, not collapse inward.',
  },
  {
    name: 'Front Squat',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Core'],
    equipment: 'Barbell',
    difficulty: 'ADVANCED',
    category: 'Compound',
    instructions:
      'Bar resting on the front shoulders with the elbows high. Squat down keeping the torso as upright as possible and drive back up.',
    cautions: 'If the elbows drop, the bar follows. Rack it rather than fighting a rep with a collapsing rack position.',
  },
  {
    name: 'Goblet Squat',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Glutes', 'Core'],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Hold one dumbbell against the chest and squat between the knees. The counterweight keeps the torso upright, which is why this is the squat to teach first.',
    cautions: null,
  },
  {
    name: 'Leg Press',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Glutes'],
    equipment: 'Machine',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Feet about shoulder width on the platform. Lower until the knees reach about 90 degrees and press back without locking the knees hard at the top.',
    cautions: 'Stop before the hips lift off the pad. A rounded lower back under this load is the common injury here.',
  },
  {
    name: 'Hack Squat',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Glutes'],
    equipment: 'Machine',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Back against the pad, feet mid-platform. Descend under control to about parallel and drive back up.',
    cautions: null,
  },
  {
    name: 'Bulgarian Split Squat',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Glutes'],
    equipment: 'Dumbbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Rear foot on a bench behind you, front foot far enough forward that the front shin stays near vertical. Lower until the back knee nearly touches, then drive up through the front heel.',
    cautions: null,
  },
  {
    name: 'Walking Lunge',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Glutes'],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Step forward and lower until both knees are at about 90 degrees, then push through the front foot to bring the back leg through into the next step.',
    cautions: null,
  },
  {
    name: 'Reverse Lunge',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Glutes'],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Step backwards into the lunge instead of forwards. Easier on the knees than the walking version and simpler to balance.',
    cautions: null,
  },
  {
    name: 'Step-up',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Glutes'],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Step onto a knee-high box leading with one foot, stand fully, and step back down under control. Drive through the box, not off the back foot.',
    cautions: null,
  },
  {
    name: 'Leg Extension',
    muscleGroup: 'Legs',
    secondaryMuscles: [],
    equipment: 'Machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Pad across the shins above the ankles. Straighten the knees, pause briefly at the top, and lower under control.',
    cautions: 'Build up gradually if the knees are sensitive; this one loads the kneecap directly.',
  },
  {
    name: 'Lying Leg Curl',
    muscleGroup: 'Legs',
    secondaryMuscles: [],
    equipment: 'Machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Face down, pad just above the heels. Curl the heels towards the backside and lower slowly without letting the hips lift.',
    cautions: null,
  },
  {
    name: 'Seated Leg Curl',
    muscleGroup: 'Legs',
    secondaryMuscles: [],
    equipment: 'Machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Seated with the pad over the lower shins. Curl the legs under the seat and return under control.',
    cautions: null,
  },
  {
    name: 'Nordic Hamstring Curl',
    muscleGroup: 'Legs',
    secondaryMuscles: [],
    equipment: 'Bodyweight',
    difficulty: 'ADVANCED',
    category: 'Isolation',
    instructions:
      'Kneeling with the ankles held down, lower the torso towards the floor as slowly as possible, catching with the hands, then push back up.',
    cautions: 'Brutal on untrained hamstrings. Start with two or three reps and expect soreness.',
  },
  {
    name: 'Standing Calf Raise',
    muscleGroup: 'Legs',
    secondaryMuscles: [],
    equipment: 'Machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Balls of the feet on the platform, heels hanging. Rise as high as possible, pause, then lower until a stretch is felt.',
    cautions: null,
  },
  {
    name: 'Seated Calf Raise',
    muscleGroup: 'Legs',
    secondaryMuscles: [],
    equipment: 'Machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Knees under the pad, balls of the feet on the platform. The bent knee shifts work to the deeper calf muscle.',
    cautions: null,
  },
  {
    name: 'Sissy Squat',
    muscleGroup: 'Legs',
    secondaryMuscles: [],
    equipment: 'Bodyweight',
    difficulty: 'ADVANCED',
    category: 'Isolation',
    instructions:
      'Holding a support, let the knees travel forward and the torso lean back as one line, then return. A deep quad stretch under load.',
    cautions: 'Hard on the knees. Not for anyone with knee pain.',
  },
  {
    name: 'Box Squat',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Glutes'],
    equipment: 'Barbell',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Squat back to a box set at the depth you want, pause sitting lightly, then stand. Teaches consistent depth better than any cue.',
    cautions: null,
  },
  {
    name: 'Smith Machine Squat',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Glutes'],
    equipment: 'Smith machine',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Feet slightly forward of the bar, descend to parallel and drive up. The fixed path suits a beginner training without a spotter.',
    cautions: null,
  },
  {
    name: 'Wall Sit',
    muscleGroup: 'Legs',
    secondaryMuscles: [],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Back flat against a wall, slide down until the knees are at 90 degrees, and hold for time.',
    cautions: null,
  },
  {
    name: 'Jump Squat',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Glutes'],
    equipment: 'Bodyweight',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Squat to about parallel and jump, landing softly with bent knees straight into the next rep.',
    cautions: 'Land quietly. Loud landings mean the knees are taking the shock instead of the muscles.',
  },

  // ------------------------------------------------------------ glutes ---
  {
    name: 'Hip Thrust',
    muscleGroup: 'Glutes',
    secondaryMuscles: ['Hamstrings'],
    equipment: 'Barbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Upper back on a bench, bar across the hips on a pad, feet flat. Drive the hips up until the body is level from knee to shoulder, squeeze, and lower.',
    cautions: 'Finish level, not arched. Over-extending here is felt in the lower back the next day.',
  },
  {
    name: 'Glute Bridge',
    muscleGroup: 'Glutes',
    secondaryMuscles: ['Hamstrings'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Lying on the floor with the knees bent, press through the heels and lift the hips until the body is in a straight line from knee to shoulder.',
    cautions: null,
  },
  {
    name: 'Cable Kickback',
    muscleGroup: 'Glutes',
    secondaryMuscles: [],
    equipment: 'Cable machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Ankle strap on a low pulley. Keeping the torso still, drive the leg back and slightly up, then return under control.',
    cautions: null,
  },
  {
    name: 'Hip Abduction Machine',
    muscleGroup: 'Glutes',
    secondaryMuscles: [],
    equipment: 'Machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Seated with the pads on the outer thighs, press the knees apart, pause, and return slowly.',
    cautions: null,
  },
  {
    name: 'Banded Lateral Walk',
    muscleGroup: 'Glutes',
    secondaryMuscles: [],
    equipment: 'Resistance band',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Band around the thighs just above the knees, quarter squat, and step sideways keeping tension on the band throughout.',
    cautions: null,
  },
  {
    name: 'Single-leg Romanian Deadlift',
    muscleGroup: 'Glutes',
    secondaryMuscles: ['Hamstrings', 'Core'],
    equipment: 'Dumbbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Standing on one leg, hinge at the hip and let the free leg travel back as a counterweight. Lower until the hamstring stops you, then stand.',
    cautions: null,
  },
  {
    name: 'Frog Pump',
    muscleGroup: 'Glutes',
    secondaryMuscles: [],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Lying down with the soles of the feet together and knees out, drive the hips up and squeeze, then lower.',
    cautions: null,
  },
  {
    name: 'Good Morning',
    muscleGroup: 'Glutes',
    secondaryMuscles: ['Hamstrings', 'Back'],
    equipment: 'Barbell',
    difficulty: 'ADVANCED',
    category: 'Compound',
    instructions:
      'Bar on the upper back. Push the hips back and hinge the torso towards parallel with a flat back, then stand.',
    cautions: 'Start with an empty bar. The lever is long and the lower back is exposed.',
  },
  {
    name: 'Sumo Deadlift',
    muscleGroup: 'Glutes',
    secondaryMuscles: ['Legs', 'Back'],
    equipment: 'Barbell',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Wide stance with the hands inside the knees. Push the knees out, keep the chest up and stand the bar up close to the body.',
    cautions: null,
  },
  {
    name: 'Step-through Lunge',
    muscleGroup: 'Glutes',
    secondaryMuscles: ['Legs'],
    equipment: 'Bodyweight',
    difficulty: 'INTERMEDIATE',
    category: 'Compound',
    instructions:
      'Lunge backwards, then without resting bring the same leg straight through into a forward lunge.',
    cautions: null,
  },

  // -------------------------------------------------------------- core ---
  {
    name: 'Plank',
    muscleGroup: 'Core',
    secondaryMuscles: ['Shoulders'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Forearms under the shoulders, body in one line. Squeeze the glutes and brace the stomach, and hold without letting the hips sag or rise.',
    cautions: null,
  },
  {
    name: 'Side Plank',
    muscleGroup: 'Core',
    secondaryMuscles: ['Glutes'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'On one forearm with the body in a straight line and hips lifted. Hold, then change sides.',
    cautions: null,
  },
  {
    name: 'Dead Bug',
    muscleGroup: 'Core',
    secondaryMuscles: [],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'On your back, arms up and knees over the hips. Lower one arm and the opposite leg towards the floor while pressing the lower back flat, then swap.',
    cautions: null,
  },
  {
    name: 'Hanging Leg Raise',
    muscleGroup: 'Core',
    secondaryMuscles: ['Forearms'],
    equipment: 'Pull-up bar',
    difficulty: 'ADVANCED',
    category: 'Isolation',
    instructions:
      'Hang from a bar and raise straight legs to hip height or above, curling the pelvis up at the top. Lower without swinging.',
    cautions: null,
  },
  {
    name: 'Hanging Knee Raise',
    muscleGroup: 'Core',
    secondaryMuscles: [],
    equipment: 'Pull-up bar',
    difficulty: 'INTERMEDIATE',
    category: 'Isolation',
    instructions:
      'Hang and draw the knees up towards the chest, then lower under control. The step before straight-leg raises.',
    cautions: null,
  },
  {
    name: 'Captain Chair Knee Raise',
    muscleGroup: 'Core',
    secondaryMuscles: [],
    equipment: 'Machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Forearms on the pads, back against the rest. Raise the knees towards the chest and lower slowly.',
    cautions: null,
  },
  {
    name: 'Cable Crunch',
    muscleGroup: 'Core',
    secondaryMuscles: [],
    equipment: 'Cable machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Kneel under a high pulley with the rope by the head. Crunch the ribs towards the hips, bending the spine rather than the hips.',
    cautions: null,
  },
  {
    name: 'Crunch',
    muscleGroup: 'Core',
    secondaryMuscles: [],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'On your back with the knees bent, lift the shoulder blades off the floor by curling the ribs down, then lower.',
    cautions: 'Do not pull on the neck. Hands cross the chest or rest lightly by the ears.',
  },
  {
    name: 'Bicycle Crunch',
    muscleGroup: 'Core',
    secondaryMuscles: [],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Alternate bringing each elbow towards the opposite knee while the other leg extends. Slow is harder and better here.',
    cautions: null,
  },
  {
    name: 'Russian Twist',
    muscleGroup: 'Core',
    secondaryMuscles: [],
    equipment: 'Weight plate',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Sit leaning back with the feet off the floor, holding a plate. Rotate the torso side to side, touching the plate down beside each hip.',
    cautions: null,
  },
  {
    name: 'Pallof Press',
    muscleGroup: 'Core',
    secondaryMuscles: [],
    equipment: 'Cable machine',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Stand side-on to a cable at chest height. Press the handle straight out and resist the pull that wants to rotate you.',
    cautions: null,
  },
  {
    name: 'Ab Wheel Rollout',
    muscleGroup: 'Core',
    secondaryMuscles: ['Shoulders'],
    equipment: 'Ab wheel',
    difficulty: 'ADVANCED',
    category: 'Isolation',
    instructions:
      'From the knees, roll the wheel forward as far as the stomach can hold a flat back, then pull back.',
    cautions: 'If the lower back arches, you have gone too far. Shorten the roll rather than pushing through it.',
  },
  {
    name: 'Mountain Climber',
    muscleGroup: 'Core',
    secondaryMuscles: ['Shoulders', 'Cardio'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'From a push-up position, drive the knees towards the chest one at a time, keeping the hips low.',
    cautions: null,
  },
  {
    name: 'Hollow Body Hold',
    muscleGroup: 'Core',
    secondaryMuscles: [],
    equipment: 'Bodyweight',
    difficulty: 'INTERMEDIATE',
    category: 'Isolation',
    instructions:
      'On your back, press the lower back into the floor and lift the shoulders and legs just off it. Hold that dish shape.',
    cautions: null,
  },
  {
    name: 'Leg Raise',
    muscleGroup: 'Core',
    secondaryMuscles: [],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'Lying flat, hands under the hips, raise straight legs to vertical and lower without letting the heels touch down.',
    cautions: 'Keep the lower back flat on the floor. If it lifts, bend the knees.',
  },
  {
    name: 'Woodchop',
    muscleGroup: 'Core',
    secondaryMuscles: ['Shoulders'],
    equipment: 'Cable machine',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Pull the cable diagonally from high on one side to low on the other, turning through the hips and letting the back foot pivot.',
    cautions: null,
  },
  {
    name: 'Suitcase Carry',
    muscleGroup: 'Core',
    secondaryMuscles: ['Forearms'],
    equipment: 'Dumbbell',
    difficulty: 'BEGINNER',
    category: 'Compound',
    instructions:
      'Carry a heavy weight in one hand and walk without leaning. The side not holding anything does the work.',
    cautions: null,
  },
  {
    name: 'Bird Dog',
    muscleGroup: 'Core',
    secondaryMuscles: ['Back', 'Glutes'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'On hands and knees, extend one arm and the opposite leg until both are level with the torso. Hold, then swap.',
    cautions: null,
  },
  {
    name: 'Reverse Crunch',
    muscleGroup: 'Core',
    secondaryMuscles: [],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Isolation',
    instructions:
      'On your back, knees bent. Curl the hips off the floor to bring the knees towards the chest, then lower slowly.',
    cautions: null,
  },
  {
    name: 'Decline Sit-up',
    muscleGroup: 'Core',
    secondaryMuscles: [],
    equipment: 'Bench',
    difficulty: 'INTERMEDIATE',
    category: 'Isolation',
    instructions:
      'Feet secured on a decline bench. Sit up to near vertical and lower under control.',
    cautions: 'Skip it if the lower back complains; the decline makes the hip flexors pull hard on the spine.',
  },

  // ------------------------------------------------------------ cardio ---
  {
    name: 'Treadmill Walk',
    muscleGroup: 'Cardio',
    secondaryMuscles: [],
    equipment: 'Treadmill',
    difficulty: 'BEGINNER',
    category: 'Cardio',
    instructions:
      'Brisk walk at an incline, holding a pace where a conversation is just possible. The most repeatable cardio for someone starting out.',
    cautions: null,
  },
  {
    name: 'Treadmill Run',
    muscleGroup: 'Cardio',
    secondaryMuscles: [],
    equipment: 'Treadmill',
    difficulty: 'INTERMEDIATE',
    category: 'Cardio',
    instructions:
      'Steady run at a pace that can be held for the planned duration. Use the clip so the belt stops if you come off.',
    cautions: null,
  },
  {
    name: 'Stationary Bike',
    muscleGroup: 'Cardio',
    secondaryMuscles: ['Legs'],
    equipment: 'Exercise bike',
    difficulty: 'BEGINNER',
    category: 'Cardio',
    instructions:
      'Set the seat so the knee stays slightly bent at the bottom of the stroke. Hold a steady cadence against moderate resistance.',
    cautions: null,
  },
  {
    name: 'Rowing Machine',
    muscleGroup: 'Cardio',
    secondaryMuscles: ['Back', 'Legs'],
    equipment: 'Rowing machine',
    difficulty: 'INTERMEDIATE',
    category: 'Cardio',
    instructions:
      'Drive with the legs first, then swing the torso back, then pull the handle to the ribs. Reverse that order on the way in.',
    cautions: 'Legs first. Pulling with the arms and back from the catch is what makes rowing hurt backs.',
  },
  {
    name: 'Elliptical Trainer',
    muscleGroup: 'Cardio',
    secondaryMuscles: ['Legs'],
    equipment: 'Elliptical',
    difficulty: 'BEGINNER',
    category: 'Cardio',
    instructions:
      'Steady stride against moderate resistance. Low impact, which suits sore knees and heavier beginners.',
    cautions: null,
  },
  {
    name: 'Stair Climber',
    muscleGroup: 'Cardio',
    secondaryMuscles: ['Glutes', 'Legs'],
    equipment: 'Stair climber',
    difficulty: 'INTERMEDIATE',
    category: 'Cardio',
    instructions:
      'Climb at a steady rate standing tall. Leaning hard on the handles takes most of the work away.',
    cautions: null,
  },
  {
    name: 'Jump Rope',
    muscleGroup: 'Cardio',
    secondaryMuscles: ['Calves'],
    equipment: 'Skipping rope',
    difficulty: 'BEGINNER',
    category: 'Cardio',
    instructions:
      'Small jumps off the balls of the feet, turning the rope with the wrists rather than the arms.',
    cautions: null,
  },
  {
    name: 'Battle Ropes',
    muscleGroup: 'Cardio',
    secondaryMuscles: ['Shoulders', 'Core'],
    equipment: 'Battle ropes',
    difficulty: 'INTERMEDIATE',
    category: 'Cardio',
    instructions:
      'Quarter squat, and drive alternating waves down the ropes for the set time.',
    cautions: null,
  },
  {
    name: 'Assault Bike',
    muscleGroup: 'Cardio',
    secondaryMuscles: ['Legs', 'Shoulders'],
    equipment: 'Air bike',
    difficulty: 'INTERMEDIATE',
    category: 'Cardio',
    instructions:
      'Push and pull the handles while pedalling. Resistance rises with effort, so it is self-limiting and very hard.',
    cautions: null,
  },
  {
    name: 'Burpee',
    muscleGroup: 'Cardio',
    secondaryMuscles: ['Chest', 'Legs', 'Core'],
    equipment: 'Bodyweight',
    difficulty: 'INTERMEDIATE',
    category: 'Cardio',
    instructions:
      'Squat down, kick the feet back to a plank, do a push-up, jump the feet in and stand or jump.',
    cautions: null,
  },
  {
    name: 'Box Jump',
    muscleGroup: 'Cardio',
    secondaryMuscles: ['Legs', 'Glutes'],
    equipment: 'Plyo box',
    difficulty: 'INTERMEDIATE',
    category: 'Cardio',
    instructions:
      'Swing the arms and jump onto a box, landing softly in a quarter squat. Step down rather than jumping down.',
    cautions: 'Step down between reps. Jumping down repeatedly is how shins and achilles get hurt.',
  },
  {
    name: 'Sled Push',
    muscleGroup: 'Cardio',
    secondaryMuscles: ['Legs', 'Glutes'],
    equipment: 'Sled',
    difficulty: 'INTERMEDIATE',
    category: 'Cardio',
    instructions:
      'Low body angle, arms locked, and drive the sled with short powerful steps for the set distance.',
    cautions: null,
  },

  // ---------------------------------------------------------- mobility ---
  {
    name: 'Cat-Cow',
    muscleGroup: 'Mobility',
    secondaryMuscles: ['Back', 'Core'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Mobility',
    instructions:
      'On hands and knees, alternate arching the back towards the ceiling and letting it sag while lifting the head.',
    cautions: null,
  },
  {
    name: 'Hip Flexor Stretch',
    muscleGroup: 'Mobility',
    secondaryMuscles: ['Legs'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Mobility',
    instructions:
      'Half-kneeling, squeeze the back glute and shift the hips forward until a stretch is felt at the front of the rear hip. Hold and breathe.',
    cautions: null,
  },
  {
    name: 'Thoracic Rotation',
    muscleGroup: 'Mobility',
    secondaryMuscles: ['Back'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Mobility',
    instructions:
      'On hands and knees with one hand behind the head, rotate that elbow up towards the ceiling and back down under the body.',
    cautions: null,
  },
  {
    name: 'Shoulder Dislocate',
    muscleGroup: 'Mobility',
    secondaryMuscles: ['Shoulders'],
    equipment: 'Resistance band',
    difficulty: 'BEGINNER',
    category: 'Mobility',
    instructions:
      'Hold a band wide in both hands and take it slowly from the front of the thighs over the head and behind, then back. Widen the grip if it binds.',
    cautions: null,
  },
  {
    name: 'Hamstring Stretch',
    muscleGroup: 'Mobility',
    secondaryMuscles: ['Legs'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Mobility',
    instructions:
      'Seated with one leg straight, hinge from the hip towards that foot with a flat back and hold.',
    cautions: null,
  },
  {
    name: 'Ankle Mobilisation',
    muscleGroup: 'Mobility',
    secondaryMuscles: ['Legs'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Mobility',
    instructions:
      'Half-kneeling with the front foot flat, drive the knee forward over the toes without the heel lifting. Useful before squatting.',
    cautions: null,
  },
  {
    name: '90/90 Hip Switch',
    muscleGroup: 'Mobility',
    secondaryMuscles: ['Glutes'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Mobility',
    instructions:
      'Sit with both knees bent at right angles, one leg in front and one to the side. Rotate the knees across to the other side without using the hands.',
    cautions: null,
  },
  {
    name: 'Child Pose',
    muscleGroup: 'Mobility',
    secondaryMuscles: ['Back'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Mobility',
    instructions:
      'Kneel, sit back towards the heels and reach the arms forward along the floor. Breathe into the back.',
    cautions: null,
  },
  {
    name: 'Arm Circles',
    muscleGroup: 'Mobility',
    secondaryMuscles: ['Shoulders'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Mobility',
    instructions:
      'Small circles growing to large, forwards then backwards. A warm-up, not a workout.',
    cautions: null,
  },
  {
    name: 'Leg Swings',
    muscleGroup: 'Mobility',
    secondaryMuscles: ['Legs'],
    equipment: 'Bodyweight',
    difficulty: 'BEGINNER',
    category: 'Mobility',
    instructions:
      'Holding a support, swing one leg forward and back, then side to side, letting the range grow with each swing.',
    cautions: null,
  },
];

/**
 * The library, with each exercise's coaching lists joined on by name.
 *
 * The two checks below run at import, which means a missing or misspelled
 * entry in coaching.ts stops the seed and the test suite immediately
 * rather than quietly shipping an exercise with an empty do's list. There
 * is no sensible fallback for coaching content: a blank list on the screen
 * is worse than a build that refuses to start.
 */
const missing = EXERCISES.filter((exercise) => !COACHING[exercise.name]).map((e) => e.name);
if (missing.length > 0) {
  throw new Error(
    `coaching.ts has no do's and don'ts for: ${missing.join(', ')}`,
  );
}

const orphaned = Object.keys(COACHING).filter(
  (name) => !EXERCISES.some((exercise) => exercise.name === name),
);
if (orphaned.length > 0) {
  throw new Error(
    `coaching.ts names exercises that are not in the library: ${orphaned.join(', ')}`,
  );
}

export const SHARED_EXERCISES: SeedExercise[] = EXERCISES.map((exercise) => ({
  ...exercise,
  dos: COACHING[exercise.name]!.dos,
  donts: COACHING[exercise.name]!.donts,
}));
