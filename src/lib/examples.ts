import type { Subject } from '../types';

export interface ExampleProblem {
  label: string;
  subject: Subject;
  text: string;
}

export const EXAMPLES: ExampleProblem[] = [
  {
    label: 'Algebra',
    subject: 'maths',
    text: 'Solve for x: 3(x − 4) + 5 = 2x + 9',
  },
  {
    label: 'Physics',
    subject: 'physics',
    text: 'A 2.0 kg cart accelerates at 3.5 m/s². Find the net force on the cart.',
  },
  {
    label: 'Chemistry',
    subject: 'chemistry',
    text: 'What is the pH of a 0.010 M HCl solution?',
  },
];
