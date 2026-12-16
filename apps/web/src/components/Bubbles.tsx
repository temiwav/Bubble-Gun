const BUBBLES = [
  { size: 'h-24 w-24', pos: 'left-[8%] top-[18%]', delay: '0s' },
  { size: 'h-12 w-12', pos: 'left-[22%] top-[65%]', delay: '1.2s' },
  { size: 'h-32 w-32', pos: 'right-[10%] top-[12%]', delay: '0.6s' },
  { size: 'h-16 w-16', pos: 'right-[24%] bottom-[14%]', delay: '2s' },
  { size: 'h-8 w-8', pos: 'left-[48%] top-[10%]', delay: '1.6s' },
];

/** Decorative floating bubbles. Purely visual; hidden from assistive tech. */
export function Bubbles() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {BUBBLES.map((bubble, index) => (
        <span
          key={index}
          style={{ animationDelay: bubble.delay }}
          className={`absolute ${bubble.size} ${bubble.pos} rounded-full border border-white/20 bg-gradient-to-br from-white/25 via-brand-aqua-300/10 to-brand-purple-400/20 backdrop-blur-sm motion-safe:animate-float`}
        />
      ))}
    </div>
  );
}
