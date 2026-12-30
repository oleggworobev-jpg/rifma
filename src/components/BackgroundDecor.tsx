export function BackgroundDecor() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="absolute -left-48 -top-48 h-[40rem] w-[40rem] rounded-full bg-[radial-gradient(circle,rgba(255,184,107,0.16),transparent_64%)] blur-2xl animate-float-slower" />
      <div className="absolute -right-40 top-[18%] h-[36rem] w-[36rem] rounded-full bg-[radial-gradient(circle,rgba(167,139,250,0.15),transparent_64%)] blur-2xl animate-float-slow" />
      <div className="absolute bottom-[-14rem] left-[28%] h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(circle,rgba(251,113,133,0.11),transparent_64%)] blur-2xl animate-float-slower" />
      <div className="absolute inset-0 bg-noise opacity-[0.05] mix-blend-soft-light" />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
    </div>
  );
}
