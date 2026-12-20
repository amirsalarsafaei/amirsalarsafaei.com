"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { openCommandPalette } from "@/components/CommandPalette/CommandPalette";

import "./Navbar.scss";

interface NavItem {
  label: string;
  path: string;
}

const navItems: NavItem[] = [
  { label: "Home", path: "/" },
  { label: "Blogs", path: "/blogs" },
  { label: "About Me", path: "/aboutme" },
  { label: "Github", path: "https://github.com/amirsalarsafaei" },
];

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const isRouteActive = (path: string) => {
    if (path.startsWith("http")) return false;
    if (path === "/") return pathname === "/" || pathname === "/playground";
    return pathname === path || pathname.startsWith(`${path}/`);
  };

  return (
    <nav className="navbar" aria-label="Main navigation">
      <Link href="/" className="brand-link" onClick={() => setIsOpen(false)}>
        <span className="navbar-brand">AmirSalar Safaei;</span>
      </Link>
      <button
        type="button"
        className={`navbar-hamburger${isOpen ? " is-open" : ""}`}
        onClick={() => setIsOpen((open) => !open)}
        aria-label={isOpen ? "Close menu" : "Open menu"}
        aria-expanded={isOpen}
      >
        <span></span>
        <span></span>
        <span></span>
      </button>
      <ul className={`navbar-nav ${isOpen ? "nav-open" : ""}`}>
        {navItems.map((item) => {
          const active = isRouteActive(item.path);
          return (
            <li
              key={item.path}
              className={`nav-item${active ? " is-active" : ""}`}
            >
              {item.path.startsWith("http") ? (
                <a
                  href={item.path}
                  className="nav-link nav-link--external"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setIsOpen(false)}
                >
                  {item.label}
                  <span className="nav-ext" aria-hidden>
                    ↗
                  </span>
                </a>
              ) : (
                <Link
                  href={item.path}
                  className={`nav-link${active ? " is-active" : ""}`}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setIsOpen(false)}
                >
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
        <li className="nav-item nav-item--cmd">
          <button
            type="button"
            className="nav-cmd-btn"
            onClick={() => {
              setIsOpen(false);
              openCommandPalette();
            }}
            title="Open command palette (⌘K / Ctrl+K)"
            aria-label="Open command palette"
          >
            <span className="palette-label">Search</span>
            <span className="palette-shortcut">⌘K</span>
          </button>
        </li>
      </ul>
    </nav>
  );
};

export default Navbar;
