import SiteHeader from "@/components/site-header";
import YesPunkStage from "@/components/yespunk-stage";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white text-black">
      <SiteHeader current="home" />

      <main className="mx-auto w-full max-w-4xl px-6 py-10">
        <YesPunkStage />

        <section className="mt-10 border-b border-black/50 py-4">
        </section>

        <footer className="pt-6">
          <div className="font-display text-[14px] uppercase tracking-[0.2em]">
            Links
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-body text-[15px] leading-7">
            <div>
              tool by:{" "}
              <a
                className="underline"
                href="https://x.com/0xfilter8"
                target="_blank"
                rel="noreferrer"
              >
                0xfilter8
              </a>
            </div>

            <div>
              GitHub:{" "}
              <a
                className="underline"
                href="https://github.com/FILTER8"
                target="_blank"
                rel="noreferrer"
              >
                github.com/FILTER8
              </a>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}