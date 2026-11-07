import { APP } from "@/config/app";

export default function Home() {
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-4xl font-bold tracking-tight">{APP.name}</h1>
      <p className="text-lg opacity-80">{APP.tagline}</p>
      <p className="text-sm opacity-60">Coming soon for our teams.</p>
    </main>
  );
}
