/** Отрезок, который плеер умеет пропускать. */
export default interface TimeCode {
  type: 'opening' | 'ending' | 'compilation' | 'splashScreen';
  from: number;
  to: number;
}
