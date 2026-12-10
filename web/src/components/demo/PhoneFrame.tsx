export function PhoneFrame({ children, accent }: { children: React.ReactNode; accent: string }) {
  return (
    <div className={`relative mx-auto w-[360px] rounded-[2.75rem] border-[10px] border-neutral-900 bg-neutral-900 shadow-2xl ${accent}`}>
      <div className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-neutral-900" />
      <div className="h-[720px] overflow-y-auto rounded-[2.1rem] bg-white">{children}</div>
    </div>
  );
}
