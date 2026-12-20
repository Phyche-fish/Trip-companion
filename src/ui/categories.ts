import { BedDouble, Hourglass, Landmark, Plane, TrainFront, Utensils, type LucideIcon } from 'lucide-react';
import type { Category } from '../domain/types';
export const CATEGORIES: Record<Category, { label: string; tone: string; Icon: LucideIcon }> = {
  sight: { label: 'Sight', tone: 'amber', Icon: Landmark },
  food: { label: 'Food', tone: 'coral', Icon: Utensils },
  transit: { label: 'Train or transit', tone: 'sky', Icon: TrainFront },
  flight: { label: 'Flight', tone: 'sky', Icon: Plane },
  hotel: { label: 'Stay', tone: 'emerald', Icon: BedDouble },
  buffer: { label: 'Free time', tone: 'stone', Icon: Hourglass },
};
