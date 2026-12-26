// Asked in every client questionnaire, after the AI questions. NewSurveyMobile holds the same two.
export const PC_FIXED_QUESTIONS = [
  {
    id: 'q_budget',
    text: 'Hozzávetőlegesen mekkora keretet szánsz erre a munkára?',
    answer_type: 'choice',
    choices: ['100 000 Ft alatt', '100 000–300 000 Ft', '300 000–600 000 Ft', '600 000 Ft felett', 'Még nem döntöttem'],
  },
  {
    id: 'q_timing',
    text: 'Mikor szeretnéd elvégeztetni a munkát?',
    answer_type: 'choice',
    choices: ['Mielőbb, sürgős', '1 hónapon belül', '1–3 hónapon belül', 'Nem sürgős, csak tervezem'],
  },
];

export const preCheckUrl = (preCheck) => `${window.location.origin}/precheck/${preCheck.token}`;
