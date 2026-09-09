import { useEffect, useRef } from 'react';

/** An ornamental spring mesh, never a representation of quantum data.
 * No React updates per frame. RAF sleeps at equilibrium, offscreen and in hidden tabs. */
export default function SoftSurface() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    const context = canvas?.getContext('2d');
    if (!canvas || !host || !context) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const columns = 37, rows = 23;
    const points = Array.from({ length: columns * rows }, () => ({ z: 0, velocity: 0 }));
    let width = 1, height = 1, frame = 0, last = 0, visible = true;
    let pointer: { x: number; y: number } | null = null;
    const coordinates = (column: number, row: number) => {
      const u = column / (columns - 1), v = row / (rows - 1);
      return { x: width * (.04 + u * .91 + (v - .5) * .16), y: height * (.22 + v * .65 - u * .13) };
    };
    function draw(time: number) {
      frame = 0;
      const dt = last ? Math.min((time - last) / 16.667, 2) : 1;
      last = time;
      context!.clearRect(0, 0, width, height);
      let energy = 0;
      const projected = points.map((point, i) => {
        const col = i % columns, row = Math.floor(i / columns);
        const base = coordinates(col, row);
        const d2 = pointer ? ((base.x - pointer.x) ** 2 + (base.y - pointer.y) ** 2) : Infinity;
        const target = pointer && !motion.matches ? 64 * Math.exp(-d2 / (width * .16) ** 2) : 0;
        point.velocity = (point.velocity + (target - point.z) * .045 * dt) * Math.pow(.79, dt);
        point.z += point.velocity * dt;
        energy += Math.abs(point.velocity) + Math.abs(target - point.z);
        // Static folds make the surface legible even when motion is disabled.
        const fold = Math.sin(col / 7 + row / 5) * 21 + Math.sin(row / 4 - col / 9) * 19;
        return { x: base.x, y: base.y + fold + point.z };
      });
      context!.lineWidth = .8;
      const line = (indices: number[], opacity: number) => {
        context!.beginPath();
        indices.forEach((i, n) => { const p = projected[i]!; if (!n) context!.moveTo(p.x, p.y); else context!.lineTo(p.x, p.y); });
        context!.strokeStyle = `rgba(119, 99, 156, ${opacity})`;
        context!.stroke();
      };
      for (let row = 0; row < rows; row++) line(Array.from({ length: columns }, (_, col) => row * columns + col), .16 + .16 * Math.sin(row / rows * Math.PI));
      for (let col = 0; col < columns; col++) line(Array.from({ length: rows }, (_, row) => row * columns + col), .16);
      if (energy > .12 && !motion.matches && visible && !document.hidden) frame = requestAnimationFrame(draw);
    }
    function wake() { if (!frame && visible && !document.hidden) { last = 0; frame = requestAnimationFrame(draw); } }
    function resize() {
      width = host!.clientWidth; height = host!.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.round(width * ratio); canvas!.height = Math.round(height * ratio);
      context!.setTransform(ratio, 0, 0, ratio, 0, 0); wake();
    }
    function move(event: PointerEvent) {
      if (motion.matches) return;
      const bounds = host!.getBoundingClientRect();
      pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top }; wake();
    }
    function release() { pointer = null; wake(); }
    function visibility() {
      if (document.hidden || !visible) { cancelAnimationFrame(frame); frame = 0; pointer = null; }
      else wake();
    }
    function preference() { pointer = null; points.forEach(p => { p.z = 0; p.velocity = 0; }); wake(); }
    const resizeObserver = new ResizeObserver(resize);
    const observer = new IntersectionObserver(([entry]) => { visible = !!entry?.isIntersecting; visibility(); });
    resizeObserver.observe(host); observer.observe(host);
    host.addEventListener('pointermove', move, { passive: true });
    host.addEventListener('pointerdown', move, { passive: true });
    host.addEventListener('pointerleave', release);
    host.addEventListener('pointerup', release);
    host.addEventListener('pointercancel', release);
    document.addEventListener('visibilitychange', visibility);
    motion.addEventListener('change', preference);
    resize();
    return () => {
      cancelAnimationFrame(frame); observer.disconnect(); resizeObserver.disconnect();
      host.removeEventListener('pointermove', move); host.removeEventListener('pointerdown', move);
      host.removeEventListener('pointerleave', release); host.removeEventListener('pointerup', release); host.removeEventListener('pointercancel', release);
      document.removeEventListener('visibilitychange', visibility); motion.removeEventListener('change', preference);
    };
  }, []);
  return <canvas className="soft-surface" ref={canvasRef} aria-hidden="true" />;
}
