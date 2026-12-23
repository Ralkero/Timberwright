import type { Lesson } from '../types';
import { lesson1 } from './l01';
import { lesson2 } from './l02';
import { lesson3 } from './l03';
import { lesson4 } from './l04';
import { lesson5 } from './l05';
import { lesson6 } from './l06';
import { lesson7 } from './l07';
import { lesson8 } from './l08';
import { lesson9 } from './l09';
import { lesson10 } from './l10';

/** Every lesson, in order. To add one, write a file like the others and list it here. See docs/TUTORIALS.md. */
export const LESSONS: Lesson[] = [lesson1, lesson2, lesson3, lesson4, lesson5, lesson6, lesson7, lesson8, lesson9, lesson10];
