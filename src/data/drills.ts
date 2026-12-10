/**
 * Starter training library. Edit freely: the Coach tab picks drills by `issues`.
 * Each drill has a measurable target so the next block of logged sets can show whether it worked.
 */
export type Issue =
  | 'deaths' | 'objective' | 'fighting-not-objective' | 'r1-collapse' | 'slow-start'
  | 'tilt' | 'elo-slide' | 'weak-brawler' | 'weak-mode' | 'duo-coordination' | 'draft' | 'general';

export interface Drill {
  id: string;
  title: string;
  issues: Issue[];
  minutes: number;
  why: string;
  steps: string[];
  target: string;
  solo?: boolean;
}

export const DRILLS: Drill[] = [
  {
    id: 'first-death-audit', title: 'First-death audit', issues: ['deaths'], minutes: 20, solo: true,
    why: 'Most extra deaths come from the same two or three habits. Naming yours is half the fix.',
    steps: [
      'Screen-record or rewatch 5 recent losses.',
      'For each, pause at your first death and write one line: where you were, what killed you, and what you could see.',
      'Group the lines. Repeated causes ("face-checked bush", "chased past mid", "no ammo") are your focus.',
    ],
    target: 'Name your top cause, then cut deaths per round by 20% over your next 10 sets.',
  },
  {
    id: 'ammo-discipline', title: 'Ammo discipline', issues: ['deaths', 'fighting-not-objective'], minutes: 15, solo: true,
    why: 'Engaging on empty ammo is the most common way to lose a trade you were winning.',
    steps: [
      'In the Training Cave or a friendly against bots, play 3 games where you never start a fight below 2 ammo.',
      'Say "ammo" out loud before each engage, to build the check.',
      'Then play 3 normal games and count the engages you started below 2 ammo.',
    ],
    target: 'At most 1 low-ammo engage per game.',
  },
  {
    id: 'survive-first', title: 'Survive-first sets', issues: ['deaths', 'tilt'], minutes: 30,
    why: 'Each death gives the enemy tempo. Playing a few sets with survival as the only goal resets your risk meter.',
    steps: [
      'For your next 3 Ranked sets, set yourself one rule: do not die first in any round.',
      'If you\'re low on health, retreat to your healing range before re-engaging, even mid-push.',
      'Log the sets as normal. The app will compare your deaths per round with before.',
    ],
    target: 'Deaths per round below your baseline across those 3 sets.',
  },
  {
    id: 'lane-assignment', title: 'Lane assignment before the round', issues: ['deaths', 'duo-coordination', 'slow-start'], minutes: 5,
    why: 'Players who all crowd one lane, or leave one empty, get picked off one at a time.',
    steps: [
      'During Final Preparation, each of you names your lane (left, mid, right) and your job (anchor, pressure, support).',
      'Ping the lane in the first seconds of the round so the random knows too.',
      'After the set, check that the plan held for at least the first 30 seconds.',
    ],
    target: 'Do this in every set for a week, and win more Round 1s.',
  },
  {
    id: 'objective-timer', title: 'Objective checkpoints', issues: ['objective', 'fighting-not-objective'], minutes: 20,
    why: 'Damage only matters once it turns into gems, goals, zone time or safe damage.',
    steps: [
      'Pick one mode from the Coach flag. In 3 games, set mental checkpoints every 30 seconds: "Am I on or near the objective?"',
      'Gem Grab: the carrier stays behind the frontline. Hot Zone: count your seconds inside. Heist: follow every safe-damage window.',
      'Log those sets, and compare your objective stat with your baseline for that mode.',
    ],
    target: 'Objective per round back to or above your mode average.',
  },
  {
    id: 'trade-then-take', title: 'Trade, then take space', issues: ['fighting-not-objective', 'objective'], minutes: 15,
    why: 'After you win a trade, the payoff is the space or objective it opens. Taking a second fight often throws it away.',
    steps: [
      'After every kill or forced retreat, take one deliberate step toward the objective before looking for the next fight.',
      'Your partner calls "take it" when they see a free objective.',
      'Count in replays how often a won trade turned into objective progress within 5 seconds.',
    ],
    target: 'Over half of your won trades turn into objective progress.',
  },
  {
    id: 'round-two-reset', title: 'Round 2 reset ritual', issues: ['r1-collapse'], minutes: 3,
    why: 'Teams that win Round 1 tend to relax, while the losing team adapts (and may swap loadouts).',
    steps: [
      'After winning Round 1, spend the break on one question: "What will they change?"',
      'Agree on one counter-adjustment, such as a lane swap, a different gadget, or playing safer early.',
      'Treat Round 2 as 0–0. Don\'t play to protect a lead you don\'t have yet.',
    ],
    target: 'Lose fewer sets after winning Round 1 than your current rate (shown on the Coach tab).',
  },
  {
    id: 'adapt-check', title: 'Opponent adaptation check', issues: ['r1-collapse', 'draft'], minutes: 5,
    why: 'Your Round 1 win taught them something. Assume they adjust.',
    steps: [
      'In the Round 1 to 2 break, each of you names one thing the enemy did that worked against you.',
      'Pick the bigger threat and decide who answers it.',
      'In the set\'s notes, add what changed, so patterns show up in the match log.',
    ],
    target: 'Use it in every set that goes past Round 1 for a week.',
  },
  {
    id: 'opening-script', title: 'Scripted opening', issues: ['slow-start'], minutes: 20,
    why: 'Losing Round 1 more than later rounds usually means you adapt mid-set instead of arriving prepared.',
    steps: [
      'For each map in the current pool, agree on a default opening: who goes where and what you contest first.',
      'Write it in the set notes the first time you play the map, then reuse it.',
      'Run it in a friendly once per map before using it in Ranked.',
    ],
    target: 'Round 1 win rate up to your later-round win rate.',
  },
  {
    id: 'warmup-block', title: '10-minute warm-up', issues: ['slow-start', 'general'], minutes: 10, solo: true,
    why: 'Cold hands miss early shots. A short warm-up shifts your best play earlier in the session.',
    steps: [
      '3 minutes in the Training Cave hitting moving bots with your main attack.',
      '3 minutes practising Super and gadget timing on your planned brawler.',
      'One casual game on a Ranked map before queueing.',
    ],
    target: 'Do it before every session. Track Round 1 win rate for 2 weeks.',
  },
  {
    id: 'stop-loss', title: 'Stop-loss rule', issues: ['tilt'], minutes: 1,
    why: 'Your win rate drops after losses, so another queue right away costs Elo.',
    steps: [
      'Agree that after 2 set losses in a row, you take at least 10 minutes away from Ranked.',
      'In the break, review the last loss together for 2 minutes, then do something else.',
      'Come back with the Draft tab open and a plan for the next map.',
    ],
    target: 'Win rate after a loss gets back to your normal rate.',
  },
  {
    id: 'session-cap', title: 'Session cap', issues: ['tilt', 'elo-slide'], minutes: 1,
    why: 'Long sessions pile up fatigue, and fatigue looks just like tilt.',
    steps: [
      'Cap Ranked sessions at a set number of sets, such as 8, or at a time limit.',
      'End on your terms: stop after a win once you\'re near the cap.',
      'Use the Graphs tab to check whether late-session sets do worse.',
    ],
    target: 'Elo stable or rising over the next 20 sets.',
  },
  {
    id: 'pool-tighten', title: 'Tighten the pool', issues: ['elo-slide', 'weak-brawler', 'draft'], minutes: 15,
    why: 'Spreading over many brawlers keeps each sample small and your mechanics unsharpened.',
    steps: [
      'On the Profiles tab, pick 2 brawlers per mode that are strengths or at least not weaknesses.',
      'For the next 20 sets, pick only from that pool unless the draft forces you out.',
      'Re-check Profiles once those sets are logged.',
    ],
    target: 'At least 15 sets each on your core brawlers, so the app can give a verdict.',
  },
  {
    id: 'brawler-deep-dive', title: 'Brawler deep dive', issues: ['weak-brawler'], minutes: 30, solo: true,
    why: 'A brawler marked as a weakness is either a matchup problem or a mechanics problem. This drill finds out which.',
    steps: [
      'Check the Draft tab for which enemies you struggle against with this brawler.',
      'Play 5 friendlies with it and focus on one mechanic, such as range control, Super charge or gadget timing.',
      'Watch one high-level player\'s game with this brawler and note one thing they do differently.',
    ],
    target: 'Keep logging it. Within the next 15 sets, the verdict should move from weakness toward neutral.',
  },
  {
    id: 'mode-fundamentals', title: 'Mode fundamentals refresh', issues: ['weak-mode'], minutes: 25,
    why: 'Being weak in one mode usually means missing win conditions, not weak mechanics.',
    steps: [
      'Write down the mode\'s win condition in one sentence, plus the two most common ways you lose it.',
      'Play 3 games of that mode with your partner, calling out the win condition every time it\'s at risk.',
      'Check the Profiles tab for which maps in that mode drag you down most, and practise those first.',
    ],
    target: 'Better results in that mode over the next 12 sets.',
  },
  {
    id: 'callouts', title: 'Callout drill', issues: ['duo-coordination', 'deaths'], minutes: 15,
    why: 'Short, consistent callouts let a duo play as one unit.',
    steps: [
      'Agree on 5 callouts: "low", "Super ready", "gadget used", "going in" and "back".',
      'Play 3 games using only those words, out loud or with pins.',
      'Afterwards, name one moment a callout saved you and one where it was missing.',
    ],
    target: 'Use callouts in every Ranked set this week.',
  },
  {
    id: 'combo-practice', title: 'Synergy combo practice', issues: ['duo-coordination'], minutes: 20,
    why: 'Your best pairs on the Duo tab win because their kits combine. Practise the combo on purpose.',
    steps: [
      'Pick your top pair from the Duo tab.',
      'In a friendly, practise its combo 10 times, such as crowd control followed by burst, or a tank engage covered by a controller.',
      'Use the pair in your next 5 sets on maps where the Duo tab rates it well.',
    ],
    target: 'Use the pair more often on the maps where it rates well.',
  },
  {
    id: 'draft-prep', title: 'Draft prep per map', issues: ['draft', 'general'], minutes: 15,
    why: 'Deciding bans and first picks before queueing saves the pick timer for counters.',
    steps: [
      'For each map in the current Ranked pool, open the Draft tab and note your top ban and your best duo pick.',
      'Agree on who flexes if your top pick is banned.',
      'Re-check after every 20 sets as the model learns.',
    ],
    target: 'No improvised first picks.',
  },
  {
    id: 'counter-plan', title: 'Counter plan for your nemesis', issues: ['draft', 'weak-brawler'], minutes: 15,
    why: 'If one enemy brawler keeps beating your pick, plan for it: ban it, counter it, or change your pick.',
    steps: [
      'Look up the enemy with the most negative learned effect against you on the Draft tab.',
      'Choose a counterpick both of you can play, and add it to the counter table in Setup if you\'re sure.',
      'Practise that counter in 3 friendlies.',
    ],
    target: 'Better results against that enemy over your next 8 meetings.',
  },
  {
    id: 'review-ritual', title: 'Weekly review', issues: ['general'], minutes: 20,
    why: 'A weekly look at the Coach and Profiles tabs turns logged data into decisions.',
    steps: [
      'Open Coach: pick one flag each.',
      'Open Profiles: confirm your core pool and drop one weakness.',
      'Open Duo: choose the pair to practise this week.',
    ],
    target: 'One written focus per player each week.',
  },
];

export const drillsFor = (issue: Issue) => DRILLS.filter(d => d.issues.includes(issue));
