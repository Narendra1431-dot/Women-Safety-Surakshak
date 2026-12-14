export type Timestamp =
  | number
  | Date
  | { toMillis: () => number }
  | { seconds: number };
