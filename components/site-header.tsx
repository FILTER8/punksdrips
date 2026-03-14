"use client";

import Link from "next/link";
import { useState } from "react";

type SiteHeaderProps = {
  title?: string;
  current?: "home" | "api" | "github";
};

export default function SiteHeader({
  title = "YES DRIPS",
  current,
}: SiteHeaderProps) {
  const [open, setOpen] = useState(false);

  const nav = [
    { href: "https://api.yespunks.xyz", label: "API", key: "api", external: true },
    { href: "https://x.com/YesPunkism", label: "X", key: "X", external: true },
  ] as const;

  return (
    <header className="w-full border-b-2 border-black bg-white">
      <div className="flex w-full items-center justify-between px-6 py-4 sm:px-8 lg:px-12">
        <Link href="/" className="shrink-0 font-display">
          <div className="text-lg tracking-[0.25em] sm:text-xl">{title}</div>
        </Link>

        <nav className="hidden items-center justify-end gap-8 font-display text-xs uppercase tracking-[0.2em] md:flex">
          {nav.map((item) => {
            const active = current === item.key;
            const className = active
              ? "underline underline-offset-4"
              : "hover:underline";

            if (item.external) {
              return (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  className={className}
                >
                  {item.label}
                </a>
              );
            }

            return (
              <Link key={item.label} href={item.href} className={className}>
                {item.label}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex h-11 w-11 items-center justify-center border-2 border-black md:hidden"
        >
          <div className="flex flex-col gap-1.5">
            <span className="block h-0.5 w-5 bg-black" />
            <span className="block h-0.5 w-5 bg-black" />
            <span className="block h-0.5 w-5 bg-black" />
          </div>
        </button>
      </div>

      {open && (
        <div className="border-t-2 border-black md:hidden">
          <nav className="flex w-full flex-col px-6 py-2 font-display text-xs uppercase tracking-[0.2em] sm:px-8">
            {nav.map((item, index) => {
              const active = current === item.key;
              const className = [
                "py-3",
                index < nav.length - 1 ? "border-b border-black" : "",
                active ? "underline underline-offset-4" : "",
              ]
                .filter(Boolean)
                .join(" ");

              if (item.external) {
                return (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    className={className}
                    onClick={() => setOpen(false)}
                  >
                    {item.label}
                  </a>
                );
              }

              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={className}
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}