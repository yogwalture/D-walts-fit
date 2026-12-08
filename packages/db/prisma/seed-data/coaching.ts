/**
 * Do's and don'ts for the shared exercise library.
 *
 * `instructions` in exercises.ts tells a member how to perform the lift.
 * This file is the layer a trainer actually repeats on the floor: the two
 * or three things that decide whether a set is worth doing, and the
 * mistakes that hurt people rather than every mistake possible.
 *
 * Rules the content follows, because a library that gets this wrong is
 * worse than no library:
 *
 *   - Each line is one correction, phrased so a member can check it
 *     mid-set. "Ribs down" is usable; "maintain core stability" is not.
 *   - Only claims that are mechanically true. Gym folklore is excluded
 *     on purpose: knees travelling past the toes is normal in a squat,
 *     breathing out on the way up is not a safety rule, and a bar path
 *     is not made safe by being slow.
 *   - Don'ts name a consequence where there is a real one. "Don't round
 *     under load" earns the warning; "don't use bad form" does not.
 *   - Three to five lines each. A list nobody finishes reading is a list
 *     that changes nothing.
 *
 * Keyed by the exercise name exactly as it appears in SHARED_EXERCISES.
 * exercises.ts fails to import if a name here has no exercise or an
 * exercise has no entry here, so the two cannot drift apart.
 */

export interface Coaching {
  /** What to get right, in the order it matters. */
  dos: string[];
  /** The mistakes that actually hurt people. */
  donts: string[];
}

