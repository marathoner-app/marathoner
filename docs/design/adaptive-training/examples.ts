// Fictional, authored screen states for design review. Live training rules live in src/domain.
export type Outing = readonly [day: string, target: string];
type Week = readonly Outing[];
export interface ReviewOption {
  answer: string;
  title: string;
  reason: string;
  week: Week;
}
export interface Example {
  name: string;
  mode?: "setup" | "routine";
  awaitingWeek?: boolean;
  week: Week;
  nextWeekStarts: string;
  cue: string;
  evidence: string;
  question: string;
  options: readonly ReviewOption[];
}

const first: Week = [["Tue 15", "15 min"], ["Thu 17", "15 min"], ["Sun 20", "15 min"]];
const two: Week = [["Fri 18", "25 min"], ["Sat 19", "25 min"]];
const base: Week = [["Tue 15", "20 min"], ["Thu 17", "20 min"], ["Sun 20", "20 min"]];
const four: Week = [["Tue 15", "6 mi"], ["Thu 17", "8 mi"], ["Sat 19", "4 mi"], ["Sun 20", "12 mi"]];
const five: Week = [["Tue 15", "4 mi"], ["Wed 16", "5 mi"], ["Thu 17", "4 mi"], ["Sat 19", "4 mi"], ["Sun 20", "8 mi"]];
const steady = (week: Week, reason: string): ReviewOption => ({
  answer: "I’d like to repeat this week", title: "Repeat your familiar week", reason, week,
});

export const examples: readonly Example[] = [
  { name: "Established runner · five days", week: five, nextWeekStarts: "Dec 14–20",
    cue: "You finished your five planned runs.", evidence: "5 of 5 planned runs · 25 planned miles · 2 optional miles logged",
    question: "How did five days of running feel?",
    options: [
      { answer: "Comfortable to repeat", title: "Add one easy mile on Tuesday", reason: "All five runs fit your week and felt manageable. Tuesday is the only run that would get longer.", week: [["Tue 15", "5 mi"], ...five.slice(1)] },
      steady(five, "Give yourself another week at these distances before adding mileage."),
    ] },
  { name: "Ordinary training day", mode: "routine", week: five, nextWeekStarts: "Dec 14–20",
    cue: "", evidence: "", question: "", options: [] },
  { name: "First runs · after setup", mode: "setup", week: [], nextWeekStarts: "Dec 14–20",
    cue: "", evidence: "From your setup · Tuesday, Thursday and Sunday · 90 sec run / 60 sec walk",
    question: "", options: [{answer: "", title: "Your first week", reason: "Three short outings on the days you chose. Walk breaks count toward each 15 minutes.", week: first}] },
  { name: "First runs · ready for base building", awaitingWeek: true, week: base, nextWeekStarts: "Dec 14–20",
    cue: "You’ve completed two comfortable 20-minute weeks.", evidence: "Three outings each week · Sunday is your longer day",
    question: "Would you like a little more time on Sunday?",
    options: [{answer: "Try a longer Sunday", title: "Two more minutes on Sunday", reason: "You’re comfortable with the current week. The extra time goes on your chosen longer day, with your usual walk breaks.", week: [base[0], base[1], ["Sun 20","22 min"]]}, steady(base, "Keep all three outings at a familiar duration.")] },
  { name: "Two familiar runs · travel", awaitingWeek: true, week: two, nextWeekStarts: "Dec 18–19",
    cue: "Friday is logged. Saturday is still open.", evidence: "Friday, Dec 11 · 25 min logged · linked to your planned run",
    question: "How did Saturday’s outing go?",
    options: [{answer: "Missed it for travel", title: "Keep your two usual runs", reason: "Friday counted and travel explains Saturday. Repeat your usual days and 3-minute run / 1-minute walk rhythm.", week: two},
      {answer: "Completed it without logging",title:"Repeat the two outings",reason:"Both outings are accounted for. You can record Saturday’s activity in Track if you want it in your log.",week:two}] },
  { name: "Return after time away", week: base, nextWeekStarts: "Dec 14–20",
    cue: "You’re coming back after a break.", evidence: "Before the break · three 20-minute outings",
    question: "How much feels comfortable for your first week back?",
    options: [{answer:"A shorter outing on each day",title:"Ease back in on your usual days",reason:"Keep the days familiar and shorten the outings for this return-week example.",week:[["Tue 15","15 min"],["Thu 17","15 min"],["Sun 20","15 min"]]}] },
  { name: "Base building · one longer day", awaitingWeek: true, week: [["Tue 15","20 min"],["Thu 17","20 min"],["Sun 20","22 min"]], nextWeekStarts:"Dec 14–20",
    cue:"You tried two extra minutes on Sunday.",evidence:"Sunday · 22 minutes completed",
    question:"How did the longer Sunday feel?",
    options:[{answer:"Comfortable to repeat",title:"Try 24 minutes on Sunday",reason:"The last increase felt comfortable. Both weekday outings stay at 20 minutes.",week:[base[0],base[1],["Sun 20","24 min"]]},steady([base[0],base[1],["Sun 20","22 min"]],"Repeat 22 minutes on Sunday and check in afterward.")] },
  { name:"Three-day marathon · recovery",week:[["Tue 15","30 min"],["Thu 17","30 min"],["Sun 20","75 min"]],nextWeekStarts:"Dec 14–20",
    cue:"You’ve had a lighter week since the hard long run.",evidence:"Last longer outing · 75 minutes completed",
    question:"How did you recover after the lighter week?",
    options:[{answer:"I feel recovered",title:"Repeat the familiar long outing",reason:"Use this check to confirm what is comfortable before considering a longer Sunday.",week:[["Tue 15","30 min"],["Thu 17","30 min"],["Sun 20","75 min"]]},
      {answer:"I’d like a shorter Sunday",title:"Return to 60 minutes on Sunday",reason:"Keep the two easy days and use the previously comfortable long-run duration.",week:[["Tue 15","30 min"],["Thu 17","30 min"],["Sun 20","60 min"]]}] },
  { name:"Four-day marathon · schedule conflict",week:four,nextWeekStarts:"Dec 14–20",
    cue:"Thursday’s run exceeds your available time.",evidence:"Your schedule · Thursday limited to 45 minutes this week",
    question:"Would Wednesday work for this week’s longer weekday run?",
    options:[{answer:"Wednesday works this week",title:"Move Thursday’s run to Wednesday",reason:"The distance and Sunday long run stay the same. Your normal weekdays return the following week.",week:[four[0],["Wed 16","8 mi"],four[2],four[3]]}] },
];
