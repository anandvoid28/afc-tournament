// Sample data for the demo. Every person, number and note here is made up.
const DEMO = {
  code: '246810',
  coachPhone: '0000000001',
  participantPhone: '0000000012',
  words: ['River', 'Mango', 'Candle', 'Bridge', 'Tiger', 'Cotton', 'Window', 'Pepper', 'Silver', 'Garden', 'Rocket', 'Lemon', 'Anchor', 'Basket'],
  me: {
    id: 'me',
    name: 'Arun K.',
    startWeight: 74,
    target: 'Hold a plank for 75 seconds by week 4',
    tests: [
      { name: 'Push-ups in one minute', result: '18' },
      { name: 'Plank', result: '45 s' },
      { name: 'Squats in one minute', result: '26' },
    ],
  },
  firstDay: 12,
  // Days 1 to 11. Day 10 was missed.
  weights: [73.9, 73.6, 73.7, 73.4, 73.5, 73.2, 73.3, 73.0, 72.9, null, 72.6],
  // The rest of this coach's group
  people: [
    { id: 'karthik', name: 'Karthik S.', start: 91.2, weeks: [90.1, 87.4], missed: 0, today: { weight: 86.9, time: '6:12 am', feel: 'Tired' }, call: 'Lost 2.7 kg in one week', kind: 'Weight' },
    { id: 'priya', name: 'Priya N.', start: 68.4, weeks: [68.0, 67.7], missed: 0, today: { weight: 67.5, time: '7:02 am', feel: 'In pain or unwell' }, call: 'Knee pain in today\'s log', kind: 'Pain' },
    { id: 'meena', name: 'Meena R.', start: 77.0, weeks: [76.6, 76.5], missed: 2, today: null, call: 'Missed the last 2 logs', kind: 'Missed' },
    { id: 'deepak', name: 'Deepak V.', start: 83.5, weeks: [82.9, 82.2], missed: 0, today: { weight: 28.1, time: '6:48 am', feel: 'Good' }, check: 'The number typed and the number in the photo are different.', photo: '82.1' },
    { id: 'latha', name: 'Latha B.', start: 71.3, weeks: [71.0, 70.6], missed: 1, today: null },
    { id: 'imran', name: 'Imran A.', start: 88.0, weeks: [87.2, 86.6], missed: 0, today: null },
    { id: 'sara', name: 'Sara J.', start: 64.9, weeks: [64.7, 64.3], missed: 0, today: { weight: 64.2, time: '5:55 am', feel: 'Good' } },
    { id: 'vikram', name: 'Vikram P.', start: 95.6, weeks: [94.8, 94.0], missed: 0, today: { weight: 93.8, time: '6:30 am', feel: 'Good' } },
    { id: 'anita', name: 'Anita G.', start: 73.8, weeks: [73.5, 73.1], missed: 0, today: { weight: 73.0, time: '7:15 am', feel: 'Tired' } },
  ],
};
