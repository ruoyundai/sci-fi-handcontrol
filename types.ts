
export type ControlParam = 'volume' | 'bass' | 'treble' | 'pan' | 'resize_viz';

export interface AudioSettings {
  volume: number; // 0 to 1
  bass: number;   // -10 to 10 dB
  treble: number; // -10 to 10 dB
  pan: number;    // -1 to 1
}

export interface HandData {
  x: number;
  y: number;
  isPinching: boolean;
}
