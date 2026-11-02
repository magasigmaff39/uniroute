// Short English placement test: four questions per CEFR level (grammar, vocabulary, usage), written by the
// team. It estimates the level for planning a course — not a certificate. Scored by
// shared/logic/language.js → scorePlacement.

export interface PlacementQuestion {
  id: string;
  level: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
  prompt: string;
  options: string[];
  answer: number;
}

export const PLACEMENT_QUESTIONS: PlacementQuestion[] = [
  { id: 'a1-1', level: 'A1', prompt: 'She ___ a student at a school in Almaty.', options: ['is', 'are', 'am', 'be'], answer: 0 },
  { id: 'a1-2', level: 'A1', prompt: 'I ___ coffee every morning.', options: ['drinks', 'drink', 'drinking', 'am drink'], answer: 1 },
  { id: 'a1-3', level: 'A1', prompt: 'There ___ two books on the table.', options: ['is', 'be', 'are', 'has'], answer: 2 },
  { id: 'a1-4', level: 'A1', prompt: '— Where ___ you from? — I’m from Kazakhstan.', options: ['do', 'are', 'is', 'does'], answer: 1 },

  { id: 'a2-1', level: 'A2', prompt: 'Yesterday we ___ to the museum.', options: ['go', 'have gone', 'went', 'going'], answer: 2 },
  { id: 'a2-2', level: 'A2', prompt: 'This bag is ___ than that one.', options: ['heavier', 'more heavy', 'heaviest', 'the heavier'], answer: 0 },
  { id: 'a2-3', level: 'A2', prompt: 'How ___ money do you need for the trip?', options: ['many', 'much', 'lot', 'few'], answer: 1 },
  { id: 'a2-4', level: 'A2', prompt: 'I’m going ___ my grandmother this weekend.', options: ['visit', 'visiting', 'to visit', 'visited'], answer: 2 },

  { id: 'b1-1', level: 'B1', prompt: 'If it rains tomorrow, we ___ at home.', options: ['would stay', 'will stay', 'stayed', 'stay'], answer: 1 },
  { id: 'b1-2', level: 'B1', prompt: 'I have lived in this city ___ 2019.', options: ['for', 'from', 'during', 'since'], answer: 3 },
  { id: 'b1-3', level: 'B1', prompt: 'The lecture was so ___ that half of the students fell asleep.', options: ['bored', 'boring', 'bore', 'boredom'], answer: 1 },
  { id: 'b1-4', level: 'B1', prompt: 'She asked me where ___.', options: ['did I live', 'do I live', 'I lived', 'I do live'], answer: 2 },

  { id: 'b2-1', level: 'B2', prompt: 'By the time we arrived, the lecture ___.', options: ['already started', 'had already started', 'has already started', 'was already start'], answer: 1 },
  { id: 'b2-2', level: 'B2', prompt: 'I wish I ___ more time to prepare for the exam.', options: ['had', 'have', 'would have', 'will have'], answer: 0 },
  { id: 'b2-3', level: 'B2', prompt: 'All applications must ___ before 1 December.', options: ['submit', 'be submit', 'submitted', 'be submitted'], answer: 3 },
  { id: 'b2-4', level: 'B2', prompt: 'He denied ___ the window, although everyone had seen him do it.', options: ['to break', 'breaking', 'break', 'broke'], answer: 1 },

  { id: 'c1-1', level: 'C1', prompt: 'Hardly ___ the room when the phone started ringing.', options: ['she had entered', 'did she enter', 'had she entered', 'she entered'], answer: 2 },
  { id: 'c1-2', level: 'C1', prompt: 'Her argument was so ___ that nobody in the seminar could refute it.', options: ['compelling', 'compelled', 'compulsive', 'complying'], answer: 0 },
  { id: 'c1-3', level: 'C1', prompt: '___ the heavy rain, the graduation ceremony went ahead as planned.', options: ['Although', 'Despite', 'In spite', 'However'], answer: 1 },
  { id: 'c1-4', level: 'C1', prompt: 'Choose the closest meaning: “The results of the study were inconclusive.”', options: ['They proved the hypothesis.', 'They were published too late.', 'They did not lead to a clear answer.', 'They were completely wrong.'], answer: 2 },

  { id: 'c2-1', level: 'C2', prompt: 'The committee’s decision was met with ___ criticism from all sides.', options: ['scalding', 'scathing', 'scorching', 'searing'], answer: 1 },
  { id: 'c2-2', level: 'C2', prompt: 'Choose the correct sentence.', options: ['Not only he apologised, but also he offered to pay.', 'Not only did he apologised, but he also offered to pay.', 'Not only he did apologise, but he also offered to pay.', 'Not only did he apologise, but he also offered to pay.'], answer: 3 },
  { id: 'c2-3', level: 'C2', prompt: '“To err on the side of caution” means:', options: ['to be more careful than may be necessary', 'to make a mistake on purpose', 'to criticise someone carefully', 'to take an unnecessary risk'], answer: 0 },
  { id: 'c2-4', level: 'C2', prompt: 'Had I known about the delay, I ___ a later flight.', options: ['would book', 'had booked', 'would have booked', 'will have booked'], answer: 2 },
];