export const COACHING: Record<string, Coaching> = {
  // ------------------------------------------------------------- chest ---
  'Barbell Bench Press': {
    dos: [
      'Plant both feet and keep your shoulder blades pulled back and down into the bench.',
      'Touch the bar to the lower chest, around nipple level, not the throat.',
      'Keep the wrists stacked over the elbows so the bar sits above the forearm bones.',
      'Use a spotter or set the safety pins whenever the set could fail.',
    ],
    donts: [
      'Never bench with a thumbless grip — the bar can roll back onto your chest or throat.',
      'Do not flare the elbows straight out to the sides; it loads the shoulder joint instead of the chest.',
      'Do not bounce the bar off the chest to get it moving.',
      'Do not let the hips lift off the bench to push a weight you cannot press flat.',
    ],
  },
  'Incline Barbell Press': {
    dos: [
      'Set the bench to about 30 degrees and keep your upper back flat against it.',
      'Lower to the upper chest just under the collarbone, and press up and slightly back.',
      'Keep your shoulder blades pinned back the whole set.',
    ],
    donts: [
      'Do not set the bench steeper than 45 degrees — the front shoulder takes the work and the chest stops getting any.',
      'Do not let the bar drift down towards the belly; it puts the load on your wrists.',
      'Do not shrug the shoulders up towards your ears as you press.',
    ],
  },
  'Dumbbell Bench Press': {
    dos: [
      'Sit on the end of the bench with the dumbbells on your thighs, then lie back and let your legs kick them into place.',
      'Lower until your elbows are level with your torso, no further.',
      'Keep the dumbbells over your elbows rather than wandering towards your head.',
    ],
    donts: [
      'Do not drop the dumbbells behind your head to finish a rep — set them down on your chest first, then sit up.',
      'Do not clash the dumbbells together at the top; it takes the tension off the chest.',
      'Do not let one arm run ahead of the other.',
    ],
  },
  'Incline Dumbbell Press': {
    dos: [
      'Keep the bench at 30 degrees and your head in contact with the pad.',
      'Press in a slight arc so the dumbbells finish over the upper chest.',
      'Lower slowly — the stretch at the bottom is most of the work here.',
    ],
    donts: [
      'Do not stop the descent short out of habit; the lower half of the range is where the upper chest earns its name.',
      'Do not let the elbows sink far below the shoulder line under a heavy weight.',
      'Do not arch off the bench to finish a rep.',
    ],
  },
  'Decline Barbell Press': {
    dos: [
      'Lock your legs into the pads before you unrack, so you are not sliding.',
      'Have a spotter hand you the bar — getting it out of the rack on a decline is the awkward part.',
      'Lower to the lower chest and press straight up.',
    ],
    donts: [
      'Do not train this one to failure alone; getting out from under a failed decline press is genuinely hard.',
      'Do not let your head come off the pad.',
      'Skip it if lying head-down leaves you dizzy or flushed.',
    ],
  },
  'Push-up': {
    dos: [
      'Set your hands just outside shoulder width and keep them under the elbows.',
      'Hold a straight line from ear to ankle and squeeze the glutes to keep it there.',
      'Lower until the chest is a fist off the floor.',
      'Push the floor away at the top and let the shoulder blades spread.',
    ],
    donts: [
      'Do not let the hips sag — the lower back takes the load the chest should.',
      'Do not lead with your chin while the chest stays high.',
      'Do not let the elbows flare straight out to the sides.',
    ],
  },
  'Incline Push-up': {
    dos: [
      'Put your hands on a bench or bar — the higher the hands, the easier the rep.',
      'Keep the same straight line from ear to ankle as a floor push-up.',
      'Lower the support as you get stronger rather than adding reps forever.',
    ],
    donts: [
      'Do not use a surface that can slide or tip.',
      'Do not let the hips lead the way up.',
    ],
  },
  'Decline Push-up': {
    dos: [
      'Set the feet on a bench and the hands on the floor, shoulders stacked over the wrists.',
      'Keep the ribs down so the lower back does not take over.',
    ],
    donts: [
      'Do not raise the feet so high that the movement becomes a shoulder press.',
      'Do not let the lower back dip — this version makes that much easier to do.',
    ],
  },
  'Chest Dip': {
    dos: [
      'Lean the torso forward and let the elbows travel slightly out — that is what makes it a chest dip.',
      'Lower until you feel the stretch across the chest and no further.',
      'Keep the shoulders pulled down away from the ears at the bottom.',
    ],
    donts: [
      'Do not sink into a deep bottom position where the shoulders roll forward — this is the position that injures people on dips.',
      'Do not swing the legs to generate momentum.',
      'Avoid this one entirely if you have a history of shoulder impingement; use a press instead.',
    ],
  },
  'Machine Chest Press': {
    dos: [
      'Set the seat so the handles sit at mid-chest height before your first rep.',
      'Keep your back against the pad through the whole range.',
      'Control the weight back rather than letting the stack pull your arms in.',
    ],
    donts: [
      'Do not let the elbows go far behind the torso at the back of the movement.',
      'Do not lock out hard and bang the plates.',
    ],
  },
  'Cable Fly': {
    dos: [
      'Keep a soft, fixed bend in the elbows and open and close at the shoulder only.',
      'Bring the hands together in front of the chest and pause for a second.',
      'Step forward enough that there is tension on the cables at the stretch.',
    ],
    donts: [
      'Do not turn it into a press by bending and straightening the elbows.',
      'Do not go so heavy that the stretch yanks the shoulders back.',
    ],
  },
  'Dumbbell Fly': {
    dos: [
      'Hold a fixed slight elbow bend and lower in a wide arc.',
      'Stop when the upper arms reach torso level.',
      'Use a weight you can control at the bottom, not one you can only finish at the top.',
    ],
    donts: [
      'Do not let the dumbbells drop below the bench line — that is where shoulders and pec tendons get hurt.',
      'Do not straighten the arms fully under load.',
    ],
  },
  'Pec Deck': {
    dos: [
      'Set the seat so the handles are level with mid-chest and the elbows sit level with the shoulders.',
      'Squeeze for a beat where the pads meet.',
    ],
    donts: [
      'Do not set the starting stretch wider than feels comfortable on the shoulder.',
      'Do not let the pads fly back and snatch your arms open.',
    ],
  },
  'Svend Press': {
    dos: [
      'Press the plates hard together the whole time — the squeeze is the exercise.',
      'Push straight out from the chest and bring it back along the same line.',
    ],
    donts: [
      'Do not expect weight to matter here; a light plate squeezed hard beats a heavy one held loose.',
      'Do not let the plates drift up towards the chin.',
    ],
  },
  'Landmine Press': {
    dos: [
      'Stand with a staggered stance and press up and in along the bar angle.',
      'Keep the ribs down so the press does not become a lower-back arch.',
      'Work one arm at a time and match the reps.',
    ],
    donts: [
      'Do not lean back to finish the rep.',
      'Do not let the elbow drift far out from the body on the way down.',
    ],
  },
  'Smith Machine Bench Press': {
    dos: [
      'Set the bench position first so the fixed bar path lands on your lower chest.',
      'Learn where the safety catches are and set them before you lie down.',
    ],
    donts: [
      'Do not fight the fixed path — if the bar meets your chest at the throat or the belly, move the bench, not your shoulders.',
      'Do not treat it as equivalent to a free bar; the machine balances the load for you.',
    ],
  },
  'Floor Press': {
    dos: [
      'Let the upper arms rest on the floor for a beat at the bottom.',
      'Keep the heels planted and the ribs down.',
      'Use it when the deep stretch of a bench press bothers your shoulder.',
    ],
    donts: [
      'Do not bounce the elbows off the floor.',
      'Do not arch the back to shorten the range.',
    ],
  },
  'Resistance Band Chest Press': {
    dos: [
      'Anchor the band at chest height behind you and check the anchor holds before loading it.',
      'Press forward and resist the band on the way back.',
    ],
    donts: [
      'Do not use a frayed or nicked band — they fail suddenly and at face height.',
      'Do not anchor to anything that can swing loose, such as a door handle.',
    ],
  },

  // -------------------------------------------------------------- back ---
  Deadlift: {
    dos: [
      'Set the bar over mid-foot, take the slack out of it, and get your chest up before you pull.',
      'Push the floor away and let the bar drag up your legs.',
      'Brace as if someone is about to tap your stomach, and hold that brace for the whole rep.',
      'Lock out by standing tall — hips and knees together, not hips first.',
    ],
    donts: [
      'Do not let your back round under a heavy bar; this is the one mistake on this list that reliably injures people.',
      'Do not jerk the bar off the floor from a slack start.',
      'Do not lean back or hitch at the top to prove the lockout.',
      'Do not drop a rep and immediately start the next — reset your position every time.',
    ],
  },
  'Romanian Deadlift': {
    dos: [
      'Start standing with the bar at the hips and push the hips back rather than bending the knees.',
      'Keep the bar in contact with your thighs on the way down.',
      'Stop where your hamstrings stop stretching, usually mid-shin.',
      'Keep a small fixed knee bend throughout.',
    ],
    donts: [
      'Do not chase the floor — going lower than your hamstrings allow is what rounds the back.',
      'Do not turn it into a squat by bending the knees as you descend.',
      'Do not let the bar swing away from your legs.',
    ],
  },
  'Pull-up': {
    dos: [
      'Start from a full hang with the shoulders pulled down, not loose.',
      'Lead with the elbows down towards the ribs and finish with the chin clear of the bar.',
      'Lower all the way under control.',
    ],
    donts: [
      'Do not kick and swing to get up unless you are deliberately training kipping pull-ups.',
      'Do not shorten the bottom of the range just to add reps.',
      'Do not drop from the top onto straight arms.',
    ],
  },
  'Chin-up': {
    dos: [
      'Take an underhand grip at about shoulder width.',
      'Pull the elbows down and in and keep the chest up.',
    ],
    donts: [
      'Do not grip wider than the shoulders underhand — it puts the strain on the elbow and wrist.',
      'Do not let the shoulders roll forward at the bottom.',
    ],
  },
  'Assisted Pull-up': {
    dos: [
      'Set the assistance so the last two reps are genuinely hard.',
      'Reduce the help as you get stronger rather than adding reps.',
      'Use the same full range you would on an unassisted pull-up.',
    ],
    donts: [
      'Do not stand on the pad to reposition mid-set; step off and reset.',
      'Do not push the assistance so high that the set stops being a pull-up.',
    ],
  },
  'Lat Pulldown': {
    dos: [
      'Set the thigh pad so you are not lifted out of the seat.',
      'Pull the bar to the top of your chest and lead with the elbows.',
      'Let the bar rise all the way up and feel the lats stretch between reps.',
    ],
    donts: [
      'Never pull the bar behind your neck — it forces the shoulder into its weakest position for no extra benefit.',
      'Do not lean far back and turn it into a row.',
      'Do not let the stack yank your arms straight at the top.',
    ],
  },
  'Close-grip Lat Pulldown': {
    dos: [
      'Keep the torso close to upright and pull the handle to the upper chest.',
      'Pause briefly at the bottom and squeeze the shoulder blades down.',
    ],
    donts: [
      'Do not rock back and forth to move the weight.',
      'Do not finish the rep by shrugging the shoulders up.',
    ],
  },
  'Barbell Bent-over Row': {
    dos: [
      'Hinge to around 45 degrees and hold that angle for every rep.',
      'Pull the bar to the lower ribs or belly, not the chest.',
      'Brace hard — the lower back holds the position while the arms work.',
    ],
    donts: [
      'Do not let the torso rise as the set gets hard; that is a different exercise with a heavier weight.',
      'Do not round the lower back to reach the bar.',
      'Do not jerk the bar up with the hips.',
    ],
  },
  'Pendlay Row': {
    dos: [
      'Set the bar down on the floor between every rep and restart from a dead stop.',
      'Keep the torso roughly parallel to the floor.',
      'Pull explosively to the lower chest.',
    ],
    donts: [
      'Do not let the torso pop up to help the pull.',
      'Do not try it with a rounded back or a weight that forces one.',
    ],
  },
  'Dumbbell Row': {
    dos: [
      'Support yourself on a bench so your lower back is not holding the position.',
      'Pull the dumbbell back towards the hip, not straight up to the shoulder.',
      'Let the shoulder blade move — reach forward at the bottom, squeeze back at the top.',
    ],
    donts: [
      'Do not twist the torso up to finish the rep.',
      'Do not let the supporting shoulder collapse towards the bench.',
    ],
  },
  'Seated Cable Row': {
    dos: [
      'Keep a slight knee bend and sit tall.',
      'Pull to the belly and hold the squeeze for a beat.',
      'Let the arms extend fully between reps without the torso collapsing forward.',
    ],
    donts: [
      'Do not rock back and forth from the hips to move the stack.',
      'Do not round forward at the stretch under a heavy weight.',
      'Do not lock the knees straight.',
    ],
  },
  'Chest-supported Row': {
    dos: [
      'Set the pad so your chest is supported and your arms hang clear.',
      'Pull the elbows back past the torso and squeeze.',
    ],
    donts: [
      'Do not push off the pad with your chest to help the pull.',
      'Do not shrug at the top of the rep.',
    ],
  },
  'T-bar Row': {
    dos: [
      'Set your feet either side of the bar and hinge with a flat back.',
      'Pull to the lower chest and control the weight down.',
    ],
    donts: [
      'Do not stand up as you pull.',
      'Do not let the plates crash down onto the stop between reps.',
    ],
  },
  'Inverted Row': {
    dos: [
      'Set the bar so the hardest version you can do with a straight body is the one you are doing.',
      'Keep a straight line from heels to head and pull your chest to the bar.',
      'Squeeze the glutes to hold the plank position.',
    ],
    donts: [
      'Do not let the hips sag below the line.',
      'Do not shorten the range by stopping before the chest reaches the bar.',
    ],
  },
  'Straight-arm Pulldown': {
    dos: [
      'Hold a fixed slight elbow bend and move only at the shoulder.',
      'Pull the bar down to the thighs and feel the lats, not the triceps.',
    ],
    donts: [
      'Do not bend and straighten the elbows — that makes it a pushdown.',
      'Do not lean so far forward that the lower back holds the load.',
    ],
  },
  'Face Pull': {
    dos: [
      'Set the cable at about head height and pull the rope towards your face.',
      'Finish with the hands either side of your head and the elbows high.',
      'Keep it light and controlled; this is a posture exercise, not a strength lift.',
    ],
    donts: [
      'Do not lean back and row it to your chest.',
      'Do not go heavy enough that the shoulders roll forward.',
    ],
  },
  Shrug: {
    dos: [
      'Lift the shoulders straight up towards the ears and lower them under control.',
      'Let the arms hang — they are hooks, not movers.',
    ],
    donts: [
      'Do not roll the shoulders backwards in a circle; it grinds the joint and adds nothing.',
      'Do not bend the elbows to help.',
    ],
  },
  'Back Extension': {
    dos: [
      'Set the pad just below the hip bone so your hips can move freely.',
      'Hinge down and come back up to a straight body, no further.',
      'Squeeze the glutes at the top.',
    ],
    donts: [
      'Do not swing up past straight into an arch — the lower back is taking that at the end of its range.',
      'Do not add weight until the bodyweight version is smooth and controlled.',
    ],
  },
  'Rack Pull': {
    dos: [
      'Set the pins just below the knee and the bar against your legs.',
      'Brace and push the floor away rather than pulling with the arms.',
    ],
    donts: [
      'Do not let the heavy weight you can handle here pull you into a rounded back.',
      'Do not drop the bar onto the pins from the top.',
    ],
  },
  'Single-arm Cable Row': {
    dos: [
      'Let the shoulder blade travel forward at the stretch and pull it back at the finish.',
      'Keep the hips square to the machine.',
      'Match your reps on both sides.',
    ],
    donts: [
      'Do not rotate the torso to finish the pull.',
      'Do not let the free hand brace against your thigh and push.',
    ],
  },

  // --------------------------------------------------------- shoulders ---
  'Overhead Press': {
    dos: [
      'Grip just outside shoulder width and start with the bar on the front of the shoulders.',
      'Move your head back out of the way, press up, and bring it back under the bar at the top.',
      'Finish with the bar over the middle of your feet, arms locked and ribs down.',
      'Squeeze the glutes to stop the lower back arching.',
    ],
    donts: [
      'Do not lean back so the press becomes an incline bench press done standing.',
      'Do not press around your face — the bar needs a straight line, so the head moves instead.',
      'Do not let the bar drift forward of the shoulders at the bottom.',
    ],
  },
  'Seated Dumbbell Shoulder Press': {
    dos: [
      'Set the backrest upright and keep your back in contact with it.',
      'Start with the dumbbells at ear height and the elbows slightly in front of the body.',
      'Press up and slightly together.',
    ],
    donts: [
      'Do not let the elbows go wide and the hands drop below the ears — that is the shoulder position that causes trouble.',
      'Do not arch the lower back off the pad to finish a rep.',
      'Do not bang the dumbbells together overhead.',
    ],
  },
  'Arnold Press': {
    dos: [
      'Start with the palms facing you and rotate them outwards as you press.',
      'Keep the rotation smooth and the weight moderate.',
    ],
    donts: [
      'Do not go heavy on this one; the rotation under load is where shoulders complain.',
      'Do not rush the turn — rotate, then press, not both in a jerk.',
    ],
  },
  'Machine Shoulder Press': {
    dos: [
      'Set the seat so the handles start at shoulder height.',
      'Keep your back on the pad and press straight up.',
    ],
    donts: [
      'Do not set the seat so low that the handles start behind your shoulder line.',
      'Do not lock out hard and let the plates slam.',
    ],
  },
  'Lateral Raise': {
    dos: [
      'Lead with the elbows and raise to shoulder height, no higher.',
      'Keep a slight forward lean and a soft elbow bend.',
      'Lower slowly — this one is almost entirely about control.',
    ],
    donts: [
      'Do not swing the dumbbells up with the hips; a lighter weight raised cleanly builds more shoulder.',
      'Do not raise above shoulder height under load.',
      'Do not shrug the traps up to finish the rep.',
    ],
  },
  'Cable Lateral Raise': {
    dos: [
      'Set the cable at the lowest pulley and cross it behind you.',
      'Raise to shoulder height and resist all the way down.',
    ],
    donts: [
      'Do not lean away from the machine to get more range.',
      'Do not let the cable snap your arm back down.',
    ],
  },
  'Front Raise': {
    dos: [
      'Raise to shoulder height with a soft elbow bend.',
      'Keep the ribs down and the torso still.',
    ],
    donts: [
      'Do not rock the hips forward and back to swing the weight up.',
      'Do not raise far above the shoulder; the work is already done.',
    ],
  },
  'Rear Delt Fly': {
    dos: [
      'Hinge forward so your torso is close to parallel with the floor.',
      'Lead with the elbows and open the arms out to the sides.',
      'Keep it light — the rear shoulder is a small muscle.',
    ],
    donts: [
      'Do not let it turn into a row by pulling the elbows back past the body.',
      'Do not round the lower back in the hinge.',
    ],
  },
  'Reverse Pec Deck': {
    dos: [
      'Set the handles so your arms start in front of you at shoulder height.',
      'Open out and squeeze the shoulder blades together for a beat.',
    ],
    donts: [
      'Do not push the arms far behind the torso.',
      'Do not let your chest come off the pad to add range.',
    ],
  },
  'Upright Row': {
    dos: [
      'Pull to chest height only and stop there.',
      'Use a grip at least shoulder width, or a wider one still.',
      'Keep the elbows level with or below the hands.',
    ],
    donts: [
      'Do not pull above chest height — the shoulder is pinched at the top of this movement, which is why many coaches drop it entirely.',
      'Do not use a narrow grip; it makes the pinch worse.',
      'Replace it with a face pull or lateral raise if your shoulder complains at all.',
    ],
  },
  'Push Press': {
    dos: [
      'Dip at the knees, drive up with the legs, and let the arms finish the press.',
      'Keep the bar path straight by moving your head back out of the way.',
      'Lock out overhead with the ribs down.',
    ],
    donts: [
      'Do not dip deep — this is a short, sharp knee bend, not a squat.',
      'Do not lean back under the bar at the top.',
    ],
  },
  'Pike Push-up': {
    dos: [
      'Walk the feet in until the hips are high and the torso is close to vertical.',
      'Lower the crown of your head towards the floor between your hands.',
    ],
    donts: [
      'Do not let the elbows flare straight out to the sides.',
      'Do not let the hips drop and turn it into a flat push-up.',
    ],
  },
  'Band Pull-apart': {
    dos: [
      'Hold the band at chest height with straight arms and pull it apart to the chest.',
      'Squeeze the shoulder blades together at the end of each rep.',
      'Use a band light enough to do twenty clean reps.',
    ],
    donts: [
      'Do not bend the elbows to get more range.',
      'Do not check the band for nicks only after it snaps.',
    ],
  },
  'Landmine Lateral Raise': {
    dos: [
      'Hold the end of the bar with one hand and raise across and out to shoulder height.',
      'Keep the torso still and the ribs down.',
    ],
    donts: [
      'Do not lean away to counterbalance the bar.',
      'Do not raise past shoulder height.',
    ],
  },
  'Cable External Rotation': {
    dos: [
      'Set the cable at elbow height and keep the elbow pinned to your side.',
      'Rotate the forearm out, not up, and go light.',
      'Treat it as prehab work — high reps, low weight.',
    ],
    donts: [
      'Do not let the elbow drift away from the ribs.',
      'Do not add weight until the movement is pure rotation.',
    ],
  },
  'Dumbbell Shrug to Upright Row': {
    dos: [
      'Shrug first, then pull the elbows up to chest height.',
      'Keep the dumbbells close to the body.',
    ],
    donts: [
      'Do not pull above chest height.',
      'Do not swing the weight up with the hips.',
    ],
  },

  // -------------------------------------------------------------- arms ---
  'Barbell Curl': {
    dos: [
      'Keep the elbows at your sides and move only the forearms.',
      'Lower all the way until the arms are straight.',
      'Keep the wrists neutral rather than curled back.',
    ],
    donts: [
      'Do not swing the bar up with the lower back; that is a back exercise with a heavy bar.',
      'Do not let the elbows travel forward to finish the rep.',
      'Switch to an EZ bar if a straight bar hurts your wrists — there is nothing to prove here.',
    ],
  },
  'Dumbbell Curl': {
    dos: [
      'Curl with the palm turning up as you lift.',
      'Keep the upper arm still and the elbow at your side.',
      'Lower slowly to a full stretch.',
    ],
    donts: [
      'Do not rock the torso to start the rep.',
      'Do not stop halfway down between reps.',
    ],
  },
  'Hammer Curl': {
    dos: [
      'Keep the palms facing each other the whole way.',
      'Hold the elbows against your ribs.',
    ],
    donts: [
      'Do not swing the dumbbells across the body.',
      'Do not let the shoulders roll forward as you curl.',
    ],
  },
  'Incline Dumbbell Curl': {
    dos: [
      'Set the bench at about 45 degrees and let the arms hang straight down behind the body.',
      'Keep the upper arms still — the stretched start is the point of this version.',
    ],
    donts: [
      'Do not swing the elbows forward to make the first inches easier.',
      'Do not use the weight you use standing; the stretched position is harder.',
    ],
  },
  'Preacher Curl': {
    dos: [
      'Set the pad so your armpits rest on top of it and the upper arms are fully supported.',
      'Lower under control all the way.',
    ],
    donts: [
      'Do not drop the weight fast at the bottom — the straight-arm position is where biceps tendons tear.',
      'Do not let your elbows lift off the pad.',
    ],
  },
  'Cable Curl': {
    dos: [
      'Stand far enough back that there is tension at the bottom of the rep.',
      'Keep the elbows pinned and the torso still.',
    ],
    donts: [
      'Do not lean back to move a heavier stack.',
      'Do not let the stack pull your arms straight at speed.',
    ],
  },
  'Concentration Curl': {
    dos: [
      'Brace the back of the upper arm against the inside of your thigh.',
      'Curl slowly and squeeze at the top.',
    ],
    donts: [
      'Do not push with the leg to help the arm.',
      'Do not round the back heavily to reach the bottom.',
    ],
  },
  'Tricep Pushdown': {
    dos: [
      'Keep the elbows at your sides and straighten the arms fully.',
      'Keep the torso upright with a slight forward lean.',
    ],
    donts: [
      'Do not let the elbows drift forward and turn it into a press.',
      'Do not lean over the bar and push with your bodyweight.',
    ],
  },
  'Rope Pushdown': {
    dos: [
      'Spread the rope apart at the bottom and turn the little fingers out.',
      'Keep the elbows fixed at your sides.',
    ],
    donts: [
      'Do not shrug the shoulders up as you push down.',
      'Do not bounce the stack at the top.',
    ],
  },
  'Overhead Tricep Extension': {
    dos: [
      'Keep the elbows pointing forward and close to the head.',
      'Lower until you feel the stretch behind the upper arm.',
      'Keep the ribs down so the lower back does not arch.',
    ],
    donts: [
      'Do not let the elbows flare out to the sides.',
      'Do not arch the back to get the weight overhead — if you have to, it is too heavy.',
    ],
  },
  'Skull Crusher': {
    dos: [
      'Keep the upper arms vertical or angled slightly back and bend only at the elbow.',
      'Lower to just behind the forehead under control.',
      'Use an EZ bar if a straight bar bothers your elbows.',
    ],
    donts: [
      'Do not lower a heavy bar fast towards your face — the name is a joke about a real outcome.',
      'Do not let the upper arms swing back and forth to help.',
    ],
  },
  'Close-grip Bench Press': {
    dos: [
      'Set the hands roughly shoulder width, not narrower.',
      'Keep the elbows tucked close to the body and lower to the lower chest.',
    ],
    donts: [
      'Do not grip so narrow that your wrists bend back — that is where the wrist pain comes from.',
      'Do not flare the elbows out; the whole point is keeping them in.',
    ],
  },
  'Tricep Dip': {
    dos: [
      'Keep the torso close to upright and the elbows tracking back.',
      'Lower until the upper arms are about parallel to the floor.',
    ],
    donts: [
      'Do not drop into a deep bottom position with the shoulders rolled forward.',
      'Do not swing the legs to get back up.',
    ],
  },
  'Bench Dip': {
    dos: [
      'Keep your back close to the bench as you lower.',
      'Bend the knees to make it easier, straighten them to make it harder.',
    ],
    donts: [
      'Do not let your hips drift forward away from the bench; it puts the whole load on the front of the shoulder.',
      'Do not go so deep that the shoulders roll forward.',
    ],
  },
  'Diamond Push-up': {
    dos: [
      'Put the hands together under the chest with thumbs and index fingers touching.',
      'Keep the elbows brushing past the ribs.',
    ],
    donts: [
      'Do not let the elbows flare out to the sides.',
      'Do not force it if it pinches your wrists — widen the hands slightly.',
    ],
  },
  'Wrist Curl': {
    dos: [
      'Rest the forearms on a bench or your thighs and move only the wrists.',
      'Keep the weight light and the reps high.',
    ],
    donts: [
      'Do not load this heavily; the wrist joint gains nothing and complains quickly.',
      'Do not let the bar roll out of your fingers at the bottom.',
    ],
  },
  'Reverse Curl': {
    dos: [
      'Hold the bar with palms down and keep the wrists straight.',
      'Keep the elbows at your sides.',
    ],
    donts: [
      'Do not expect your normal curl weight — this one is always lighter.',
      'Do not let the wrists collapse back under the bar.',
    ],
  },
  "Farmer's Walk": {
    dos: [
      'Stand tall with the shoulders back and walk with short, deliberate steps.',
      'Grip hard and breathe — do not hold your breath for the whole walk.',
      'Set the weights down deliberately rather than dropping them.',
    ],
    donts: [
      'Do not let one shoulder sag lower than the other.',
      'Do not walk until the grip fails and the weight lands on your feet.',
      'Do not lean back to counterbalance.',
    ],
  },

  // -------------------------------------------------------------- legs ---
  'Barbell Back Squat': {
    dos: [
      'Set the bar on your upper back, not your neck, and squeeze the shoulder blades to make a shelf.',
      'Brace, break at the hips and knees together, and sit between your feet.',
      'Push the knees out over the toes as you descend.',
      'Go as deep as you can keep a neutral spine, and drive the whole foot into the floor coming up.',
    ],
    donts: [
      'Do not let the knees cave inwards — that is the one to fix first, every time.',
      'Do not let the heels lift off the floor.',
      'Do not round the lower back at the bottom to chase extra depth.',
      'Do not set the safety pins after your warm-up instead of before it.',
    ],
  },
  'Front Squat': {
    dos: [
      'Rest the bar on the front of the shoulders and keep the elbows high.',
      'Stay upright — the torso angle is what makes it a front squat.',
      'Keep the bar over mid-foot throughout.',
    ],
    donts: [
      'Do not let the elbows drop; the bar follows them down and off your shoulders.',
      'Do not hold the bar in your hands rather than on your shoulders.',
      'Do not lean forward out of the bottom.',
    ],
  },
  'Goblet Squat': {
    dos: [
      'Hold the weight at chest height against your sternum and keep the elbows in.',
      'Sit down between the feet and keep the chest up.',
      'Use it to learn squat depth before adding a bar.',
    ],
    donts: [
      'Do not let the weight pull you forward onto your toes.',
      'Do not round the upper back to hold the dumbbell.',
    ],
  },
  'Leg Press': {
    dos: [
      'Set the seat so your knees reach about 90 degrees without the hips rolling up.',
      'Keep the whole foot on the platform and push through the middle of it.',
      'Stop the descent before your lower back lifts off the pad.',
    ],
    donts: [
      'Never lock the knees out hard and bang the stack.',
      'Do not let the lower back round off the pad at the bottom — this is the most common leg press injury.',
      'Do not place your hands on your knees to push.',
    ],
  },
  'Hack Squat': {
    dos: [
      'Set the feet flat and mid-platform and keep the back against the pad.',
      'Descend under control and drive up through the whole foot.',
    ],
    donts: [
      'Do not let the hips roll off the bottom of the pad at depth.',
      'Do not release the safety handles before you are standing.',
    ],
  },
  'Bulgarian Split Squat': {
    dos: [
      'Set the back foot on a bench and the front foot far enough forward that the front shin stays near vertical.',
      'Lower straight down until the back knee is just off the floor.',
      'Keep the weight in the front leg.',
    ],
    donts: [
      'Do not push off the back foot to stand up.',
      'Do not set the bench so high that the hip is forced into an arch.',
      'Do not rush your first session with these; they produce real soreness.',
    ],
  },
  'Walking Lunge': {
    dos: [
      'Step out far enough that the front knee stays over the foot, not past the toes at an angle.',
      'Lower straight down and keep the torso upright.',
      'Push through the front foot to step into the next rep.',
    ],
    donts: [
      'Do not let the front knee drop inwards.',
      'Do not take short, choppy steps that drive the knee far past the foot.',
    ],
  },
  'Reverse Lunge': {
    dos: [
      'Step backwards and lower the back knee towards the floor.',
      'Keep your weight on the front foot and the torso upright.',
      'Choose this one over a forward lunge if your knees are sensitive.',
    ],
    donts: [
      'Do not let the front heel lift as you come up.',
      'Do not twist the hips as you step back.',
    ],
  },
  'Step-up': {
    dos: [
      'Use a box height where your knee is at or just below hip level at the start.',
      'Drive up through the stepping leg without pushing off the floor with the other.',
      'Lower under control rather than dropping back down.',
    ],
    donts: [
      'Do not bounce off the trailing foot to get up.',
      'Do not use a box so high that the hip has to wrench you over the top.',
    ],
  },
  'Leg Extension': {
    dos: [
      'Set the back pad so your knees line up with the machine pivot.',
      'Straighten the leg and pause for a beat at the top.',
      'Lower under control.',
    ],
    donts: [
      'Do not swing the weight up and drop it back.',
      'Do not go heavy on this one with a history of knee pain; shorten the range instead.',
    ],
  },
  'Lying Leg Curl': {
    dos: [
      'Line your knees up just past the edge of the pad.',
      'Curl all the way and lower slowly.',
      'Keep the hips down on the bench.',
    ],
    donts: [
      'Do not lift the hips off the pad to finish the rep.',
      'Do not let the weight drop and yank the knee straight.',
    ],
  },
  'Seated Leg Curl': {
    dos: [
      'Set the thigh pad snug so your legs do not lift.',
      'Curl under the bench and control the return.',
    ],
    donts: [
      'Do not slide forward in the seat as you curl.',
      'Do not let the stack snap the legs straight.',
    ],
  },
  'Nordic Hamstring Curl': {
    dos: [
      'Anchor the ankles firmly and lower as slowly as you can.',
      'Catch yourself with your hands and push back up until you are strong enough not to.',
      'Start with a very small range — even a few degrees is work.',
    ],
    donts: [
      'Do not attempt a full rep before you can control the top third; this exercise produces severe soreness when rushed.',
      'Do not let the hips bend to shorten the lever.',
    ],
  },
  'Standing Calf Raise': {
    dos: [
      'Rise all the way onto the toes and pause at the top.',
      'Let the heels drop below the step for a full stretch.',
      'Keep the knees straight but not locked hard.',
    ],
    donts: [
      'Do not bounce quickly through a short range.',
      'Do not bend the knees to push the weight up.',
    ],
  },
  'Seated Calf Raise': {
    dos: [
      'Set the pad across the lower thighs, not the knees.',
      'Use a full range — all the way down, all the way up.',
    ],
    donts: [
      'Do not let the pad sit directly on the kneecap.',
      'Do not shorten the range as the set gets hard.',
    ],
  },
  'Sissy Squat': {
    dos: [
      'Hold on to something for balance and lean back as the knees travel forward.',
      'Start with a small range and build up.',
    ],
    donts: [
      'Do not attempt this with knee pain or a history of knee injury.',
      'Do not add weight until the bodyweight version is comfortable.',
    ],
  },
  'Box Squat': {
    dos: [
      'Sit back onto the box and touch it with control.',
      'Keep the shins near vertical as you sit back.',
      'Drive up without rocking.',
    ],
    donts: [
      'Do not drop onto the box — landing hard compresses the spine.',
      'Do not relax at the bottom and then bounce off.',
    ],
  },
  'Smith Machine Squat': {
    dos: [
      'Find the foot position where the fixed bar path feels vertical over your hips.',
      'Set the safety catches before your first rep.',
    ],
    donts: [
      'Do not place your feet far out in front and lean into the bar; the knees take that.',
      'Do not treat the weight as equivalent to a free-bar squat.',
    ],
  },
  'Wall Sit': {
    dos: [
      'Slide down until the thighs are about parallel to the floor.',
      'Keep the whole back against the wall and breathe normally.',
    ],
    donts: [
      'Do not hold your breath through the set.',
      'Do not rest your hands on your thighs to take the load.',
    ],
  },
  'Jump Squat': {
    dos: [
      'Land softly on the whole foot with the knees bent and tracking out.',
      'Reset your position between reps rather than chaining them when tired.',
      'Keep the sets short — this is a power exercise, not a conditioning one.',
    ],
    donts: [
      'Do not land on straight legs.',
      'Do not let the knees cave on landing.',
      'Do not add a loaded bar to jump squats.',
    ],
  },

  // ------------------------------------------------------------ glutes ---
  'Hip Thrust': {
    dos: [
      'Set the shoulder blades on the bench edge and the feet so the shins are vertical at the top.',
      'Tuck the ribs down and finish by squeezing the glutes, not by arching the back.',
      'Use a pad — the bar on bare hips is the reason people stop doing these.',
    ],
    donts: [
      'Do not hyperextend the lower back at the top; stop when the hips are level with the knees and shoulders.',
      'Do not push through the toes with the heels lifted.',
      'Do not let the chin lift and the head drive back into the bench.',
    ],
  },
  'Glute Bridge': {
    dos: [
      'Keep the feet close enough that you feel the glutes rather than the hamstrings.',
      'Squeeze at the top for a beat and lower under control.',
    ],
    donts: [
      'Do not arch the lower back at the top.',
      'Do not let the knees fall outwards.',
    ],
  },
  'Cable Kickback': {
    dos: [
      'Keep the working leg nearly straight and push back from the hip.',
      'Hold the torso still and square.',
    ],
    donts: [
      'Do not arch the lower back to get more range.',
      'Do not swing the leg and let momentum do the work.',
    ],
  },
  'Hip Abduction Machine': {
    dos: [
      'Sit upright and push the knees apart under control.',
      'Return slowly rather than letting the pads snap shut.',
    ],
    donts: [
      'Do not lean forward and back to add force.',
      'Do not set a weight that slams the pads closed between reps.',
    ],
  },
  'Banded Lateral Walk': {
    dos: [
      'Keep a slight knee bend and the feet pointing forward.',
      'Take controlled steps and keep tension on the band the whole time.',
    ],
    donts: [
      'Do not let the knees collapse inwards as you step.',
      'Do not shuffle with the feet dragging together.',
    ],
  },
  'Single-leg Romanian Deadlift': {
    dos: [
      'Hinge at the hip and let the free leg extend behind you as a counterweight.',
      'Keep the hips square to the floor.',
      'Hold something for balance while you learn it.',
    ],
    donts: [
      'Do not let the hip of the free leg rotate open.',
      'Do not round the back to reach lower.',
    ],
  },
  'Frog Pump': {
    dos: [
      'Turn the heels together and the knees out, then bridge up.',
      'Keep the reps high and the pace steady.',
    ],
    donts: [
      'Do not arch the lower back at the top.',
      'Do not need a heavy weight here; the position does the work.',
    ],
  },
  'Good Morning': {
    dos: [
      'Keep the bar high on the back and push the hips straight back.',
      'Stop where your hamstrings stop stretching.',
      'Start far lighter than you think — this is a hinge, not a squat.',
    ],
    donts: [
      'Do not round the lower back under the bar; the lever is long and the back is loaded the whole way.',
      'Do not go deep for the sake of depth.',
    ],
  },
  'Sumo Deadlift': {
    dos: [
      'Set a wide stance with the toes turned out and the shins against the bar.',
      'Push the knees out and the hips through as you stand.',
      'Keep the chest up and the bar close.',
    ],
    donts: [
      'Do not let the hips shoot up first and leave the bar behind.',
      'Do not let the knees cave in off the floor.',
    ],
  },
  'Step-through Lunge': {
    dos: [
      'Keep the weight on the standing leg and move the other through with control.',
      'Hold the torso upright and the hips square.',
    ],
    donts: [
      'Do not rush the transition and let the knee drop inwards.',
      'Do not let the standing heel lift.',
    ],
  },

  // -------------------------------------------------------------- core ---
  Plank: {
    dos: [
      'Stack the elbows under the shoulders and hold a straight line from ear to ankle.',
      'Squeeze the glutes and tuck the ribs down.',
      'Breathe normally throughout.',
      'Stop the set when the position breaks, not when the clock says so.',
    ],
    donts: [
      'Do not let the hips sag — a sagging plank trains the lower back to take the load.',
      'Do not lift the hips into a tent to make it easier.',
      'Do not hold your breath.',
    ],
  },
  'Side Plank': {
    dos: [
      'Stack the shoulder over the elbow and lift the hips until the body is one straight line.',
      'Keep the top hip from rolling backwards.',
    ],
    donts: [
      'Do not let the bottom shoulder collapse towards the floor.',
      'Do not let the hips drift back behind the line.',
    ],
  },
  'Dead Bug': {
    dos: [
      'Press the lower back flat into the floor and keep it there the whole set.',
      'Extend one arm and the opposite leg slowly.',
      'Move slowly — speed is how this one stops working.',
    ],
    donts: [
      'Do not let the lower back arch off the floor as the leg extends; shorten the range instead.',
      'Do not hold your breath.',
    ],
  },
  'Hanging Leg Raise': {
    dos: [
      'Start from a hang with the shoulders engaged, not loose.',
      'Tilt the pelvis and curl the legs up rather than just swinging them.',
      'Lower under control.',
    ],
    donts: [
      'Do not swing back and forth to generate the lift.',
      'Do not arch hard at the bottom of each rep.',
    ],
  },
  'Hanging Knee Raise': {
    dos: [
      'Bring the knees up towards the chest and curl the hips under at the top.',
      'Control the way down.',
    ],
    donts: [
      'Do not let the body swing like a pendulum.',
      'Do not drop the legs and bounce into the next rep.',
    ],
  },
  'Captain Chair Knee Raise': {
    dos: [
      'Press the forearms down into the pads and keep the back against the rest.',
      'Raise the knees and curl the pelvis slightly at the top.',
    ],
    donts: [
      'Do not swing the legs or lean back for momentum.',
      'Do not let the shoulders ride up around your ears.',
    ],
  },
  'Cable Crunch': {
    dos: [
      'Kneel facing away or towards the stack with the rope beside your head.',
      'Curl the spine down by shortening the distance from ribs to hips.',
      'Keep the hips fixed in place.',
    ],
    donts: [
      'Do not hinge at the hips — that turns it into a pulldown with your abs along for the ride.',
      'Do not pull with the arms.',
    ],
  },
  Crunch: {
    dos: [
      'Curl the shoulders off the floor and squeeze, then lower slowly.',
      'Keep the hands beside the head without pulling on it.',
    ],
    donts: [
      'Do not yank your head forward with your hands.',
      'Do not try to sit all the way up; the crunch is a short movement.',
    ],
  },
  'Bicycle Crunch': {
    dos: [
      'Rotate the ribcage towards the opposite knee rather than just moving the elbow.',
      'Keep the pace moderate and controlled.',
    ],
    donts: [
      'Do not pull your head across with your hands.',
      'Do not let the lower back arch as the leg extends.',
    ],
  },
  'Russian Twist': {
    dos: [
      'Rotate through the ribcage and keep the chest up.',
      'Keep it light and controlled.',
    ],
    donts: [
      'Do not whip the weight from side to side; loaded rotation at speed is hard on the lower back.',
      'Do not round the back to lean away from the weight.',
    ],
  },
  'Pallof Press': {
    dos: [
      'Stand side-on to the cable and press straight out from the chest.',
      'Resist the pull — nothing should rotate.',
      'Hold the extended position for a beat.',
    ],
    donts: [
      'Do not let the torso twist towards the machine.',
      'Do not go heavy enough that you have to lean away.',
    ],
  },
  'Ab Wheel Rollout': {
    dos: [
      'Keep the ribs tucked down and roll out only as far as you can hold that position.',
      'Start from the knees and build range gradually.',
    ],
    donts: [
      'Do not let the lower back arch as you extend; that is the injury, and it happens at the far end of the roll.',
      'Do not roll out further than you can pull back.',
    ],
  },
  'Mountain Climber': {
    dos: [
      'Keep the shoulders stacked over the hands and the hips level.',
      'Drive the knees towards the chest at a pace you can hold.',
    ],
    donts: [
      'Do not let the hips bounce up and down.',
      'Do not let the shoulders drift behind the hands.',
    ],
  },
  'Hollow Body Hold': {
    dos: [
      'Press the lower back into the floor first, then lift the legs and shoulders.',
      'Bend the knees or hug the arms in to make it easier.',
    ],
    donts: [
      'Do not let the lower back lift off the floor — raise the legs higher instead.',
      'Do not hold your breath.',
    ],
  },
  'Leg Raise': {
    dos: [
      'Keep the lower back flat and lower the legs only as far as you can hold it.',
      'Put your hands under your hips if the back wants to arch.',
    ],
    donts: [
      'Do not let the back arch off the floor at the bottom of each rep.',
      'Do not drop the legs fast.',
    ],
  },
  Woodchop: {
    dos: [
      'Pivot the back foot and rotate through the hips, not just the arms.',
      'Keep the arms fairly straight and let the torso do the work.',
    ],
    donts: [
      'Do not rotate from the lower back with the hips locked.',
      'Do not go so heavy that the weight pulls you off balance.',
    ],
  },
  'Suitcase Carry': {
    dos: [
      'Carry the weight in one hand and stay upright and level.',
      'Walk slowly and deliberately.',
    ],
    donts: [
      'Do not lean away from the weight to counterbalance.',
      'Do not let the loaded shoulder drop.',
    ],
  },
  'Bird Dog': {
    dos: [
      'Extend the opposite arm and leg and hold for a beat.',
      'Keep the hips level — imagine balancing a glass of water on your lower back.',
    ],
    donts: [
      'Do not let the hip of the extended leg rotate open.',
      'Do not raise the leg higher than the line of the back.',
    ],
  },
  'Reverse Crunch': {
    dos: [
      'Curl the hips off the floor and bring the knees towards the chest.',
      'Lower slowly.',
    ],
    donts: [
      'Do not throw the legs to generate momentum.',
      'Do not push off the floor with your hands.',
    ],
  },
  'Decline Sit-up': {
    dos: [
      'Hook the feet securely and curl the spine up rather than keeping it rigid.',
      'Control the way back down.',
    ],
    donts: [
      'Do not throw yourself back down and bounce off the bottom.',
      'Do not hold a weight behind your head and yank the neck.',
    ],
  },

  // ------------------------------------------------------------ cardio ---
  'Treadmill Walk': {
    dos: [
      'Clip the safety key to your clothing before you start.',
      'Walk in the middle of the belt with a normal arm swing.',
      'Use incline to make it harder before you use speed.',
    ],
    donts: [
      'Do not hold the handrails for an entire walk; it takes most of the work out of it.',
      'Do not step onto a belt that is already moving.',
      'Do not jump off the back without slowing the belt down.',
    ],
  },
  'Treadmill Run': {
    dos: [
      'Clip the safety key on and build up the speed gradually.',
      'Land under your hips rather than reaching out in front.',
      'Keep your eyes forward, not down at the display.',
    ],
    donts: [
      'Do not hold the rails while running.',
      'Do not stop dead at full speed — slow the belt first.',
      'Do not run through sharp joint pain.',
    ],
  },
  'Stationary Bike': {
    dos: [
      'Set the saddle so your knee stays slightly bent at the bottom of the stroke.',
      'Keep the ball of the foot over the pedal spindle.',
      'Add resistance rather than only spinning faster.',
    ],
    donts: [
      'Do not ride with the saddle too low — that is what makes knees ache on a bike.',
      'Do not rock side to side to push the pedals.',
    ],
  },
  'Rowing Machine': {
    dos: [
      'Drive with the legs first, then lean back, then pull the handle to the ribs.',
      'Reverse that order on the recovery: arms, body, legs.',
      'Keep the back flat and the chest up throughout.',
    ],
    donts: [
      'Do not pull with the arms first — the legs are most of the stroke.',
      'Do not round the back at the catch.',
      'Do not yank the handle up to the throat.',
    ],
  },
  'Elliptical Trainer': {
    dos: [
      'Stand tall with the whole foot on the pedal.',
      'Use the moving handles and push as well as pull.',
    ],
    donts: [
      'Do not lean on the fixed rails and let the machine carry you.',
      'Do not let the heels lift off the pedals.',
    ],
  },
  'Stair Climber': {
    dos: [
      'Stand upright and take full steps.',
      'Rest the hands lightly on the rails for balance only.',
    ],
    donts: [
      'Do not lean your weight onto the handrails.',
      'Do not take short, bouncy half-steps to keep up with a speed that is too high.',
    ],
  },
  'Jump Rope': {
    dos: [
      'Turn the rope from the wrists, not the shoulders.',
      'Jump just high enough to clear the rope and land softly on the balls of the feet.',
      'Keep sets short at first — calves and shins take a week or two to adapt.',
    ],
    donts: [
      'Do not land on straight legs.',
      'Do not jump on concrete if you have a choice.',
    ],
  },
  'Battle Ropes': {
    dos: [
      'Stay in a quarter-squat with the chest up and work in short hard bursts.',
      'Keep the ropes moving continuously for the interval.',
    ],
    donts: [
      'Do not round the back and hinge over as you tire.',
      'Do not stand on the slack rope.',
    ],
  },
  'Assault Bike': {
    dos: [
      'Push and pull the handles as well as driving the pedals.',
      'Keep the effort even rather than sprinting the first ten seconds of everything.',
    ],
    donts: [
      'Do not hunch over the handles and round the back.',
      'Do not stop pedalling suddenly at full speed — ease off.',
    ],
  },
  Burpee: {
    dos: [
      'Place the hands down, step or jump the feet back, and keep the hips in line at the bottom.',
      'Land softly with bent knees on the jump.',
      'Step the feet back instead of jumping if your back or wrists complain.',
    ],
    donts: [
      'Do not let the hips sag when you hit the floor.',
      'Do not let form fall apart to hit a number of reps.',
    ],
  },
  'Box Jump': {
    dos: [
      'Land softly on the whole foot with the knees bent and tracking over the toes.',
      'Step down rather than jumping down.',
      'Use a box you can clear easily.',
    ],
    donts: [
      'Do not jump down off the box repeatedly; the landing is where Achilles tendons go.',
      'Do not chase box height — a missed box takes the skin off your shins.',
      'Do not keep going once you are too tired to land cleanly.',
    ],
  },
  'Sled Push': {
    dos: [
      'Get a low body angle with straight arms and drive with the legs.',
      'Take short, powerful steps.',
    ],
    donts: [
      'Do not round the back and push with the shoulders.',
      'Do not stop suddenly mid-push and let the sled take your footing.',
    ],
  },

  // ---------------------------------------------------------- mobility ---
  'Cat-Cow': {
    dos: [
      'Move slowly and let the whole spine round and arch in sequence.',
      'Match the movement to your breath.',
    ],
    donts: [
      'Do not force either end of the range.',
      'Do not rush — this is a warm-up, not a rep count.',
    ],
  },
  'Hip Flexor Stretch': {
    dos: [
      'Tuck the pelvis under before you push the hips forward.',
      'Squeeze the glute on the kneeling side.',
      'Hold for 30 seconds or more and breathe.',
    ],
    donts: [
      'Do not push the hips forward with the lower back arched — you will feel the back, not the hip.',
      'Do not bounce in and out of the stretch.',
    ],
  },
  'Thoracic Rotation': {
    dos: [
      'Keep the hips and lower back still and rotate through the upper back.',
      'Follow your hand with your eyes to get the full turn.',
    ],
    donts: [
      'Do not let the hips roll to add range.',
      'Do not force the rotation past where it stops freely.',
    ],
  },
  'Shoulder Dislocate': {
    dos: [
      'Start with a wide grip on a broomstick or band and keep the arms straight.',
      'Move slowly and narrow the grip only as the range improves.',
    ],
    donts: [
      'Do not use a narrow grip before the range is there.',
      'Do not add weight to this movement.',
    ],
  },
  'Hamstring Stretch': {
    dos: [
      'Keep a small bend in the knee and hinge from the hip.',
      'Hold for 30 seconds or more and breathe into it.',
    ],
    donts: [
      'Do not round the lower back to reach further.',
      'Do not bounce towards your toes.',
    ],
  },
  'Ankle Mobilisation': {
    dos: [
      'Drive the knee forward over the toes while keeping the heel down.',
      'Work both sides and compare — one is usually stiffer.',
    ],
    donts: [
      'Do not let the heel lift to get more range.',
      'Do not let the foot roll inwards.',
    ],
  },
  '90/90 Hip Switch': {
    dos: [
      'Sit tall with both knees bent at 90 degrees and rotate from one side to the other.',
      'Move under control rather than flopping across.',
    ],
    donts: [
      'Do not round the back to sit upright; sit on a block instead.',
      'Do not force the knees down with your hands.',
    ],
  },
  'Child Pose': {
    dos: [
      'Sit the hips back towards the heels and reach the arms forward.',
      'Let the breath lengthen the position.',
    ],
    donts: [
      'Do not force the hips down if the knees complain — widen them instead.',
    ],
  },
  'Arm Circles': {
    dos: [
      'Start small and grow the circles as the shoulders warm up.',
      'Go both directions.',
    ],
    donts: [
      'Do not start with big fast circles on cold shoulders.',
      'Do not hold weights.',
    ],
  },
  'Leg Swings': {
    dos: [
      'Hold something for balance and swing with control through a range that feels free.',
      'Do front-to-back and side-to-side on both legs.',
    ],
    donts: [
      'Do not swing hard into the end of the range to force a stretch.',
      'Do not let the lower back arch on the backswing.',
    ],
  },
};
