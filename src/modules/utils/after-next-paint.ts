/** Resolves right after the browser paints the next frame, or at once in a hidden tab, which paints no frames */
export default function afterNextPaint() {
  return new Promise<void>((resolve) => {
    if (document.hidden) return resolve();
    const done = () => {
      document.removeEventListener('visibilitychange', done);
      resolve();
    };
    document.addEventListener('visibilitychange', done);
    requestAnimationFrame(() => setTimeout(done, 0));
  });
}
